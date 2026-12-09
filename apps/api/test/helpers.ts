import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import { Client } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';

export async function creerApp(): Promise<INestApplication> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  app.setGlobalPrefix('v1', { exclude: ['health'] });
  await app.init();
  return app;
}

export async function admin<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

/** Crée un super-administrateur éditeur directement en base (pas d'API publique pour cela). */
export async function creerSuperAdmin(email: string, password: string) {
  const h = await hash(password, { algorithm: 2 });
  await admin((c) => c.query(`INSERT INTO user_account (email, nom, password_hash, is_platform_admin) VALUES ($1, 'Éditeur', $2, true) ON CONFLICT (email) DO NOTHING`, [email, h]));
}

export async function login(app: INestApplication, email: string, password: string, tenantId?: string): Promise<string> {
  const r = await request(app.getHttpServer()).post('/v1/auth/login').send({ email, password, tenantId }).expect(201);
  return r.body.accessToken;
}

export const api = (app: INestApplication, token: string) => ({
  get: (url: string) => request(app.getHttpServer()).get(`/v1${url}`).set('Authorization', `Bearer ${token}`),
  post: (url: string, body?: object) => request(app.getHttpServer()).post(`/v1${url}`).set('Authorization', `Bearer ${token}`).send(body ?? {}),
  patch: (url: string, body?: object) => request(app.getHttpServer()).patch(`/v1${url}`).set('Authorization', `Bearer ${token}`).send(body ?? {}),
  upload: (url: string, buf: Buffer) =>
    request(app.getHttpServer()).post(`/v1${url}`).set('Authorization', `Bearer ${token}`).attach('fichier', buf, 'lots.xlsx'),
});
