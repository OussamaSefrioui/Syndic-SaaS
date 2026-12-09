import { Shell } from '@/components/shell';
import { api } from '@/lib/api';
import type { CoproprieteDetail } from '@/lib/types';

export default async function CoproLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await api<CoproprieteDetail>(`/coproprietes/${id}`);
  return <Shell copro={{ id: c.id, nom: c.nom }}>{children}</Shell>;
}
