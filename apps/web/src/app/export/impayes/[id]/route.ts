import { NextRequest } from 'next/server';
import { relayer } from '../../proxy-fichier';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = req.nextUrl.searchParams.get('date');
  return relayer(`/coproprietes/${encodeURIComponent(id)}/impayes.xlsx${d ? `?date=${encodeURIComponent(d)}` : ''}`);
}
