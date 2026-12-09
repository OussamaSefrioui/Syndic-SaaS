import { describe, expect, it } from 'vitest';
import {
  addMonths,
  calculerSituation,
  echelonnementLibre,
  formatMAD,
  fromCents,
  genererEcheancesRegulieres,
  imputerPlusAncienne,
  proposerEchelonnement,
  repartir,
  repartirPartsEgales,
  toCents,
  verifierImputationManuelle,
} from './index';

describe('montants', () => {
  it('convertit en centimes et inversement', () => {
    expect(toCents('1234.5')).toBe(123450);
    expect(toCents('1234,56')).toBe(123456);
    expect(toCents(6000)).toBe(600000);
    expect(toCents('-0.07')).toBe(-7);
    expect(fromCents(123456)).toBe('1234.56');
    expect(fromCents(-7)).toBe('-0.07');
    expect(() => toCents('12.345')).toThrow();
  });

  it('formate au format marocain', () => {
    expect(formatMAD(15210000).replace(/[\u202f\u00a0]/g, ' ')).toBe('152 100,00 MAD');
  });
});

describe('dates', () => {
  it('ajoute des mois en ramenant à la fin du mois', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-03-01', -3)).toBe('2025-12-01');
  });
});

describe('répartition', () => {
  it('répartit selon les tantièmes et porte l’écart d’arrondi sur le plus gros lot', () => {
    const lignes = repartir(100000, [
      { lotId: 'A', tantiemes: 333 },
      { lotId: 'B', tantiemes: 333 },
      { lotId: 'C', tantiemes: 334 },
    ]);
    expect(lignes.reduce((a, l) => a + l.montant, 0)).toBe(100000);
    expect(lignes.find((l) => l.lotId === 'A')!.montant).toBe(33300);
    expect(lignes.find((l) => l.lotId === 'C')!.montant).toBe(33400);
  });

  it('gère un reste non nul', () => {
    const lignes = repartirPartsEgales(100, ['A', 'B', 'C']);
    expect(lignes.map((l) => l.montant)).toEqual([34, 33, 33]);
  });

  it('conserve le total sur 100 lots aux tantièmes irréguliers', () => {
    const parts = Array.from({ length: 100 }, (_, i) => ({ lotId: `L${i}`, tantiemes: 7 + (i % 13) }));
    const total = 123456789;
    expect(repartir(total, parts).reduce((a, l) => a + l.montant, 0)).toBe(total);
  });

  it('refuse des tantièmes nuls', () => {
    expect(() => repartir(100, [{ lotId: 'A', tantiemes: 0 }])).toThrow();
  });
});

describe('échéanciers', () => {
  it('découpe une cotisation annuelle de 6 000 MAD en 4 versements trimestriels', () => {
    const e = genererEcheancesRegulieres({
      montant: toCents(6000),
      premiereEcheance: '2027-01-05',
      periodicite: 'trimestrielle',
      nombreEcheances: 4,
    });
    expect(e.map((x) => x.dateEcheance)).toEqual(['2027-01-05', '2027-04-05', '2027-07-05', '2027-10-05']);
    expect(e.every((x) => x.montant === 150000)).toBe(true);
  });

  it('ajoute le reste à la première échéance', () => {
    const e = genererEcheancesRegulieres({ montant: 1000, premiereEcheance: '2027-01-31', periodicite: 'mensuelle', nombreEcheances: 3 });
    expect(e.map((x) => x.montant)).toEqual([334, 333, 333]);
    expect(e[1]!.dateEcheance).toBe('2027-02-28');
  });

  it('valide un échelonnement libre', () => {
    expect(() =>
      echelonnementLibre(1000, [
        { dateEcheance: '2027-01-01', montant: 400 },
        { dateEcheance: '2027-02-01', montant: 500 },
      ]),
    ).toThrow(/diffère/);
    expect(
      echelonnementLibre(1000, [
        { dateEcheance: '2027-01-01', montant: 400 },
        { dateEcheance: '2027-02-01', montant: 600 },
      ]),
    ).toHaveLength(2);
  });

  it('propose un arriéré étalé sur 6 mois', () => {
    const e = proposerEchelonnement(toCents('4500.00'), '2027-01-10', 6);
    expect(e).toHaveLength(6);
    expect(e.reduce((a, x) => a + x.montant, 0)).toBe(450000);
    expect(e[5]!.dateEcheance).toBe('2027-06-10');
  });
});

