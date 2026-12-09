import { hash } from '@node-rs/argon2';
import { Client } from 'pg';

/**
 * Données de démonstration pour le développement local : un super-administrateur éditeur
 * et une société « Démo Syndic » (sous-domaine demo). Ne jamais lancer en production.
 */
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed interdit en production');
  const url = process.env.DATABASE_PLATFORM_URL;
  if (!url) throw new Error('DATABASE_PLATFORM_URL manquante');
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    await c.query('BEGIN');
    const h = (p: string) => hash(p, { algorithm: 2 });
    await c.query(
      `INSERT INTO user_account (email, nom, password_hash, is_platform_admin) VALUES ('editeur@local.test', 'Éditeur', $1, true) ON CONFLICT (email) DO NOTHING`,
      [await h('editeur-local-123')],
    );
    const t = await c.query(
      `INSERT INTO tenant (raison_sociale, sous_domaine) VALUES ('Démo Syndic', 'demo') ON CONFLICT (sous_domaine) DO UPDATE SET raison_sociale = EXCLUDED.raison_sociale RETURNING id`,
    );
    const u = await c.query(
      `INSERT INTO user_account (email, nom, password_hash) VALUES ('admin@demo.test', 'Admin Démo', $1) ON CONFLICT (email) DO UPDATE SET nom = EXCLUDED.nom RETURNING id`,
      [await h('admin-demo-123')],
    );
    await c.query(
      `INSERT INTO membership (tenant_id, user_account_id, type, role) VALUES ($1, $2, 'staff', 'admin') ON CONFLICT DO NOTHING`,
      [t.rows[0].id, u.rows[0].id],
    );
    await c.query('COMMIT');
    console.log('Seed OK : editeur@local.test / editeur-local-123, admin@demo.test / admin-demo-123');
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
