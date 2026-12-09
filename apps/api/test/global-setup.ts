import { Client } from 'pg';
import { migrate } from '../src/db/migrate';

/** Repart d'un schéma vide puis applique toutes les migrations (rôles créés par scripts/bootstrap-roles.sql). */
export default async function () {
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error('DATABASE_ADMIN_URL requise pour les tests');
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await c.end();
  await migrate(url);
}
