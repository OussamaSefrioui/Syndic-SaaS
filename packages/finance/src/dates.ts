/** Dates calendaires ISO "YYYY-MM-DD", sans fuseau horaire. */
export type IsoDate = string;

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(d: IsoDate): { y: number; m: number; day: number } {
  const r = RE.exec(d);
  if (!r) throw new Error(`Date invalide : ${d}`);
  const y = Number(r[1]);
  const m = Number(r[2]);
  const day = Number(r[3]);
  if (m < 1 || m > 12 || day < 1 || day > daysInMonth(y, m)) throw new Error(`Date invalide : ${d}`);
  return { y, m, day };
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function formatIsoDate(y: number, m: number, day: number): IsoDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Ajoute n mois ; le jour est ramené à la fin du mois si besoin (31 janv. + 1 mois = 28/29 févr.). */
export function addMonths(d: IsoDate, n: number): IsoDate {
  const { y, m, day } = parseIsoDate(d);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return formatIsoDate(ny, nm, Math.min(day, daysInMonth(ny, nm)));
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.day) - Date.UTC(a.y, a.m - 1, a.day)) / 86_400_000);
}

export function compareIsoDate(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
