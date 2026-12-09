import { compareIsoDate, daysBetween, IsoDate } from './dates';
import { Cents } from './money';

export interface EcheanceSituation {
  dateEcheance: IsoDate;
  montant: Cents;
  montantPaye: Cents;
  /**
   * Une échéance annulée est ignorée. Une échéance rééchelonnée ne compte plus que pour
   * la part déjà payée : son reste dû a été reporté sur le nouveau plan.
   */
  statut?: 'a_venir' | 'echue' | 'payee' | 'reechelonnee' | 'annulee';
}

export interface Anciennete {
  j0_30: Cents;
  j31_90: Cents;
  j91_180: Cents;
  plus180: Cents;
}

export interface Situation {
  /** Total appelé (toutes échéances actives). */
  appele: Cents;
  /** Appelé dont l'échéance est passée ou tombe aujourd'hui. */
  appeleEchu: Cents;
  encaisse: Cents;
  resteAPayer: Cents;
  montantEnRetard: Cents;
  /** Encaissé ÷ appelé échu, entre 0 et 1 (1 si rien n'est échu). */
  tauxPaiement: number;
  joursRetardMax: number;
  echeancesImpayees: number;
  anciennete: Anciennete;
  prochaineEcheance: { date: IsoDate; montant: Cents } | null;
}

export function statutEcheance(e: EcheanceSituation, asOf: IsoDate): 'a_venir' | 'echue' | 'payee' {
  if (e.montantPaye >= e.montant) return 'payee';
  return compareIsoDate(e.dateEcheance, asOf) < 0 ? 'echue' : 'a_venir';
}

/**
 * Situation de paiement d'un lot (ou d'une copropriété en agrégeant les échéances)
 * à une date donnée. Une échéance est en retard le lendemain de sa date.
 */
export function calculerSituation(echeances: readonly EcheanceSituation[], asOf: IsoDate): Situation {
  const actives = echeances
    .filter((e) => e.statut !== 'annulee')
    .map((e) => (e.statut === 'reechelonnee' ? { ...e, montant: e.montantPaye } : e))
    .filter((e) => e.montant > 0);
  const anciennete: Anciennete = { j0_30: 0, j31_90: 0, j91_180: 0, plus180: 0 };
  let appele = 0;
  let appeleEchu = 0;
  let encaisse = 0;
  let montantEnRetard = 0;
  let joursRetardMax = 0;
  let echeancesImpayees = 0;
  let prochaine: { date: IsoDate; montant: Cents } | null = null;

  for (const e of actives) {
    appele += e.montant;
    encaisse += e.montantPaye;
    const du = Math.max(0, e.montant - e.montantPaye);
    if (compareIsoDate(e.dateEcheance, asOf) <= 0) appeleEchu += e.montant;
    if (du === 0) continue;
    if (compareIsoDate(e.dateEcheance, asOf) < 0) {
      const jours = daysBetween(e.dateEcheance, asOf);
      montantEnRetard += du;
      echeancesImpayees += 1;
      joursRetardMax = Math.max(joursRetardMax, jours);
      if (jours <= 30) anciennete.j0_30 += du;
      else if (jours <= 90) anciennete.j31_90 += du;
      else if (jours <= 180) anciennete.j91_180 += du;
      else anciennete.plus180 += du;
    } else if (!prochaine || compareIsoDate(e.dateEcheance, prochaine.date) < 0) {
      prochaine = { date: e.dateEcheance, montant: du };
    } else if (e.dateEcheance === prochaine.date) {
      prochaine.montant += du;
    }
  }

  const encaisseSurEchu = actives
    .filter((e) => compareIsoDate(e.dateEcheance, asOf) <= 0)
    .reduce((a, e) => a + Math.min(e.montantPaye, e.montant), 0);

  return {
    appele,
    appeleEchu,
    encaisse,
    resteAPayer: Math.max(0, appele - encaisse),
    montantEnRetard,
    tauxPaiement: appeleEchu === 0 ? 1 : encaisseSurEchu / appeleEchu,
    joursRetardMax,
    echeancesImpayees,
    anciennete,
    prochaineEcheance: prochaine,
  };
}
