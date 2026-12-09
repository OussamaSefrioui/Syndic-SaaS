import { addMonths, compareIsoDate, IsoDate, parseIsoDate } from './dates';
import { Cents } from './money';

/** Périodicités du cahier des charges (M4) : mensuelle à pluriannuelle, ou ponctuelle (0). */
export const PERIODICITES = {
  ponctuelle: 0,
  mensuelle: 1,
  trimestrielle: 3,
  semestrielle: 6,
  annuelle: 12,
  biennale: 24,
} as const;
export type Periodicite = keyof typeof PERIODICITES;

export interface Echeance {
  rang: number;
  dateEcheance: IsoDate;
  montant: Cents;
}

export interface PlanRegulier {
  montant: Cents;
  premiereEcheance: IsoDate;
  periodicite: Periodicite;
  nombreEcheances: number;
}

/**
 * Découpe un montant en échéances régulières de même montant ; le reste
 * (centimes non divisibles) est ajouté à la première échéance.
 */
export function genererEcheancesRegulieres(plan: PlanRegulier): Echeance[] {
  const { montant, premiereEcheance, periodicite, nombreEcheances } = plan;
  parseIsoDate(premiereEcheance);
  if (!Number.isInteger(montant) || montant < 0) throw new Error('Montant invalide');
  if (!Number.isInteger(nombreEcheances) || nombreEcheances < 1) throw new Error("Le nombre d'échéances doit être ≥ 1");
  const pas = PERIODICITES[periodicite];
  if (pas === 0 && nombreEcheances !== 1) throw new Error('Une échéance ponctuelle ne compte qu’une échéance');

  const base = Math.floor(montant / nombreEcheances);
  const reste = montant - base * nombreEcheances;
  return Array.from({ length: nombreEcheances }, (_, i) => ({
    rang: i + 1,
    dateEcheance: addMonths(premiereEcheance, i * pas),
    montant: base + (i === 0 ? reste : 0),
  }));
}

export interface VersementLibre {
  dateEcheance: IsoDate;
  montant: Cents;
}

/**
 * Échelonnement libre (arriéré sur 10 mois, cotisation en 4 versements…) :
 * vérifie que les versements couvrent exactement le montant et sont datés en ordre croissant.
 */
export function echelonnementLibre(montant: Cents, versements: readonly VersementLibre[]): Echeance[] {
  if (versements.length === 0) throw new Error('Au moins un versement est requis');
  const total = versements.reduce((a, v) => {
    if (!Number.isInteger(v.montant) || v.montant <= 0) throw new Error('Chaque versement doit être positif');
    parseIsoDate(v.dateEcheance);
    return a + v.montant;
  }, 0);
  if (total !== montant) throw new Error(`La somme des versements (${total}) diffère du montant à échelonner (${montant})`);
  for (let i = 1; i < versements.length; i++) {
    if (compareIsoDate(versements[i - 1]!.dateEcheance, versements[i]!.dateEcheance) > 0) {
      throw new Error('Les versements doivent être triés par date');
    }
  }
  return versements.map((v, i) => ({ rang: i + 1, dateEcheance: v.dateEcheance, montant: v.montant }));
}

/** Proposition d'échelonnement d'un arriéré en n versements mensuels (aperçu de l'assistant). */
export function proposerEchelonnement(montant: Cents, premiereEcheance: IsoDate, nombre: number): Echeance[] {
  return genererEcheancesRegulieres({ montant, premiereEcheance, periodicite: 'mensuelle', nombreEcheances: nombre });
}
