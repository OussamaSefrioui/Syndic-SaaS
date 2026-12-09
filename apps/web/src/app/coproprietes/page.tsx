import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Shell } from '@/components/shell';
import { api } from '@/lib/api';
import type { Copropriete } from '@/lib/types';
import { NouvelleCopro } from './nouvelle-copro';

export default async function Coproprietes() {
  const t = await getTranslations('copros');
  const copros = await api<Copropriete[]>('/coproprietes');
  return (
    <Shell>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t('titre')}</h1>
        <NouvelleCopro />
      </div>
      {copros.length === 0 ? (
        <p className="text-stone-500">{t('aucune')}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {copros.map((c) => (
            <Link key={c.id} href={`/coproprietes/${c.id}/lots`} className="carte block p-5 hover:border-marque">
              <p className="font-semibold">{c.nom}</p>
              <p className="mt-1 text-sm text-stone-500">{t(`types.${c.type}`)}{c.ville ? ` · ${c.ville}` : ''}</p>
            </Link>
          ))}
        </div>
      )}
    </Shell>
  );
}
