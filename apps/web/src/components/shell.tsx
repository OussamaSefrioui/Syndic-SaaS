import { Building2, CalendarClock, LayoutList, LogOut, Wallet, Languages } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { changerLangue, deconnexion, espaceCourant } from '@/lib/session';

export async function Shell({ children, copro }: { children: React.ReactNode; copro?: { id: string; nom: string } }) {
  const t = await getTranslations();
  const espace = await espaceCourant();
  const lien = 'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-stone-700 hover:bg-stone-100';
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 border-e border-stone-200 bg-stone-50 p-4 md:block">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-marque font-bold text-white">{espace?.societe?.[0] ?? 'S'}</div>
          <div className="text-sm font-semibold">{espace?.societe ?? t('app.nom')}</div>
        </div>
        {espace?.type === 'staff' ? (
          <>
            <p className="mb-1 px-3 text-xs font-medium uppercase tracking-wide text-stone-400">{t('nav.pilotage')}</p>
            <Link className={lien} href="/coproprietes"><Building2 size={16} />{t('nav.coproprietes')}</Link>
          </>
        ) : (
          <Link className={lien} href="/portail"><Wallet size={16} />{t('nav.portail')}</Link>
        )}
        {copro && (
          <>
            <p className="mb-1 mt-5 truncate px-3 text-xs font-medium uppercase tracking-wide text-stone-400">{copro.nom}</p>
            <Link className={lien} href={`/coproprietes/${copro.id}/lots`}><LayoutList size={16} />{t('nav.lots')}</Link>
            <p className="mb-1 mt-5 px-3 text-xs font-medium uppercase tracking-wide text-stone-400">{t('nav.finances')}</p>
            <Link className={lien} href={`/coproprietes/${copro.id}/appels`}><CalendarClock size={16} />{t('nav.appels')}</Link>
            <Link className={lien} href={`/coproprietes/${copro.id}/situation`}><Wallet size={16} />{t('nav.situation')}</Link>
          </>
        )}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-3 border-b border-stone-200 bg-white px-6 py-3">
          <form action={changerLangue}><button className="btn-secondaire py-1.5"><Languages size={14} />{t('app.langue')}</button></form>
          <form action={deconnexion}><button className="btn-secondaire py-1.5"><LogOut size={14} />{t('app.deconnexion')}</button></form>
        </header>
        <main className="flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export function Kpi({ libelle, valeur, aide, alerte }: { libelle: string; valeur: string; aide?: string; alerte?: boolean }) {
  return (
    <div className="carte p-4">
      <p className="text-sm text-stone-500">{libelle}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${alerte ? 'text-red-600' : ''}`}>{valeur}</p>
      {aide && <p className="mt-1 text-xs text-stone-500">{aide}</p>}
    </div>
  );
}
