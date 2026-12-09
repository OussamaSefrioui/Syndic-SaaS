/** Montants au format marocain : 12 345,67 MAD (espace comme séparateur de milliers, virgule décimale). */
export function montant(value: string | number, locale = 'fr'): string {
  const n = typeof value === 'string' ? Number(value) : value;
  // fr-MA d'ICU groupe avec des points ; l'usage au Maroc (et les maquettes) est l'espace.
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

export function mad(value: string | number, locale = 'fr'): string {
  return locale === 'ar' ? `${montant(value, locale)} د.م.` : `${montant(value, locale)} MAD`;
}

export function date(iso: string, locale = 'fr'): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

export function pourcent(x: number, locale = 'fr'): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(x);
}

export const aujourdhui = () => new Date().toISOString().slice(0, 10);
