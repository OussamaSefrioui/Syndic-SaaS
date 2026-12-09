import { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import { api, creerApp, creerSuperAdmin, login } from './helpers';

/**
 * Tests d'étanchéité entre sociétés (cahier des charges §6.1, critère de recette) :
 * deux tenants, et aucune route ni requête SQL directe ne doit croiser leurs données.
 */
describe('Étanchéité entre sociétés', () => {
  let app: INestApplication;
  let A: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let tA: string;
  let tB: string;
  const idsA: Record<string, string> = {};

  beforeAll(async () => {
    app = await creerApp();
    await creerSuperAdmin('editeur2@plateforme.ma', 'editeur-mot-de-passe');
    const E = api(app, await login(app, 'editeur2@plateforme.ma', 'editeur-mot-de-passe'));
    tA = (await E.post('/platform/societes', { raisonSociale: 'Société Alpha', sousDomaine: 'alpha', admin: { email: 'a@alpha.ma', nom: 'A', password: 'alpha-mot-de-passe' } }).expect(201)).body.id;
    tB = (await E.post('/platform/societes', { raisonSociale: 'Société Beta', sousDomaine: 'beta', admin: { email: 'b@beta.ma', nom: 'B', password: 'beta-mot-de-passe' } }).expect(201)).body.id;
    A = api(app, await login(app, 'a@alpha.ma', 'alpha-mot-de-passe'));
    B = api(app, await login(app, 'b@beta.ma', 'beta-mot-de-passe'));

    idsA.copro = (await A.post('/coproprietes', { nom: 'Copro Alpha', type: 'immeuble' }).expect(201)).body.id;
    idsA.lot = (await A.post(`/coproprietes/${idsA.copro}/lots`, { numero: '1', type: 'appartement', tantiemes: 100 }).expect(201)).body.id;
    idsA.personne = (await A.post('/personnes', { nom: 'Bennani', email: 'bennani@example.ma' }).expect(201)).body.id;
    await A.post('/proprietes', { personneId: idsA.personne, lotId: idsA.lot, dateDebut: '2026-01-01' }).expect(201);
    idsA.appel = (await A.post(`/coproprietes/${idsA.copro}/appels`, {
      libelle: 'Appel', type: 'budget', mode: 'montant_par_lot', montantParLot: '1000', periodeDebut: '2027-01-01', periodeFin: '2027-03-31',
      plan: { periodicite: 'ponctuelle', nombreEcheances: 1, premiereEcheance: '2027-01-01' },
    }).expect(201)).body.id;
    await A.post(`/appels/${idsA.appel}/emettre`).expect(201);
    idsA.paiement = (await A.post('/encaissements', { lotId: idsA.lot, mode: 'virement', montant: '500', dateEncaissement: '2027-01-02' }).expect(201)).body.id;
  });
  afterAll(() => app.close());

  it('les listes de B ne contiennent rien de A', async () => {
    expect((await B.get('/coproprietes').expect(200)).body).toEqual([]);
    expect((await B.get('/personnes').expect(200)).body).toEqual([]);
  });

  it.each([
    ['GET', () => `/coproprietes/${idsA.copro}`],
    ['GET', () => `/coproprietes/${idsA.copro}/lots`],
    ['GET', () => `/coproprietes/${idsA.copro}/appels`],
    ['GET', () => `/coproprietes/${idsA.copro}/situation`],
    ['GET', () => `/coproprietes/${idsA.copro}/impayes.xlsx`],
    ['GET', () => `/appels/${idsA.appel}`],
    ['GET', () => `/lots/${idsA.lot}/situation`],
    ['GET', () => `/lots/${idsA.lot}/encaissements`],
    ['GET', () => `/personnes/${idsA.personne}`],
  ])('B reçoit 404 sur %s %s', async (_m, url) => {
    await B.get(url()).expect(404);
  });

  it.each([
    ['/coproprietes/:copro/lots', () => ({ url: `/coproprietes/${idsA.copro}/lots`, body: { numero: '99', type: 'cave', tantiemes: 1 } })],
    ['/coproprietes/:copro/appels', () => ({ url: `/coproprietes/${idsA.copro}/appels`, body: { libelle: 'X', type: 'budget', mode: 'montant_par_lot', montantParLot: '1', periodeDebut: '2027-01-01', periodeFin: '2027-01-31', plan: { periodicite: 'ponctuelle', nombreEcheances: 1, premiereEcheance: '2027-01-01' } } })],
    ['/appels/:id/emettre', () => ({ url: `/appels/${idsA.appel}/emettre`, body: {} })],
    ['/appels/:id/annuler', () => ({ url: `/appels/${idsA.appel}/annuler`, body: {} })],
    ['/encaissements', () => ({ url: '/encaissements', body: { lotId: idsA.lot, mode: 'especes', montant: '1', dateEncaissement: '2027-01-01' } })],
    ['/encaissements/:id/contre-passer', () => ({ url: `/encaissements/${idsA.paiement}/contre-passer`, body: { motif: 'tentative' } })],
    ['/proprietes', () => ({ url: '/proprietes', body: { personneId: idsA.personne, lotId: idsA.lot, dateDebut: '2026-01-01' } })],
    ['/personnes/:id/acces', () => ({ url: `/personnes/${idsA.personne}/acces`, body: { email: 'pirate@beta.ma', password: 'pirate-mot-de-passe' } })],
  ])('B ne peut pas écrire via %s', async (_n, f) => {
    const { url, body } = f();
    const r = await B.post(url, body);
    expect([400, 404, 422]).toContain(r.status);
  });

  it('les données de A sont intactes après les tentatives de B', async () => {
    const s = (await A.get(`/lots/${idsA.lot}/situation?date=2027-02-01`).expect(200)).body;
    expect(s.situation).toMatchObject({ appele: '1000.00', encaisse: '500.00' });
    expect(s.encaissements).toHaveLength(1);
    expect((await A.get(`/appels/${idsA.appel}`).expect(200)).body.statut).toBe('emis');
  });

  it('le jeton de A est refusé sur le sous-domaine de B', async () => {
    const r = await A.get('/coproprietes').set('Host', 'beta.plateforme.ma');
    expect(r.status).toBe(403);
    await A.get('/coproprietes').set('Host', 'alpha.plateforme.ma').expect(200);
  });

  it('RLS bloque en SQL direct, même sans filtre applicatif', async () => {
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      const tables = ['copropriete', 'lot', 'person', 'ownership', 'fund_call', 'fund_call_line', 'installment', 'installment_plan', 'payment', 'payment_allocation', 'receipt_sequence', 'unit_group'];
      // Sans tenant : rien n'est visible.
      for (const t of tables) expect((await c.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n).toBe(0);
      // Sous le tenant B : rien de A n'est visible ni modifiable.
      await c.query('BEGIN');
      await c.query(`SELECT set_config('app.tenant_id', $1, true)`, [tB]);
      for (const t of tables) expect((await c.query(`SELECT count(*)::int n FROM ${t} WHERE tenant_id = $1`, [tA])).rows[0].n).toBe(0);
      const u = await c.query(`UPDATE lot SET tantiemes = 1 WHERE id = $1`, [idsA.lot]);
      expect(u.rowCount).toBe(0);
      await expect(c.query(`INSERT INTO copropriete (tenant_id, nom, type) VALUES ($1, 'intrus', 'immeuble')`, [tA])).rejects.toThrow(/row-level security/);
      await c.query('ROLLBACK');
      // Le rôle applicatif ne contourne pas RLS.
      const r = await c.query(`SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user`);
      expect(r.rows[0].rolbypassrls).toBe(false);
    } finally {
      await c.end();
    }
  });
});
