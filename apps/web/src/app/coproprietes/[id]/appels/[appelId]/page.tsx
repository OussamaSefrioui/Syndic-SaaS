import { getLocale, getTranslations } from 'next-intl/server';
import { Kpi } from '@/components/shell';
import { Statut } from '@/components/statut';
import { api } from '@/lib/api';
import { date, mad } from '@/lib/format';
import type { Appel } from '@/lib/types';
import { ActionsAppel } from './actions-appel';

export default async function AppelDetail({ params }: { params: Promise<{ id: string; appelId: string }> }) {
  const { id, appelId } = await params;
  const t = await getTranslations('appels');
  const locale = await getLocale();
  const a = await api<Appel>(`/appels/${appelId}`);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{a.libelle} <Statut ns="appels.statuts" valeur={a.statut} /></h1>
          <p className="text-sm text-stone-500">{t(`types.${a.type}`)} · {date(a.periodeDebut, locale)} – {date(a.periodeFin, locale)}</p>
        </div>
        <ActionsAppel coproId={id} appelId={a.id} statut={a.statut} />
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi libelle={t('montant')} valeur={mad(a.montantTotal, locale)} aide={`${a.lignes?.length ?? 0} lots`} />
        <Kpi libelle={t('periodicite')} valeur={`${t(`periodicites.${a.plan.periodicite}`)} × ${a.plan.nombreEcheances}`} />
        <Kpi libelle={t('premiere')} valeur={date(a.plan.premiereEcheance, locale)} />
      </div>
      <div className="carte overflow-x-auto">
        <table className="tableau">
          <tbody>
            {a.lignes?.map((l) => (
              <tr key={l.id}><td className="font-medium">{l.numero}</td><td className="num">{mad(l.montant, locale)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
