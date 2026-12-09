import { Injectable, NotFoundException } from '@nestjs/common';
import {
  echelonnementLibre, fromCents, genererEcheancesRegulieres, LigneRepartie, Periodicite, repartir, toCents,
} from '@syndic/finance';
import type { AppelCreateInput, ReechelonnementInput } from '@syndic/shared';
import { and, asc, desc, eq, inArray, lte, isNull, or, gte } from 'drizzle-orm';
import { AuthContext } from '../auth/auth.types';
import { assertCopropriete, assertLotStaff, audit } from '../common/access';
import { RegleMetier } from '../common/errors.filter';
import { DbService, Tx } from '../db/db.service';
import { fundCall, fundCallLine, installment, installmentPlan, lot, ownership } from '../db/schema';

export interface PlanAppel {
  periodicite: Periodicite;
  nombreEcheances: number;
  premiereEcheance: string;
}

@Injectable()
export class AppelsService {
  constructor(private readonly db: DbService) {}

  list(auth: AuthContext, coproprieteId: string) {
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      return tx.select().from(fundCall).where(eq(fundCall.coproprieteId, coproprieteId)).orderBy(desc(fundCall.periodeDebut));
    });
  }

  get(auth: AuthContext, id: string) {
    return this.db.withTenant(auth, async (tx) => {
      const appel = await this.charger(tx, auth, id);
      const lignes = await tx
        .select({ id: fundCallLine.id, lotId: fundCallLine.lotId, numero: lot.numero, personId: fundCallLine.personId, montant: fundCallLine.montant })
        .from(fundCallLine)
        .innerJoin(lot, eq(lot.id, fundCallLine.lotId))
        .where(eq(fundCallLine.fundCallId, id))
        .orderBy(asc(lot.numero));
      return { ...appel, lignes };
    });
  }

  /** Crée l'appel en brouillon avec sa répartition par lot, consultable avant émission. */
  create(auth: AuthContext, coproprieteId: string, input: AppelCreateInput) {
    if (input.periodeFin < input.periodeDebut) throw new RegleMetier('La fin de période précède son début');
    if (input.plan.periodicite === 'ponctuelle' && input.plan.nombreEcheances !== 1) {
      throw new RegleMetier('Un appel ponctuel ne compte qu’une échéance');
    }
    return this.db.withTenant(auth, async (tx) => {
      await assertCopropriete(tx, auth, coproprieteId);
      let lots = await tx.select().from(lot).where(eq(lot.coproprieteId, coproprieteId));
      if (input.lotIds) {
        const demandes = new Set(input.lotIds);
        lots = lots.filter((l) => demandes.has(l.id));
        if (lots.length !== demandes.size) throw new RegleMetier('Certains lots n’appartiennent pas à cette copropriété');
      }
      if (lots.length === 0) throw new RegleMetier('Aucun lot à appeler');

      let lignes: LigneRepartie[];
      if (input.mode === 'repartition') {
        const parts = lots.map((l) => ({ lotId: l.id, tantiemes: input.cle === 'tantiemes' ? l.tantiemes : 1 }));
        lignes = repartir(toCents(input.montantGlobal!), parts);
      } else {
        const m = toCents(input.montantParLot!);
        lignes = lots.map((l) => ({ lotId: l.id, montant: m }));
      }
      const total = lignes.reduce((a, l) => a + l.montant, 0);

      const proprios = await this.proprietairesPrincipaux(tx, lots.map((l) => l.id), input.periodeDebut);
      const [appel] = await tx
        .insert(fundCall)
        .values({
          tenantId: auth.tenantId,
          coproprieteId,
          libelle: input.libelle,
          type: input.type,
          mode: input.mode,
          cle: input.cle,
          montantTotal: fromCents(total),
          periodeDebut: input.periodeDebut,
          periodeFin: input.periodeFin,
          plan: input.plan,
          createdBy: auth.userId,
        })
        .returning();
      await tx.insert(fundCallLine).values(
        lignes.map((l) => ({ tenantId: auth.tenantId, fundCallId: appel!.id, lotId: l.lotId, personId: proprios.get(l.lotId) ?? null, montant: fromCents(l.montant) })),
      );
      await audit(tx, auth, 'creation', 'fund_call', appel!.id, { total: appel!.montantTotal, lots: lignes.length });
      return { ...appel!, nombreLignes: lignes.length };
    });
  }

  /** Émission : génère les échéances de chaque lot selon le plan de l'appel. */
  emettre(auth: AuthContext, id: string) {
    return this.db.withTenant(auth, async (tx) => {
      const appel = await this.charger(tx, auth, id, true);
      if (appel.statut !== 'brouillon') throw new RegleMetier(`Appel déjà ${appel.statut}`);
      const plan = appel.plan as PlanAppel;
      const lignes = await tx.select().from(fundCallLine).where(eq(fundCallLine.fundCallId, id));
      let nbEcheances = 0;
      for (const l of lignes) {
        const montant = toCents(l.montant);
        if (montant === 0) continue;
        const echeances = genererEcheancesRegulieres({ montant, premiereEcheance: plan.premiereEcheance, periodicite: plan.periodicite, nombreEcheances: plan.nombreEcheances }).filter((e) => e.montant > 0);
        const [p] = await tx
          .insert(installmentPlan)
          .values({ tenantId: auth.tenantId, lotId: l.lotId, origine: 'appel', periodicite: plan.periodicite, nombreEcheances: echeances.length, createdBy: auth.userId })
          .returning();
        await tx.insert(installment).values(
          echeances.map((e) => ({
            tenantId: auth.tenantId, coproprieteId: appel.coproprieteId, lotId: l.lotId, planId: p!.id, fundCallLineId: l.id,
            rang: e.rang, dateEcheance: e.dateEcheance, montant: fromCents(e.montant),
          })),
        );
        nbEcheances += echeances.length;
      }
      const [maj] = await tx.update(fundCall).set({ statut: 'emis', emisAt: new Date() }).where(eq(fundCall.id, id)).returning();
      await audit(tx, auth, 'emission', 'fund_call', id, { echeances: nbEcheances });
      // L'envoi des avis (email, WhatsApp, push) et le PDF passeront par le worker BullMQ (lot suivant).
      return { ...maj!, echeancesGenerees: nbEcheances };
    });
  }

  /** Annulation d'un appel : uniquement si aucune de ses échéances n'a reçu de paiement. */
  annuler(auth: AuthContext, id: string) {
    return this.db.withTenant(auth, async (tx) => {
      const appel = await this.charger(tx, auth, id, true);
      if (appel.statut === 'annule') throw new RegleMetier('Appel déjà annulé');
      const lignes = await tx.select({ id: fundCallLine.id }).from(fundCallLine).where(eq(fundCallLine.fundCallId, id));
      const ids = lignes.map((l) => l.id);
      if (ids.length) {
        const echeances = await tx.select().from(installment).where(inArray(installment.fundCallLineId, ids));
        if (echeances.some((e) => toCents(e.montantPaye) > 0)) throw new RegleMetier('Des paiements sont déjà imputés : contre-passez-les avant d’annuler');
        await tx.update(installment).set({ statut: 'annulee' }).where(inArray(installment.fundCallLineId, ids));
      }
      const [maj] = await tx.update(fundCall).set({ statut: 'annule' }).where(eq(fundCall.id, id)).returning();
      await audit(tx, auth, 'annulation', 'fund_call', id);
      return maj!;
    });
  }

  /**
   * Échelonnement libre d'un arriéré : les échéances choisies passent « rééchelonnées »
   * (elles restent dans l'historique) et leur reste dû est reporté sur un nouveau plan.
   */
  reechelonner(auth: AuthContext, input: ReechelonnementInput) {
    return this.db.withTenant(auth, async (tx) => {
      const l = await assertLotStaff(tx, auth, input.lotId);
      const anciennes = await tx
        .select()
        .from(installment)
        .where(and(eq(installment.lotId, input.lotId), inArray(installment.id, input.echeanceIds)))
        .for('update');
      if (anciennes.length !== new Set(input.echeanceIds).size) throw new RegleMetier('Échéances inconnues pour ce lot');
      if (anciennes.some((e) => e.statut !== 'active')) throw new RegleMetier('Seules les échéances actives peuvent être rééchelonnées');
      const reste = anciennes.reduce((a, e) => a + toCents(e.montant) - toCents(e.montantPaye), 0);
      if (reste <= 0) throw new RegleMetier('Ces échéances sont déjà soldées');

      const nouvelles = echelonnementLibre(reste, input.versements.map((v) => ({ dateEcheance: v.dateEcheance, montant: toCents(v.montant) })));
      const [plan] = await tx
        .insert(installmentPlan)
        .values({ tenantId: auth.tenantId, lotId: input.lotId, origine: 'reechelonnement', nombreEcheances: nouvelles.length, motif: input.motif, createdBy: auth.userId })
        .returning();
      await tx.update(installment).set({ statut: 'reechelonnee', remplaceeParPlanId: plan!.id }).where(inArray(installment.id, input.echeanceIds));
      const creees = await tx
        .insert(installment)
        .values(nouvelles.map((e) => ({ tenantId: auth.tenantId, coproprieteId: l.coproprieteId, lotId: l.id, planId: plan!.id, rang: e.rang, dateEcheance: e.dateEcheance, montant: fromCents(e.montant) })))
        .returning();
      await audit(tx, auth, 'reechelonnement', 'lot', l.id, { plan: plan!.id, montant: fromCents(reste), versements: nouvelles.length, remplacees: input.echeanceIds });
      return { plan: plan!, echeances: creees, montantReechelonne: fromCents(reste) };
    });
  }

  private async charger(tx: Tx, auth: AuthContext, id: string, verrou = false) {
    const q = tx.select().from(fundCall).where(eq(fundCall.id, id));
    const [appel] = verrou ? await q.for('update') : await q;
    if (!appel) throw new NotFoundException('Appel introuvable');
    await assertCopropriete(tx, auth, appel.coproprieteId);
    return appel;
  }

  /** Propriétaire principal (plus forte quote-part) de chaque lot à une date. */
  private async proprietairesPrincipaux(tx: Tx, lotIds: string[], date: string) {
    const rows = await tx
      .select()
      .from(ownership)
      .where(and(inArray(ownership.lotId, lotIds), lte(ownership.dateDebut, date), or(isNull(ownership.dateFin), gte(ownership.dateFin, date))));
    const out = new Map<string, string>();
    const parts = new Map<string, number>();
    for (const r of rows) {
      if (Number(r.quotePart) > (parts.get(r.lotId) ?? 0)) {
        parts.set(r.lotId, Number(r.quotePart));
        out.set(r.lotId, r.personId);
      }
    }
    return out;
  }
}
