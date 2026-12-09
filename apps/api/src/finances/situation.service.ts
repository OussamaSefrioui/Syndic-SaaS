import { ForbiddenException, Injectable } from '@nestjs/common';
import { calculerSituation, fromCents, Situation, statutEcheance, toCents } from '@syndic/finance';
import ExcelJS from 'exceljs';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { AuthContext } from '../auth/auth.types';
import { assertCopropriete, assertLotVisible, proprieteActive } from '../common/access';
import { DbService, Tx } from '../db/db.service';
import { copropriete, fundCall, fundCallLine, installment, installmentPlan, lot, ownership, payment, person } from '../db/schema';

type Row = typeof installment.$inferSelect;

/** Sérialise une situation (centimes → chaînes MAD). */
function exposer(s: Situation) {
  return {
    appele: fromCents(s.appele),
    appeleEchu: fromCents(s.appeleEchu),
    encaisse: fromCents(s.encaisse),
    resteAPayer: fromCents(s.resteAPayer),
    montantEnRetard: fromCents(s.montantEnRetard),
    tauxPaiement: Math.round(s.tauxPaiement * 10000) / 10000,
    joursRetardMax: s.joursRetardMax,
    echeancesImpayees: s.echeancesImpayees,
    anciennete: {
      j0_30: fromCents(s.anciennete.j0_30),
      j31_90: fromCents(s.anciennete.j31_90),
      j91_180: fromCents(s.anciennete.j91_180),
      plus180: fromCents(s.anciennete.plus180),
    },
    prochaineEcheance: s.prochaineEcheance ? { date: s.prochaineEcheance.date, montant: fromCents(s.prochaineEcheance.montant) } : null,
  };
}

const versCalcul = (e: Row) => ({
  dateEcheance: e.dateEcheance,
  montant: toCents(e.montant),
  montantPaye: toCents(e.montantPaye),
  statut: e.statut === 'active' ? undefined : (e.statut as 'reechelonnee' | 'annulee'),
});

