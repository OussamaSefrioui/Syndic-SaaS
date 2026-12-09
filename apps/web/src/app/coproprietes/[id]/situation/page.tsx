import { Download } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Kpi } from '@/components/shell';
import { Retard } from '@/components/statut';
import { api } from '@/lib/api';
import { date, mad, pourcent } from '@/lib/format';
import type { SituationCopro } from '@/lib/types';

export default async function Situation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> }) {
  const { id } = await params;
  const { date: d } = await searchParams;
  const t = await getTranslations('situation');
  const tl = await getTranslations('lots');
  const locale = await getLocale();
  const s = await api<SituationCopro>(`/coproprietes/${id}/situation${d ? `?date=${encodeURIComponent(d)}` : ''}`);
  const tri = [...s.lots].sort((a, b) => Number(b.situation.montantEnRetard) - Number(a.situation.montantEnRetard));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('titre')}</h1>
          <form className="mt-1 flex items-center gap-2 text-sm text-stone-500">
            {t('auDate')} <input type="date" name="date" defaultValue={s.date} className="champ w-auto py-1" />
            <button className="btn-secondaire py-1">OK</button>
          </form>
        </div>
        <a className="btn-secondaire" href={`/export/impayes/${id}?date=${s.date}`}><Download size={16} />{t('exporter')}</a>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi libelle={t('appele')} valeur={mad(s.totaux.appele, locale)} />
        <Kpi libelle={t('encaisse')} valeur={mad(s.totaux.encaisse, locale)} />
        <Kpi libelle={t('retard')} valeur={mad(s.totaux.montantEnRetard, locale)} alerte={Number(s.totaux.montantEnRetard) > 0} />
        <Kpi libelle={t('taux')} valeur={pourcent(s.totaux.tauxPaiement, locale)} />
        <Kpi libelle={t('lotsAJour')} valeur={`${s.totaux.lotsAJour} / ${s.totaux.nombreLots}`} aide={pourcent(s.totaux.partLotsAJour, locale)} />
      </div>
      <div className="carte mb-6 p-4">
        <p className="mb-3 text-sm font-medium">{t('anciennete')}</p>
        <div className="grid grid-cols-4 gap-4 text-sm">
          {(['j0_30', 'j31_90', 'j91_180', 'plus180'] as const).map((k, i) => (
            <div key={k}><p className="text-stone-500">{t(`tranches.${k}`)}</p><p className="font-semibold tabular-nums">{mad(s.totaux.anciennete[k], locale)}</p></div>
          ))}
        </div>
      </div>
      <div className="carte overflow-x-auto">
        <table className="tableau">
          <thead><tr><th>{tl('lot')}</th><th>{tl('proprietaire')}</th><th className="num">{t('appele')}</th><th className="num">{t('encaisse')}</th><th className="num">{t('reste')}</th><th className="num">{t('retard')}</th><th>{t('prochaine')}</th><th /></tr></thead>
          <tbody>
            {tri.map((l) => (
              <tr key={l.lotId} className="hover:bg-stone-50">
                <td className="font-semibold"><Link className="hover:text-marque" href={`/coproprietes/${id}/lots/${l.lotId}`}>{l.numero}</Link></td>
                <td>{l.proprietaire ?? '—'}</td>
                <td className="num">{mad(l.situation.appele, locale)}</td>
                <td className="num">{mad(l.situation.encaisse, locale)}</td>
                <td className="num">{mad(l.situation.resteAPayer, locale)}</td>
                <td className={`num ${Number(l.situation.montantEnRetard) > 0 ? 'text-red-600' : ''}`}>{mad(l.situation.montantEnRetard, locale)}</td>
                <td>{l.situation.prochaineEcheance ? date(l.situation.prochaineEcheance.date, locale) : '—'}</td>
                <td><Retard jours={l.situation.joursRetardMax} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
