import { Injectable, NotFoundException } from '@nestjs/common';
import { fromCents, imputerPlusAncienne, ResultatImputation, toCents, verifierImputationManuelle } from '@syndic/finance';
import type { EncaissementCreateInput } from '@syndic/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AuthContext } from '../auth/auth.types';
import { assertLotStaff, assertLotVisible, audit } from '../common/access';
import { RegleMetier } from '../common/errors.filter';
import { DbService, Tx } from '../db/db.service';
import { installment, payment, paymentAllocation, person, receiptSequence } from '../db/schema';

@Injectable()
export class EncaissementsService {
  constructor(private readonly db: DbService) {}

  /**
   * Saisie d'un encaissement (chèque, espèces, virement, versement, ou carte après retour passerelle).
   * Les échéances du lot sont verrouillées, l'imputation se fait sur les plus anciennes
   * (ou manuellement), et le reçu reçoit un numéro séquentiel par copropriété et par année.
   */
  create(auth: AuthContext, input: EncaissementCreateInput) {
    return this.db.withTenant(auth, (tx) => this.enregistrer(tx, auth, input));
  }

  async enregistrer(tx: Tx, auth: AuthContext, input: EncaissementCreateInput) {
    const l = await assertLotStaff(tx, auth, input.lotId);
    const montant = toCents(input.montant);
    if (montant <= 0) throw new RegleMetier('Le montant doit être positif');
    if (input.personneId) {
      const [p] = await tx.select({ id: person.id }).from(person).where(eq(person.id, input.personneId));
      if (!p) throw new RegleMetier('Personne inconnue');
    }

    const ouvertes = (
      await tx
        .select()
        .from(installment)
        .where(and(eq(installment.lotId, l.id), eq(installment.statut, 'active'), sql`${installment.montantPaye} < ${installment.montant}`))
        .for('update')
    ).map((e) => ({ id: e.id, dateEcheance: e.dateEcheance, montant: toCents(e.montant), montantPaye: toCents(e.montantPaye) }));

    let resultat: ResultatImputation;
    try {
      resultat = input.imputations
        ? verifierImputationManuelle(montant, ouvertes, input.imputations.map((i) => ({ echeanceId: i.echeanceId, montant: toCents(i.montant) })))
        : imputerPlusAncienne(montant, ouvertes);
    } catch (e) {
      throw new RegleMetier((e as Error).message);
    }

    const numeroRecu = await this.prochainNumero(tx, auth.tenantId, l.coproprieteId, input.dateEncaissement);
    const [p] = await tx
      .insert(payment)
      .values({
        tenantId: auth.tenantId,
        coproprieteId: l.coproprieteId,
        lotId: l.id,
        personId: input.personneId,
        mode: input.mode,
        montant: fromCents(montant),
        tropPercu: fromCents(resultat.tropPercu),
        dateEncaissement: input.dateEncaissement,
        reference: input.reference,
        numeroRecu,
        createdBy: auth.userId,
      })
      .returning();

    for (const imp of resultat.imputations) {
      await tx.insert(paymentAllocation).values({ tenantId: auth.tenantId, paymentId: p!.id, installmentId: imp.echeanceId, montant: fromCents(imp.montant) });
      await tx
        .update(installment)
        .set({ montantPaye: sql`${installment.montantPaye} + ${fromCents(imp.montant)}::numeric` })
        .where(eq(installment.id, imp.echeanceId));
    }
    await audit(tx, auth, 'encaissement', 'payment', p!.id, { montant: p!.montant, mode: p!.mode, numeroRecu, imputations: resultat.imputations.length });
    // Le reçu PDF et son envoi seront produits par le worker (lot suivant).
    return { ...p!, imputations: resultat.imputations.map((i) => ({ echeanceId: i.echeanceId, montant: fromCents(i.montant) })) };
  }

  /** Un encaissement n'est jamais supprimé : il est contre-passé avec motif et trace. */
  contrePasser(auth: AuthContext, id: string, motif: string) {
    return this.db.withTenant(auth, async (tx) => {
      const [orig] = await tx.select().from(payment).where(eq(payment.id, id)).for('update');
      if (!orig) throw new NotFoundException('Encaissement introuvable');
      await assertLotStaff(tx, auth, orig.lotId);
      if (orig.statut !== 'valide') throw new RegleMetier('Seul un encaissement valide peut être contre-passé');

      const allocations = await tx.select().from(paymentAllocation).where(eq(paymentAllocation.paymentId, id));
      const today = new Date().toISOString().slice(0, 10);
      const numeroRecu = await this.prochainNumero(tx, auth.tenantId, orig.coproprieteId, today);
      const [cp] = await tx
        .insert(payment)
        .values({
          tenantId: auth.tenantId,
          coproprieteId: orig.coproprieteId,
          lotId: orig.lotId,
          personId: orig.personId,
          mode: orig.mode,
          montant: fromCents(-toCents(orig.montant)),
          tropPercu: fromCents(-toCents(orig.tropPercu)),
          dateEncaissement: today,
          reference: orig.numeroRecu,
          numeroRecu,
          statut: 'contre_passation',
          contrePasseId: orig.id,
          motif,
          createdBy: auth.userId,
        })
        .returning();
      for (const a of allocations) {
        await tx.insert(paymentAllocation).values({ tenantId: auth.tenantId, paymentId: cp!.id, installmentId: a.installmentId, montant: fromCents(-toCents(a.montant)) });
        await tx
          .update(installment)
          .set({ montantPaye: sql`${installment.montantPaye} - ${a.montant}::numeric` })
          .where(eq(installment.id, a.installmentId));
      }
      await tx.update(payment).set({ statut: 'contre_passe', motif }).where(eq(payment.id, id));
      await audit(tx, auth, 'contre_passation', 'payment', id, { contrePassation: cp!.id, motif }, { statut: 'valide' });
      return { encaissement: id, contrePassation: cp! };
    });
  }

  list(auth: AuthContext, lotId: string) {
    return this.db.withTenant(auth, async (tx) => {
      await assertLotVisible(tx, auth, lotId);
      return tx.select().from(payment).where(eq(payment.lotId, lotId)).orderBy(desc(payment.dateEncaissement), desc(payment.createdAt));
    });
  }

  private async prochainNumero(tx: Tx, tenantId: string, coproprieteId: string, date: string): Promise<string> {
    const annee = Number(date.slice(0, 4));
    const [r] = await tx
      .insert(receiptSequence)
      .values({ tenantId, coproprieteId, annee, dernier: 1 })
      .onConflictDoUpdate({ target: [receiptSequence.coproprieteId, receiptSequence.annee], set: { dernier: sql`${receiptSequence.dernier} + 1` } })
      .returning();
    return `${annee}-${String(r!.dernier).padStart(6, '0')}`;
  }
}
