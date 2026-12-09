import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { Client } from 'pg';
import { api, creerApp, creerSuperAdmin, login } from './helpers';

/**
 * Parcours MVP de bout en bout sur une vraie base PostgreSQL :
 * société → copropriété de 100 lots par import Excel → appel trimestriel →
 * encaissements → situation → échelonnement d'un arriéré sur 6 mois → contre-passation.
 */
describe('Parcours MVP', () => {
  let app: INestApplication;
  let editeur: ReturnType<typeof api>;
  let A: ReturnType<typeof api>;
  let tenantA: string;
  let copro: string;
  let lots: { id: string; numero: string; tantiemes: number; proprietaires: { personId: string }[] }[];

  beforeAll(async () => {
    app = await creerApp();
    await creerSuperAdmin('editeur@plateforme.ma', 'editeur-mot-de-passe');
    editeur = api(app, await login(app, 'editeur@plateforme.ma', 'editeur-mot-de-passe'));
  });
  afterAll(() => app.close());

  it('l’éditeur crée une société de gestion et son administrateur', async () => {
    const r = await editeur.post('/platform/societes', {
      raisonSociale: 'Atlas Syndic SARL', sousDomaine: 'atlas', ice: '001234567000089',
      admin: { email: 'admin@atlas.ma', nom: 'Admin Atlas', password: 'atlas-mot-de-passe' },
    }).expect(201);
    tenantA = r.body.id;
    A = api(app, await login(app, 'admin@atlas.ma', 'atlas-mot-de-passe'));
    expect((await A.get('/societe').expect(200)).body.raisonSociale).toBe('Atlas Syndic SARL');
  });

  it('refuse la console éditeur à un administrateur de société', async () => {
    await A.get('/platform/societes').expect(403);
  });

  it('ouvre une copropriété de 100 lots par import Excel', async () => {
    const c = await A.post('/coproprietes', { nom: 'Résidence Les Orangers', type: 'multi_immeubles', ville: 'Casablanca' }).expect(201);
    copro = c.body.id;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Lots');
    ws.addRow(['numero', 'type', 'tantiemes', 'superficie', 'etage', 'batiment', 'tf', 'nom', 'prenom', 'email', 'tel', 'solde']);
    for (let i = 1; i <= 100; i++) {
      const bat = i <= 50 ? 'A' : 'B';
      ws.addRow([`${bat}-${String(i).padStart(3, '0')}`, i % 10 === 0 ? 'commerce' : 'appartement', 80 + (i % 7) * 10, 70 + i, String(i % 5), bat, '', `Nom${i}`, `Prénom${i}`, `proprio${i}@example.ma`, '', i === 1 ? '1500,00' : '']);
    }
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const t0 = Date.now();
    const r = await A.upload(`/coproprietes/${copro}/import?dateOuverture=2026-10-01`, buf).expect(201);
    expect(r.body).toMatchObject({ importe: true, lots: 100, personnesCreees: 100 });
    expect(Date.now() - t0).toBeLessThan(30_000);

    lots = (await A.get(`/coproprietes/${copro}/lots`).expect(200)).body;
    expect(lots).toHaveLength(100);
    expect(lots[0]!.proprietaires).toHaveLength(1);
    const detail = (await A.get(`/coproprietes/${copro}`).expect(200)).body;
    expect(detail.groupes.map((g: { nom: string }) => g.nom).sort()).toEqual(['A', 'B']);
  });

  it('refuse un import invalide sans rien écrire', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Lots');
    ws.addRow(['entête']);
    ws.addRow(['X-1', 'chateau', 'abc']);
    ws.addRow(['A-001', 'appartement', 100]);
    const r = await A.upload(`/coproprietes/${copro}/import`, Buffer.from(await wb.xlsx.writeBuffer())).expect(201);
    expect(r.body.importe).toBe(false);
    expect(r.body.erreurs.length).toBeGreaterThanOrEqual(2);
    expect((await A.get(`/coproprietes/${copro}/lots`).expect(200)).body).toHaveLength(100);
  });

  let appelId: string;
  it('crée puis émet un appel de fonds trimestriel réparti aux tantièmes', async () => {
    const r = await A.post(`/coproprietes/${copro}/appels`, {
      libelle: 'Charges courantes 2027', type: 'budget', mode: 'repartition', montantGlobal: '600000.00', cle: 'tantiemes',
      periodeDebut: '2027-01-01', periodeFin: '2027-12-31',
      plan: { periodicite: 'trimestrielle', nombreEcheances: 4, premiereEcheance: '2027-01-05' },
    }).expect(201);
    appelId = r.body.id;
    expect(r.body.statut).toBe('brouillon');
    const detail = (await A.get(`/appels/${appelId}`).expect(200)).body;
    const total = detail.lignes.reduce((a: number, l: { montant: string }) => a + Math.round(Number(l.montant) * 100), 0);
    expect(total).toBe(60_000_000);

    const e = await A.post(`/appels/${appelId}/emettre`).expect(201);
    expect(e.body.statut).toBe('emis');
    expect(e.body.echeancesGenerees).toBe(400);
    await A.post(`/appels/${appelId}/emettre`).expect(422);
  });

  it('encaisse un chèque, impute sur la plus ancienne échéance et numérote le reçu', async () => {
    const lot1 = lots.find((l) => l.numero === 'A-001')!;
    const s0 = (await A.get(`/lots/${lot1.id}/situation?date=2027-01-03`).expect(200)).body;
    expect(s0.situation.montantEnRetard).toBe('1500.00'); // solde d'ouverture échu
    const r = await A.post('/encaissements', { lotId: lot1.id, mode: 'cheque', montant: '2000', dateEncaissement: '2027-01-10', reference: 'CHQ 123' }).expect(201);
    expect(r.body.numeroRecu).toBe('2027-000001');
    expect(r.body.imputations[0].montant).toBe('1500.00');
    const s = (await A.get(`/lots/${lot1.id}/situation?date=2027-02-01`).expect(200)).body;
    expect(s.situation.encaisse).toBe('2000.00');
    const r2 = await A.post('/encaissements', { lotId: lot1.id, mode: 'especes', montant: '10', dateEncaissement: '2027-01-11' }).expect(201);
    expect(r2.body.numeroRecu).toBe('2027-000002');
  });

  it('échelonne un arriéré sur 6 mois et met à jour le reste à payer à chaque versement', async () => {
    const lot2 = lots.find((l) => l.numero === 'A-002')!;
    const avant = (await A.get(`/lots/${lot2.id}/situation?date=2027-08-01`).expect(200)).body;
    const echues = avant.echeances.filter((e: { statut: string }) => e.statut === 'echue');
    expect(echues).toHaveLength(3);
    const du = echues.reduce((a: number, e: { resteDu: string }) => a + Math.round(Number(e.resteDu) * 100), 0);
    const base = Math.floor(du / 6);
    const versements = Array.from({ length: 6 }, (_, i) => ({
      dateEcheance: `2027-${String(8 + i > 12 ? 8 + i - 12 : 8 + i).padStart(2, '0')}-15`.replace(/^2027-(0[1-2])/, '2028-$1'),
      montant: ((i === 0 ? base + (du - base * 6) : base) / 100).toFixed(2),
    }));
    const r = await A.post('/reechelonnements', { lotId: lot2.id, echeanceIds: echues.map((e: { id: string }) => e.id), versements, motif: 'Accord du 1er août' }).expect(201);
    expect(r.body.echeances).toHaveLength(6);

    const apres = (await A.get(`/lots/${lot2.id}/situation?date=2027-08-01`).expect(200)).body;
    expect(apres.situation.montantEnRetard).toBe('0.00');
    expect(apres.situation.resteAPayer).toBe(avant.situation.resteAPayer);
    expect(apres.echeances.filter((e: { statut: string }) => e.statut === 'reechelonnee')).toHaveLength(3);

    await A.post('/encaissements', { lotId: lot2.id, mode: 'virement', montant: versements[0]!.montant, dateEncaissement: '2027-08-15' }).expect(201);
    const s = (await A.get(`/lots/${lot2.id}/situation?date=2027-08-20`).expect(200)).body;
    expect(Math.round(Number(s.situation.resteAPayer) * 100)).toBe(Math.round(Number(avant.situation.resteAPayer) * 100) - Math.round(Number(versements[0]!.montant) * 100));
  });

  it('contre-passe un encaissement sans le supprimer', async () => {
    const lot3 = lots.find((l) => l.numero === 'A-003')!;
    const p = (await A.post('/encaissements', { lotId: lot3.id, mode: 'especes', montant: '100', dateEncaissement: '2027-01-20' }).expect(201)).body;
    const r = await A.post(`/encaissements/${p.id}/contre-passer`, { motif: 'Erreur de lot' }).expect(201);
    expect(r.body.contrePassation.montant).toBe('-100.00');
    const s = (await A.get(`/lots/${lot3.id}/situation?date=2027-02-01`).expect(200)).body;
    expect(s.situation.encaisse).toBe('0.00');
    expect(s.encaissements.map((e: { statut: string }) => e.statut).sort()).toEqual(['contre_passation', 'contre_passe']);
    await A.post(`/encaissements/${p.id}/contre-passer`, { motif: 'Encore' }).expect(422);
  });

  it('donne la situation de la copropriété et exporte les impayés en Excel', async () => {
    const s = (await A.get(`/coproprietes/${copro}/situation?date=2027-02-01`).expect(200)).body;
    expect(s.totaux.nombreLots).toBe(100);
    expect(s.lots).toHaveLength(100);
    expect(Number(s.totaux.montantEnRetard)).toBeGreaterThan(0);
    const x = await A.get(`/coproprietes/${copro}/impayes.xlsx?date=2027-02-01`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body);
    expect(wb.worksheets[0]!.rowCount).toBeGreaterThan(50);
  });

  it('ouvre le portail à un copropriétaire qui ne voit que ses lots', async () => {
    const lot4 = lots.find((l) => l.numero === 'A-004')!;
    const personId = lot4.proprietaires[0]!.personId;
    await A.post(`/personnes/${personId}/acces`, { email: 'proprio4@example.ma', password: 'proprio-mot-de-passe' }).expect(201);
    const P = api(app, await login(app, 'proprio4@example.ma', 'proprio-mot-de-passe'));
    const moi = (await P.get('/moi/situation?date=2027-02-01').expect(200)).body;
    expect(moi.lots).toHaveLength(1);
    expect(moi.lots[0].lot.numero).toBe('A-004');
    await P.get(`/lots/${lots[0]!.id}/situation`).expect(404);
    await P.get(`/coproprietes/${copro}/situation`).expect(403);
    await P.post('/encaissements', { lotId: lot4.id, mode: 'especes', montant: '1', dateEncaissement: '2027-01-01' }).expect(403);
    expect((await P.get('/coproprietes').expect(200)).body).toHaveLength(1);
  });

  it('limite un gestionnaire aux copropriétés qui lui sont affectées', async () => {
    const autre = (await A.post('/coproprietes', { nom: 'Villas Palmeraie', type: 'villas' }).expect(201)).body.id;
    await A.post('/societe/collaborateurs', { email: 'gest@atlas.ma', nom: 'Gestionnaire', password: 'gestionnaire-mdp', role: 'gestionnaire', coproprieteIds: [autre] }).expect(201);
    const G = api(app, await login(app, 'gest@atlas.ma', 'gestionnaire-mdp'));
    const visibles = (await G.get('/coproprietes').expect(200)).body;
    expect(visibles.map((c: { id: string }) => c.id)).toEqual([autre]);
    await G.get(`/coproprietes/${copro}/lots`).expect(403);
    await G.post('/coproprietes', { nom: 'X', type: 'immeuble' }).expect(403);
  });

  it('suspend une société : ses jetons ne passent plus', async () => {
    await editeur.patch(`/platform/societes/${tenantA}/statut`, { statut: 'suspendu' }).expect(200);
    await A.get('/coproprietes').expect(403);
    await editeur.patch(`/platform/societes/${tenantA}/statut`, { statut: 'actif' }).expect(200);
    await A.get('/coproprietes').expect(200);
  });

  it('interdit en base la suppression ou la modification d’un encaissement', async () => {
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantA]);
      const { rows } = await c.query(`SELECT id FROM payment LIMIT 1`);
      await expect(c.query(`DELETE FROM payment WHERE id = $1`, [rows[0].id])).rejects.toThrow();
      await c.query('ROLLBACK');
      await c.query('BEGIN');
      await c.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantA]);
      await expect(c.query(`UPDATE payment SET montant = 1 WHERE id = $1`, [rows[0].id])).rejects.toThrow(/immuable/);
      await c.query('ROLLBACK');
    } finally {
      await c.end();
    }
  });
});
