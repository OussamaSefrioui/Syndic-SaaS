import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const API_URL = process.env.API_URL ?? 'http://localhost:3001/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body: unknown) {
    super(message);
  }
}

export async function getToken() {
  return (await cookies()).get('token')?.value;
}

/** Appel de l'API côté serveur avec le jeton de session (cookie httpOnly). */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const token = await getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, body, cache: 'no-store' });
  if (res.status === 401) redirect('/login');
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = typeof data === 'object' && data && 'message' in data ? String((data as { message: unknown }).message) : res.statusText;
    throw new ApiError(res.status, msg, data);
  }
  return data as T;
}

/** Résultat d'action serveur sérialisable pour les formulaires. */
export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; message: string; erreurs?: { champ?: string; message: string; ligne?: number }[] };

export async function action<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ApiError) {
      const b = e.body as { erreurs?: { champ?: string; message: string }[] } | undefined;
      return { ok: false, message: e.message, erreurs: b?.erreurs };
    }
    throw e;
  }
}
