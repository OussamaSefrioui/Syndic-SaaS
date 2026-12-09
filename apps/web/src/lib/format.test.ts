import { describe, expect, it } from 'vitest';
import { date, mad, montant } from './format';

const norm = (s: string) => s.replace(/[  ]/g, ' ');

describe('formats marocains', () => {
  it('affiche les montants avec espace et virgule', () => {
    expect(norm(mad('152100'))).toBe('152 100,00 MAD');
    expect(norm(montant(1425.5))).toBe('1 425,50');
  });
  it('affiche les dates jour/mois/année', () => {
    expect(date('2027-01-05')).toBe('05/01/2027');
  });
});
