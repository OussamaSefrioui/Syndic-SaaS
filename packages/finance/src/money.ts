/**
 * Les montants sont manipulés en centimes entiers (number sûr jusqu'à 2^53),
 * puis convertis en chaînes décimales "1234.56" pour la base (NUMERIC(14,2)).
 */
export type Cents = number;

export function toCents(value: string | number): Cents {
  const s = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const m = /^(-)?(\d+)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) throw new Error(`Montant invalide : ${value}`);
  const sign = m[1] ? -1 : 1;
  const units = Number(m[2]);
  const dec = Number((m[3] ?? '0').padEnd(2, '0'));
  return sign * (units * 100 + dec);
}

export function fromCents(cents: Cents): string {
  if (!Number.isInteger(cents)) throw new Error(`Centimes non entiers : ${cents}`);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Format marocain : 12 345,67 MAD (espace comme séparateur de milliers, virgule décimale).
 * fr-MA d'ICU groupe avec des points : on utilise la mise en forme fr-FR, conforme à l'usage.
 */
export function formatMAD(cents: Cents, locale: 'fr' | 'ar' = 'fr'): string {
  const n = new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
  return locale === 'ar' ? `${n} د.م.` : `${n} MAD`;
}

export function sum(values: readonly Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}