describe('imputation', () => {
  const echeances = [
    { id: 'e2', dateEcheance: '2027-02-01', montant: 1000, montantPaye: 0 },
    { id: 'e1', dateEcheance: '2027-01-01', montant: 1000, montantPaye: 400 },
    { id: 'e3', dateEcheance: '2027-03-01', montant: 1000, montantPaye: 0 },
  ];

  it('impute sur les échéances les plus anciennes', () => {
    const r = imputerPlusAncienne(1200, echeances);
    expect(r.imputations).toEqual([
      { echeanceId: 'e1', montant: 600 },
      { echeanceId: 'e2', montant: 600 },
    ]);
    expect(r.tropPercu).toBe(0);
  });

  it('conserve le trop-perçu', () => {
    expect(imputerPlusAncienne(5000, echeances).tropPercu).toBe(2400);
  });

  it('contrôle une imputation manuelle', () => {
    expect(() => verifierImputationManuelle(500, echeances, [{ echeanceId: 'e1', montant: 700 }])).toThrow();
    expect(verifierImputationManuelle(500, echeances, [{ echeanceId: 'e3', montant: 300 }]).tropPercu).toBe(200);
  });
});

describe('situation de paiement', () => {
  it('calcule reste à payer, retard et ancienneté', () => {
    const s = calculerSituation(
      [
        { dateEcheance: '2026-06-01', montant: 1000, montantPaye: 0 },
        { dateEcheance: '2026-11-01', montant: 1000, montantPaye: 500 },
        { dateEcheance: '2026-12-01', montant: 1000, montantPaye: 1000 },
        { dateEcheance: '2027-01-01', montant: 1000, montantPaye: 0 },
        { dateEcheance: '2026-01-01', montant: 9999, montantPaye: 0, statut: 'reechelonnee' },
        { dateEcheance: '2026-01-01', montant: 8888, montantPaye: 0, statut: 'annulee' },
      ],
      '2026-12-09',
    );
    expect(s.appele).toBe(4000);
    expect(s.encaisse).toBe(1500);
    expect(s.resteAPayer).toBe(2500);
    expect(s.montantEnRetard).toBe(1500);
    expect(s.echeancesImpayees).toBe(2);
    expect(s.joursRetardMax).toBe(191);
    expect(s.anciennete).toEqual({ j0_30: 0, j31_90: 500, j91_180: 0, plus180: 1000 });
    expect(s.tauxPaiement).toBeCloseTo(1500 / 3000);
    expect(s.prochaineEcheance).toEqual({ date: '2027-01-01', montant: 1000 });
  });

  it('une échéance rééchelonnée ne garde que sa part payée', () => {
    const s = calculerSituation(
      [
        { dateEcheance: '2026-01-01', montant: 1000, montantPaye: 300, statut: 'reechelonnee' },
        { dateEcheance: '2027-01-01', montant: 700, montantPaye: 0 },
      ],
      '2026-12-09',
    );
    expect(s.appele).toBe(1000);
    expect(s.encaisse).toBe(300);
    expect(s.resteAPayer).toBe(700);
    expect(s.montantEnRetard).toBe(0);
  });

  it('un lot sans échéance échue est à jour', () => {
    const s = calculerSituation([{ dateEcheance: '2027-01-01', montant: 1000, montantPaye: 0 }], '2026-12-09');
    expect(s.tauxPaiement).toBe(1);
    expect(s.montantEnRetard).toBe(0);
  });
});
