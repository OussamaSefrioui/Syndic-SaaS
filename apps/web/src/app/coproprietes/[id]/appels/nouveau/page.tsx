import { getTranslations } from 'next-intl/server';
import { api } from '@/lib/api';
import type { Lot } from '@/lib/types';
import { FormAppel } from './form-appel';

export default async function NouvelAppel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations('appels');
  const lots = await api<Lot[]>(`/coproprietes/${id}/lots`);
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">{t('nouveau')}</h1>
      <FormAppel coproId={id} lots={lots.map((l) => ({ id: l.id, numero: l.numero, tantiemes: l.tantiemes, proprietaire: l.proprietaires.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ') }))} />
    </>
  );
}
