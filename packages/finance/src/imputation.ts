import { compareIsoDate, IsoDate } from './dates';
import { Cents } from './money';

export interface EcheanceOuverte {
  id: string;
  dateEcheance: IsoDate;
  montant: Cents;
  montantPaye: Cents;
}

export interface Imputation {
  echeanceId: string;
  montant: Cents;
}

export interface ResultatImputation {
  imputations: Imputation[];
  /** Montant non imputé (trop-perçu, conservé en avoir). */
  tropPercu: Cents;
}

export type RegleImputation = 'plus_ancienne' | 'manuelle';

/**
 * Imputation automatique : solde les échéances les plus anciennes d'abord
 * (règle par défaut du cahier des charges, M5).
 */
export function imputerPlusAncienne(montant: Cents, echeances: readonly EcheanceOuverte[]): ResultatImputation {
  if (!Number.isInteger(montant) || montant <= 0) throw new Error('Le montant encaissé doit être positif');
  const triees = [...echeances].sort((a, b) => compareIsoDate(a.dateEcheance, b.dateEcheance) || a.id.localeCompare(b.id));
  let restant = montant;
  const imputations: Imputation[] = [];
  for (const e of triees) {
    if (restant === 0) break;
    const du = e.montant - e.montantPaye;
    if (du <= 0) continue;
    const part = Math.min(du, restant);
    imputations.push({ echeanceId: e.id, montant: part });
    restant -= part;
  }
  return { imputations, tropPercu: restant };
}

/** Vérifie une imputation manuelle : pas de dépassement du dû ni du montant encaissé. */
export function verifierImputationManuelle(
  montant: Cents,
  echeances: readonly EcheanceOuverte[],
  imputations: readonly Imputation[],
): ResultatImputation {
  const parId = new Map(echeances.map((e) => [e.id, e]));
  let total = 0;
  const vues = new Set<string>();
  for (const imp of imputations) {
    const e = parId.get(imp.echeanceId);
    if (!e) throw new Error(`Échéance inconnue : ${imp.echeanceId}`);
    if (vues.has(imp.echeanceId)) throw new Error(`Échéance imputée deux fois : ${imp.echeanceId}`);
    vues.add(imp.echeanceId);
    if (!Number.isInteger(imp.montant) || imp.montant <= 0) throw new Error('Montant imputé invalide');
    if (imp.montant > e.montant - e.montantPaye) throw new Error(`Imputation supérieure au reste dû de ${imp.echeanceId}`);
    total += imp.montant;
  }
  if (total > montant) throw new Error('Les imputations dépassent le montant encaissé');
  return { imputations: [...imputations], tropPercu: montant - total };
}
