'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL } from './api';
import type { Espace } from './types';

const COOKIE = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };

export async function connexion(_: unknown, form: FormData): Promise<{ erreur?: string; espaces?: Espace[] }> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.get('email'), password: form.get('password'), tenantId: form.get('tenantId') || undefined }),
  });
  if (!res.ok) return { erreur: 'login' };
  const data = (await res.json()) as { accessToken: string; espaceCourant: Espace | null; espaces: Espace[] };
  const c = await cookies();
  c.set('token', data.accessToken, { ...COOKIE, maxAge: 60 * 60 * 8 });
  if (!data.espaceCourant) {
    if (data.espaces.length === 0) return { erreur: 'login' };
    return { espaces: data.espaces };
  }
  c.set('espace', JSON.stringify(data.espaceCourant), { ...COOKIE, maxAge: 60 * 60 * 8 });
  redirect('/');
}

export async function choisirEspace(tenantId: string) {
  const c = await cookies();
  const res = await fetch(`${API_URL}/auth/espace`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.get('token')?.value}` },
    body: JSON.stringify({ tenantId }),
  });
  if (!res.ok) redirect('/login');
  const data = (await res.json()) as { accessToken: string; espaceCourant: Espace };
  c.set('token', data.accessToken, { ...COOKIE, maxAge: 60 * 60 * 8 });
  c.set('espace', JSON.stringify(data.espaceCourant), { ...COOKIE, maxAge: 60 * 60 * 8 });
  redirect('/');
}

export async function deconnexion() {
  const c = await cookies();
  c.delete('token');
  c.delete('espace');
  redirect('/login');
}

export async function changerLangue() {
  const c = await cookies();
  c.set('locale', c.get('locale')?.value === 'ar' ? 'fr' : 'ar', { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
}

export async function espaceCourant(): Promise<Espace | null> {
  const v = (await cookies()).get('espace')?.value;
  try {
    return v ? (JSON.parse(v) as Espace) : null;
  } catch {
    return null;
  }
}
