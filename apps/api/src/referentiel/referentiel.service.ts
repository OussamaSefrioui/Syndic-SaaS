import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CoproprieteCreateInput, LotCreateInput, PersonneCreateInput } from '@syndic/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { AuthContext } from '../auth/auth.types';
import { assertCopropriete, assertLotStaff, audit, coproprietesVisibles, filtreCopro, proprieteActive } from '../common/access';
import { RegleMetier } from '../common/errors.filter';
import { DbService, Tx } from '../db/db.service';
import { copropriete, lot, membership, ownership, person, unitGroup, userAccount } from '../db/schema';

/** Référence de virement unique par lot (12 chiffres, clé de contrôle modulo 97). */
export function genererReferencePaiement(): string {
  const base = String(randomInt(1e9, 1e10));
  const cle = String(97 - Number(BigInt(base + '00') % 97n)).padStart(2, '0');
  return base + cle;
}

export function referenceValide(ref: string): boolean {
  return /^\d{12}$/.test(ref) && BigInt(ref) % 97n === 0n;
}

@Injectable()
export class ReferentielService {
  constructor(private readonly db: DbService) {}

  /* ---------- Copropriétés ---------- */

  listCoproprietes(auth: AuthContext) {
    return this.db.withTenant(auth, async (tx) => {
      const visibles = await coproprietesVisibles(tx, auth);
      return tx.select().from(copropriete).where(filtreCopro(copropriete.id, visibles)).orderBy(asc(copropriete.nom));
    });
  }

