import { Injectable } from '@nestjs/common';
import { LotCreateSchema, TYPES_LOT } from '@syndic/shared';
import { fromCents, toCents } from '@syndic/finance';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { AuthContext } from '../auth/auth.types';
import { assertCopropriete, audit } from '../common/access';
import { RegleMetier } from '../common/errors.filter';
import { DbService } from '../db/db.service';
import { installment, installmentPlan, ownership, person, unitGroup } from '../db/schema';
import { ReferentielService } from './referentiel.service';

export const COLONNES_IMPORT = [
  { cle: 'numero', titre: 'Numéro du lot *' },
  { cle: 'type', titre: `Type * (${TYPES_LOT.join(', ')})` },
  { cle: 'tantiemes', titre: 'Tantièmes *' },
  { cle: 'superficie', titre: 'Superficie (m²)' },
  { cle: 'etage', titre: 'Étage' },
  { cle: 'batiment', titre: 'Bâtiment / tranche' },
  { cle: 'titre_foncier', titre: 'Titre foncier du lot' },
  { cle: 'proprietaire_nom', titre: 'Nom du propriétaire' },
  { cle: 'proprietaire_prenom', titre: 'Prénom du propriétaire' },
  { cle: 'email', titre: 'Email' },
  { cle: 'telephone', titre: 'Téléphone' },
  { cle: 'solde_ouverture', titre: "Solde d'ouverture dû (MAD)" },
] as const;

type Ligne = Record<(typeof COLONNES_IMPORT)[number]['cle'], string>;

export interface ErreurImport {
  ligne: number;
  message: string;
}

@Injectable()
export class ImportService {
  constructor(private readonly db: DbService, private readonly referentiel: ReferentielService) {}

  async modele(): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Lots');
    ws.columns = COLONNES_IMPORT.map((c) => ({ header: c.titre, key: c.cle, width: Math.max(14, c.titre.length + 2) }));
    ws.getRow(1).font = { bold: true };
    ws.addRow({ numero: 'A-101', type: 'appartement', tantiemes: 120, superficie: 85, etage: '1', batiment: 'A', proprietaire_nom: 'Alaoui', proprietaire_prenom: 'Karim', email: 'k.alaoui@example.ma', telephone: '+212600000000', solde_ouverture: 0 });
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  /**
   * Import initial des lots, propriétaires et soldes d'ouverture (M3).
   * Tout ou rien : la moindre ligne invalide annule l'import et renvoie la liste des erreurs.
   */
  async importer(auth: AuthContext, coproprieteId: string, fichier: Buffer, dateOuverture: string) {
    const lignes = await this.lire(fichier);
    const erreurs: ErreurImport[] = [];
    const vus = new Set<string>();
    const valides = lignes.map(({ n, l }) => {
      const lotParse = LotCreateSchema.safeParse({
        numero: l.numero,
        type: l.type?.toLowerCase(),
        tantiemes: Number(l.tantiemes),
        superficie: l.superficie ? Number(String(l.superficie).replace(',', '.')) : undefined,
        etage: l.etage || undefined,
        titreFoncier: l.titre_foncier || undefined,
      });
      if (!lotParse.success) lotParse.error.issues.forEach((i) => erreurs.push({ ligne: n, message: `${i.path.join('.')} : ${i.message}` }));
      if (vus.has(l.numero)) erreurs.push({ ligne: n, message: `Numéro de lot en double : ${l.numero}` });
      vus.add(l.numero);
      let solde = 0;
      try {
        solde = l.solde_ouverture ? toCents(String(l.solde_ouverture).replace(/\s/g, '')) : 0;
        if (solde < 0) throw new Error();
      } catch {
        erreurs.push({ ligne: n, message: "Solde d'ouverture invalide" });
      }
      return { n, l, lot: lotParse.success ? lotParse.data : null, solde };
    });
    if (lignes.length === 0) erreurs.push({ ligne: 1, message: 'Aucune ligne de lot trouvée' });
    if (erreurs.length) return { importe: false, erreurs };

    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      const groupes = new Map<string, string>();
      for (const g of await tx.select().from(unitGroup).where(eq(unitGroup.coproprieteId, coproprieteId))) groupes.set(g.nom, g.id);
      const personnes = new Map<string, string>();
      let nbPersonnes = 0;

      for (const v of valides) {
        const bat = v.l.batiment?.trim();
        if (bat && !groupes.has(bat)) {
          const [g] = await tx.insert(unitGroup).values({ tenantId: auth.tenantId, coproprieteId, nom: bat, type: 'batiment' }).returning();
          groupes.set(bat, g!.id);
        }
        const l = await this.referentiel.insertLot(tx, auth, coproprieteId, { ...v.lot!, groupeId: bat ? groupes.get(bat) : undefined });

        if (v.l.proprietaire_nom) {
          const email = v.l.email?.trim().toLowerCase() || undefined;
          const cle = email ?? `${v.l.proprietaire_nom}|${v.l.proprietaire_prenom}|${v.l.telephone}`.toLowerCase();
          let pid = personnes.get(cle);
          if (!pid && email) {
            const [ex] = await tx.select({ id: person.id }).from(person).where(eq(person.email, email));
            pid = ex?.id;
          }
          if (!pid) {
            const [p] = await tx
              .insert(person)
              .values({ tenantId: auth.tenantId, nom: v.l.proprietaire_nom, prenom: v.l.proprietaire_prenom || null, email, telephone: v.l.telephone || null })
              .returning();
            pid = p!.id;
            nbPersonnes++;
          }
          personnes.set(cle, pid);
          await tx.insert(ownership).values({ tenantId: auth.tenantId, lotId: l.id, personId: pid, dateDebut: dateOuverture });
        }

        if (v.solde > 0) {
          const [plan] = await tx
            .insert(installmentPlan)
            .values({ tenantId: auth.tenantId, lotId: l.id, origine: 'solde_ouverture', nombreEcheances: 1, motif: "Solde d'ouverture", createdBy: auth.userId })
            .returning();
          await tx.insert(installment).values({
            tenantId: auth.tenantId, coproprieteId, lotId: l.id, planId: plan!.id, rang: 1, dateEcheance: dateOuverture, montant: fromCents(v.solde),
          });
        }
      }
      await audit(tx, auth, 'import_excel', 'copropriete', coproprieteId, { lots: valides.length, personnes: nbPersonnes });
      return { importe: true, lots: valides.length, personnesCreees: nbPersonnes, erreurs: [] as ErreurImport[] };
    });
  }

  private async lire(fichier: Buffer): Promise<{ n: number; l: Ligne }[]> {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(fichier as never);
    } catch {
      throw new RegleMetier('Fichier Excel illisible (format .xlsx attendu)');
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new RegleMetier('Classeur vide');
    const out: { n: number; l: Ligne }[] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const l = {} as Ligne;
      COLONNES_IMPORT.forEach((c, i) => {
        const v = row.getCell(i + 1).value;
        l[c.cle] = v === null || v === undefined ? '' : typeof v === 'object' && 'text' in v ? String(v.text) : String(v).trim();
      });
      if (Object.values(l).some((x) => x !== '')) out.push({ n, l });
    });
    return out;
  }
}

