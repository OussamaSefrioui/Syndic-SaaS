import { Cents } from './money';

export interface PartLot {
  lotId: string;
  /** Tantièmes du lot dans la clé (ou 1 pour une répartition à parts égales). */
  tantiemes: number;
}

export interface LigneRepartie {
  lotId: string;
  montant: Cents;
}

/**
 * Répartit un montant global entre les lots au prorata des tantièmes,
 * arrondi au centime. L'écart d'arrondi est porté sur le plus gros lot
 * (règle de l'architecture technique, §5.1). À tantièmes égaux, le premier lot
 * dans l'ordre fourni porte l'écart.
 */
export function repartir(total: Cents, parts: readonly PartLot[]): LigneRepartie[] {
  if (!Number.isInteger(total) || total < 0) throw new Error('Le montant à répartir doit être un entier positif de centimes');
  if (parts.length === 0) throw new Error('Aucun lot à répartir');
  const totalTantiemes = parts.reduce((a, p) => {
    if (!(p.tantiemes >= 0) || !Number.isFinite(p.tantiemes)) throw new Error(`Tantièmes invalides pour le lot ${p.lotId}`);
    return a + p.tantiemes;
  }, 0);
  if (totalTantiemes <= 0) throw new Error('La somme des tantièmes doit être positive');

  const lignes = parts.map((p) => ({ lotId: p.lotId, montant: Math.round((total * p.tantiemes) / totalTantiemes) }));
  const ecart = total - lignes.reduce((a, l) => a + l.montant, 0);
  if (ecart !== 0) {
    let idx = 0;
    parts.forEach((p, i) => {
      if (p.tantiemes > parts[idx]!.tantiemes) idx = i;
    });
    lignes[idx]!.montant += ecart;
  }
  return lignes;
}

/** Répartition à parts égales (chaque lot compte pour 1). */
export function repartirPartsEgales(total: Cents, lotIds: readonly string[]): LigneRepartie[] {
  return repartir(total, lotIds.map((lotId) => ({ lotId, tantiemes: 1 })));
}
