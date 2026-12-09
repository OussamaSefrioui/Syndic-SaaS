import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, PoolClient } from 'pg';
import { config } from '../config';
import * as schema from './schema';

export type Tx = NodePgDatabase<typeof schema> & { $client: PoolClient };

export interface DbContext {
  tenantId: string;
  userId: string;
}

/**
 * Point d'accès unique à la base. Chaque opération métier s'exécute dans une
 * transaction où app.tenant_id et app.user_id sont posés en SET LOCAL :
 * les politiques RLS filtrent alors toutes les lectures et écritures.
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly appPool = new Pool({ connectionString: config.databaseUrl, max: 20 });
  private readonly platformPool = new Pool({ connectionString: config.databasePlatformUrl, max: 5 });

  async withTenant<T>(ctx: DbContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.run(this.appPool, async (client) => {
      await client.query(
        `SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true)`,
        [ctx.tenantId, ctx.userId],
      );
    }, fn);
  }

  /** Transaction sans tenant (authentification) : seul app.user_id peut être posé. */
  async withUser<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.run(this.appPool, async (client) => {
      if (userId) await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
    }, fn);
  }

  /** Console éditeur : rôle syndic_platform (BYPASSRLS). À réserver aux super-administrateurs. */
  async asPlatform<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.run(this.platformPool, async () => undefined, fn);
  }

  private async run<T>(pool: Pool, setup: (c: PoolClient) => Promise<void>, fn: (tx: Tx) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await setup(client);
      const tx = drizzle(client, { schema }) as Tx;
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await Promise.all([this.appPool.end(), this.platformPool.end()]);
  }
}