  getCopropriete(auth: AuthContext, id: string) {
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, id);
      const [c] = await tx.select().from(copropriete).where(eq(copropriete.id, id));
      const groupes = await tx.select().from(unitGroup).where(eq(unitGroup.coproprieteId, id)).orderBy(asc(unitGroup.nom));
      const lots = await tx.select().from(lot).where(eq(lot.coproprieteId, id)).orderBy(asc(lot.numero));
      return { ...c, groupes, nombreLots: lots.length, totalTantiemes: lots.reduce((a, l) => a + l.tantiemes, 0) };
    });
  }

  createCopropriete(auth: AuthContext, input: CoproprieteCreateInput) {
    return this.db.withTenant(auth, async (tx) => {
      const [c] = await tx
        .insert(copropriete)
        .values({ ...input, tenantId: auth.tenantId, createdBy: auth.userId })
        .returning();
      await audit(tx, auth, 'creation', 'copropriete', c!.id, c);
      return c!;
    });
  }

  createGroupe(auth: AuthContext, coproprieteId: string, input: { nom: string; type: string; parentId?: string }) {
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      if (input.parentId) {
        const [p] = await tx.select().from(unitGroup).where(and(eq(unitGroup.id, input.parentId), eq(unitGroup.coproprieteId, coproprieteId)));
        if (!p) throw new RegleMetier('Groupe parent inconnu dans cette copropriété');
      }
      const [g] = await tx.insert(unitGroup).values({ ...input, coproprieteId, tenantId: auth.tenantId }).returning();
      return g!;
    });
  }

  /* ---------- Lots ---------- */

  listLots(auth: AuthContext, coproprieteId: string) {
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      const lots = await tx.select().from(lot).where(eq(lot.coproprieteId, coproprieteId)).orderBy(asc(lot.numero));
      const proprietaires = await tx
        .select({ lotId: ownership.lotId, personId: person.id, nom: person.nom, prenom: person.prenom, quotePart: ownership.quotePart })
        .from(ownership)
        .innerJoin(person, eq(person.id, ownership.personId))
        .innerJoin(lot, eq(lot.id, ownership.lotId))
        .where(and(eq(lot.coproprieteId, coproprieteId), proprieteActive()));
      return lots.map((l) => ({ ...l, proprietaires: proprietaires.filter((p) => p.lotId === l.id) }));
    });
  }

  createLot(auth: AuthContext, coproprieteId: string, input: LotCreateInput) {
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      const l = await this.insertLot(tx, auth, coproprieteId, input);
      await audit(tx, auth, 'creation', 'lot', l.id, l);
      return l;
    });
  }

  async insertLot(tx: Tx, auth: AuthContext, coproprieteId: string, input: LotCreateInput) {
    if (input.groupeId) {
      const [g] = await tx.select().from(unitGroup).where(and(eq(unitGroup.id, input.groupeId), eq(unitGroup.coproprieteId, coproprieteId)));
      if (!g) throw new RegleMetier('Groupe inconnu dans cette copropriété');
    }
    const { groupeId, superficie, ...rest } = input;
    const [l] = await tx
      .insert(lot)
      .values({
        ...rest,
        superficie: superficie?.toFixed(2),
        unitGroupId: groupeId,
        coproprieteId,
        tenantId: auth.tenantId,
        referencePaiement: genererReferencePaiement(),
      })
      .returning();
    return l!;
  }

  /* ---------- Personnes et propriété ---------- */

  listPersonnes(auth: AuthContext) {
    return this.db.withTenant(auth, (tx) => tx.select().from(person).orderBy(asc(person.nom)));
  }

  createPersonne(auth: AuthContext, input: PersonneCreateInput) {
    return this.db.withTenant(auth, async (tx) => {
      const [p] = await tx.insert(person).values({ ...input, email: input.email?.toLowerCase(), tenantId: auth.tenantId }).returning();
      await audit(tx, auth, 'creation', 'person', p!.id);
      return p!;
    });
  }

  getPersonne(auth: AuthContext, id: string) {
    return this.db.withTenant(auth, async (tx) => {
      if (auth.type !== 'staff' && auth.personneId !== id) throw new ForbiddenException();
      const [p] = await tx.select().from(person).where(eq(person.id, id));
      if (!p) throw new NotFoundException('Personne introuvable');
      const lots = await tx
        .select({ lotId: lot.id, numero: lot.numero, coproprieteId: lot.coproprieteId, quotePart: ownership.quotePart, dateDebut: ownership.dateDebut, dateFin: ownership.dateFin })
        .from(ownership)
        .innerJoin(lot, eq(lot.id, ownership.lotId))
        .where(eq(ownership.personId, id));
      const visibles = await coproprietesVisibles(tx, auth);
      return { ...p, lots: visibles ? lots.filter((l) => visibles.includes(l.coproprieteId)) : lots };
    });
  }

  ajouterProprietaire(auth: AuthContext, input: { personneId: string; lotId: string; quotePart: number; dateDebut: string }) {
    return this.db.withTenant(auth, async (tx) => {
      await assertLotStaff(tx, auth, input.lotId);
      const [p] = await tx.select({ id: person.id }).from(person).where(eq(person.id, input.personneId));
      if (!p) throw new RegleMetier('Personne inconnue');
      const actuels = await tx.select().from(ownership).where(and(eq(ownership.lotId, input.lotId), isNull(ownership.dateFin)));
      const total = actuels.reduce((a, o) => a + Number(o.quotePart), 0) + input.quotePart;
      if (total > 1.00001) throw new RegleMetier('La somme des quotes-parts d’indivision dépasse 100 %');
      const [o] = await tx
        .insert(ownership)
        .values({ tenantId: auth.tenantId, lotId: input.lotId, personId: input.personneId, quotePart: input.quotePart.toFixed(4), dateDebut: input.dateDebut })
        .returning();
      await audit(tx, auth, 'creation', 'ownership', o!.id, o);
      return o!;
    });
  }

  /**
   * Mutation de propriété : clôt les propriétés en cours à la veille de la mutation
   * et ouvre celle du nouveau propriétaire. Les échéances déjà émises restent sur le lot ;
   * l'arrêté de compte est donné par la situation du lot à la date de mutation.
   */
  mutation(auth: AuthContext, input: { lotId: string; nouveauProprietaireId: string; dateMutation: string }) {
    return this.db.withTenant(auth, async (tx) => {
      await assertLotStaff(tx, auth, input.lotId);
      const [p] = await tx.select({ id: person.id }).from(person).where(eq(person.id, input.nouveauProprietaireId));
      if (!p) throw new RegleMetier('Personne inconnue');
      const actuels = await tx.select().from(ownership).where(and(eq(ownership.lotId, input.lotId), isNull(ownership.dateFin)));
      for (const o of actuels) {
        if (o.dateDebut >= input.dateMutation) throw new RegleMetier('La mutation doit être postérieure au début de la propriété actuelle');
        await tx.update(ownership).set({ dateFin: veille(input.dateMutation) }).where(eq(ownership.id, o.id));
      }
      const [n] = await tx
        .insert(ownership)
        .values({ tenantId: auth.tenantId, lotId: input.lotId, personId: input.nouveauProprietaireId, quotePart: '1', dateDebut: input.dateMutation })
        .returning();
      await audit(tx, auth, 'mutation', 'lot', input.lotId, { nouveau: n, anciens: actuels.map((a) => a.personId) });
      return { anciensProprietaires: actuels.map((a) => a.personId), nouvellePropriete: n };
    });
  }
}

/**
 * Ouvre l'espace copropriétaire d'une personne : compte global (réutilisé s'il existe,
 * un même copropriétaire pouvant dépendre de plusieurs sociétés) et adhésion au tenant.
 */
export async function ouvrirAcces(
  db: DbService,
  auth: AuthContext,
  personneId: string,
  compte: { email: string; passwordHash: string; type: 'coproprietaire' | 'resident' },
) {
  return db.withTenant(auth, async (tx) => {
    const [p] = await tx.select().from(person).where(eq(person.id, personneId));
    if (!p) throw new NotFoundException('Personne introuvable');
    const email = compte.email.toLowerCase();
    let [u] = await tx.select({ id: userAccount.id }).from(userAccount).where(eq(userAccount.email, email));
    if (!u) [u] = await tx.insert(userAccount).values({ email, nom: [p.prenom, p.nom].filter(Boolean).join(' '), passwordHash: compte.passwordHash, langue: p.langue }).returning({ id: userAccount.id });
    const [m] = await tx
      .insert(membership)
      .values({ tenantId: auth.tenantId, userAccountId: u!.id, type: compte.type, role: compte.type, personneId })
      .returning();
    await tx.update(person).set({ userAccountId: u!.id }).where(eq(person.id, personneId));
    await audit(tx, auth, 'ouverture_acces', 'person', personneId, { membershipId: m!.id });
    return { membershipId: m!.id, userAccountId: u!.id };
  });
}

function veille(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}