export const aujourdhui = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class SituationService {
  constructor(private readonly db: DbService) {}

  /** Situation de paiement d'un lot : échéances, encaissements, indicateurs. */
  lot(auth: AuthContext, lotId: string, asOf = aujourdhui()) {
    return this.db.withTenant(auth, async (tx) => {
      const l = await assertLotVisible(tx, auth, lotId);
      return this.situationLot(tx, l, asOf);
    });
  }

  private async situationLot(tx: Tx, l: typeof lot.$inferSelect, asOf: string) {
    const echeances = await tx
      .select({ e: installment, libelle: fundCall.libelle, origine: installmentPlan.origine, motif: installmentPlan.motif })
      .from(installment)
      .innerJoin(installmentPlan, eq(installmentPlan.id, installment.planId))
      .leftJoin(fundCallLine, eq(fundCallLine.id, installment.fundCallLineId))
      .leftJoin(fundCall, eq(fundCall.id, fundCallLine.fundCallId))
      .where(eq(installment.lotId, l.id))
      .orderBy(asc(installment.dateEcheance), asc(installment.rang));
    const encaissements = await tx.select().from(payment).where(eq(payment.lotId, l.id)).orderBy(desc(payment.dateEncaissement));
    const proprietaires = await tx
      .select({ id: person.id, nom: person.nom, prenom: person.prenom, quotePart: ownership.quotePart })
      .from(ownership)
      .innerJoin(person, eq(person.id, ownership.personId))
      .where(and(eq(ownership.lotId, l.id), proprieteActive()));
    const s = calculerSituation(echeances.map((x) => versCalcul(x.e)), asOf);
    return {
      lot: { id: l.id, numero: l.numero, type: l.type, tantiemes: l.tantiemes, referencePaiement: l.referencePaiement, coproprieteId: l.coproprieteId },
      proprietaires,
      date: asOf,
      situation: exposer(s),
      echeances: echeances.map(({ e, libelle, origine, motif }) => ({
        id: e.id,
        libelle: libelle ?? (origine === 'solde_ouverture' ? "Solde d'ouverture" : `Échelonnement ${e.rang}${motif ? ` · ${motif}` : ''}`),
        origine,
        rang: e.rang,
        dateEcheance: e.dateEcheance,
        montant: e.montant,
        montantPaye: e.montantPaye,
        // Une échéance rééchelonnée ou annulée ne doit plus rien : son reste est reporté ou effacé.
        resteDu: e.statut === 'active' ? fromCents(Math.max(0, toCents(e.montant) - toCents(e.montantPaye))) : '0.00',
        statut: e.statut === 'active' ? statutEcheance(versCalcul(e), asOf) : e.statut,
        planId: e.planId,
      })),
      encaissements: encaissements.map((p) => ({
        id: p.id, date: p.dateEncaissement, mode: p.mode, montant: p.montant, numeroRecu: p.numeroRecu, statut: p.statut, reference: p.reference, tropPercu: p.tropPercu,
      })),
    };
  }

  /** Situation des paiements d'une copropriété, lot par lot, avec totaux. */
  copropriete(auth: AuthContext, coproprieteId: string, asOf = aujourdhui()) {
    return this.db.withTenant(auth, async (tx) => {
      if (auth.type !== 'staff') throw new ForbiddenException('Réservé aux collaborateurs');
      await assertCopropriete(tx, auth, coproprieteId);
      return this.situationCopro(tx, coproprieteId, asOf);
    });
  }

  private async situationCopro(tx: Tx, coproprieteId: string, asOf: string) {
    const [c] = await tx.select().from(copropriete).where(eq(copropriete.id, coproprieteId));
    const lots = await tx.select().from(lot).where(eq(lot.coproprieteId, coproprieteId)).orderBy(asc(lot.numero));
    const echeances = await tx.select().from(installment).where(eq(installment.coproprieteId, coproprieteId));
    const proprios = lots.length
      ? await tx
          .select({ lotId: ownership.lotId, nom: person.nom, prenom: person.prenom, telephone: person.telephone, email: person.email })
          .from(ownership)
          .innerJoin(person, eq(person.id, ownership.personId))
          .where(and(inArray(ownership.lotId, lots.map((l) => l.id)), proprieteActive()))
      : [];
    const parLot = new Map<string, Row[]>();
    for (const e of echeances) parLot.set(e.lotId, [...(parLot.get(e.lotId) ?? []), e]);

    const lignes = lots.map((l) => {
      const s = calculerSituation((parLot.get(l.id) ?? []).map(versCalcul), asOf);
      const p = proprios.filter((x) => x.lotId === l.id);
      return {
        lotId: l.id,
        numero: l.numero,
        type: l.type,
        proprietaire: p.map((x) => [x.prenom, x.nom].filter(Boolean).join(' ')).join(', ') || null,
        telephone: p[0]?.telephone ?? null,
        email: p[0]?.email ?? null,
        brut: s,
        situation: exposer(s),
      };
    });
    const total = calculerSituation(echeances.map(versCalcul), asOf);
    const aJour = lignes.filter((l) => l.brut.montantEnRetard === 0).length;
    return {
      copropriete: { id: c!.id, nom: c!.nom },
      date: asOf,
      totaux: { ...exposer(total), nombreLots: lots.length, lotsAJour: aJour, partLotsAJour: lots.length ? Math.round((aJour / lots.length) * 10000) / 10000 : 1 },
      lots: lignes.map(({ brut: _b, ...rest }) => rest),
      _brut: lignes,
    };
  }

  /** État des impayés exporté en Excel (lots en retard, triés par montant dû). */
  async impayesXlsx(auth: AuthContext, coproprieteId: string, asOf = aujourdhui()): Promise<Buffer> {
    const s = await this.copropriete(auth, coproprieteId, asOf);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Impayés');
    ws.addRow([`État des impayés — ${s.copropriete.nom}`]).font = { bold: true, size: 14 };
    ws.addRow([`Situation au ${asOf}`]);
    ws.addRow([]);
    const entete = ws.addRow(['Lot', 'Type', 'Propriétaire', 'Téléphone', 'Appelé', 'Encaissé', 'En retard', 'Jours de retard', '0-30 j', '31-90 j', '91-180 j', '+180 j', 'Taux de paiement']);
    entete.font = { bold: true };
    const enRetard = s._brut.filter((l) => l.brut.montantEnRetard > 0).sort((a, b) => b.brut.montantEnRetard - a.brut.montantEnRetard);
    for (const l of enRetard) {
      const b = l.brut;
      ws.addRow([l.numero, l.type, l.proprietaire, l.telephone, b.appele / 100, b.encaisse / 100, b.montantEnRetard / 100, b.joursRetardMax,
        b.anciennete.j0_30 / 100, b.anciennete.j31_90 / 100, b.anciennete.j91_180 / 100, b.anciennete.plus180 / 100, b.tauxPaiement]);
    }
    const tot = ws.addRow(['Total', '', `${enRetard.length} lot(s)`, '', '', '', enRetard.reduce((a, l) => a + l.brut.montantEnRetard, 0) / 100]);
    tot.font = { bold: true };
    [5, 6, 7, 9, 10, 11, 12].forEach((c) => (ws.getColumn(c).numFmt = '#,##0.00 "MAD"'));
    ws.getColumn(13).numFmt = '0.0%';
    ws.columns.forEach((c) => (c.width = 16));
    ws.getColumn(3).width = 30;
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  /** Portail copropriétaire : situation de tous ses lots dans la société courante. */
  moi(auth: AuthContext, asOf = aujourdhui()) {
    return this.db.withTenant(auth, async (tx) => {
      if (!auth.personneId) return { lots: [] };
      const lots = await tx
        .select({ l: lot })
        .from(ownership)
        .innerJoin(lot, eq(lot.id, ownership.lotId))
        .where(and(eq(ownership.personId, auth.personneId), proprieteActive()));
      const out = [];
      for (const { l } of lots) out.push(await this.situationLot(tx, l, asOf));
      return { lots: out };
    });
  }
}
