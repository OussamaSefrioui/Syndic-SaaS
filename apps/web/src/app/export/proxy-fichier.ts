import { API_URL, getToken } from '@/lib/api';

/** Relaie un fichier binaire de l'API (Excel) en ajoutant le jeton de session. */
export async function relayer(path: string): Promise<Response> {
  const token = await getToken();
  if (!token) return new Response('Non authentifié', { status: 401 });
  const res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) return new Response(await res.text(), { status: res.status });
  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Content-Disposition': res.headers.get('content-disposition') ?? 'attachment',
    },
  });
}
