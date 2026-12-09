/** Client de l'API pour le portail copropriétaire. L'URL vient de EXPO_PUBLIC_API_URL. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

export interface Espace { membershipId: string; tenantId: string; type: string; role: string; societe: string; sousDomaine: string }
export interface Situation {
  lot: { id: string; numero: string; type: string; referencePaiement: string };
  situation: { resteAPayer: string; montantEnRetard: string; joursRetardMax: number; prochaineEcheance: { date: string; montant: string } | null };
  echeances: { id: string; libelle: string; dateEcheance: string; montant: string; resteDu: string; statut: string }[];
  encaissements: { id: string; date: string; mode: string; montant: string; numeroRecu: string; statut: string }[];
}

export class ErreurApi extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function appel<T>(path: string, token: string | null, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ErreurApi(res.status, (data as { message?: string }).message ?? res.statusText);
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    appel<{ accessToken: string; espaceCourant: Espace | null; espaces: Espace[] }>('/auth/login', null, { email, password }),
  choisirEspace: (token: string, tenantId: string) => appel<{ accessToken: string; espaceCourant: Espace }>('/auth/espace', token, { tenantId }),
  maSituation: (token: string) => appel<{ lots: Situation[] }>('/moi/situation', token),
};
