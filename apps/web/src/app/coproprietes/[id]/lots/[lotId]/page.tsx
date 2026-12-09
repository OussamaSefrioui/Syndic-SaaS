import { getLocale, getTranslations } from 'next-intl/server';
import { Kpi } from '@/components/shell';
import { Retard, Statut } from '@/components/statut';
import { api } from '@/lib/api';
import { date, mad, pourcent } from '@/lib/format';
import type { SituationLot } from '@/lib/types';
import { ContrePasser, Echelonner, Encaisser } from './lot-forms';

export default async function LotDetail({ params }: { params: Promise<{ id: string; lotId: string }> }) {
  const { id, lotId } = await params;
  const t = await getTranslations('lot');
  const ts = await getTranslations('situation');
  const tl = await getTranslations('lots');
  const locale = await getLocale();
  const s = await api<SituationLot>(`/lots/${lotId}/situation`);
  const echues = s.echeances.filter((e) => e.statut === 'echue');
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{tl('lot')} {s.lot.numero} <Retard jours={s.situation.joursRetardMax} /></h1>
          <p className="text-sm text-stone-500">
            {tl(`types.${s.lot.type}`)} · {s.lot.tantiemes} {tl('tantiemes').toLowerCase()} · {s.proprietaires.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ') || '—'}
            {' · '}<span className="font-mono">{s.lot.referencePaiement}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Echelonner coproId={id} lotId={lotId} echues={echues.map((e) => ({ id: e.id, resteDu: e.resteDu }))} />
          <Encaisser coproId={id} lotId={lotId} />
        </div>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi libelle={ts('reste')} valeur={mad(s.situation.resteAPayer, locale)} />
        <Kpi libelle={ts('retard')} valeur={mad(s.situation.montantEnRetard, locale)} alerte={Number(s.situation.montantEnRetard) > 0} aide={s.situation.joursRetardMax ? `${ts('joursRetard')} : ${s.situation.joursRetardMax}` : undefined} />
        <Kpi libelle={ts('taux')} valeur={pourcent(s.situation.tauxPaiement, locale)} />
        <Kpi libelle={ts('prochaine')} valeur={s.situation.prochaineEcheance ? mad(s.situation.prochaineEcheance.montant, locale) : '—'} aide={s.situation.prochaineEcheance ? date(s.situation.prochaineEcheance.date, locale) : undefined} />
      </div>
      <div className="grid gap-6 2xl:grid-cols-[1fr_440px]">
        <div className="carte overflow-x-auto">
          <h2 className="border-b border-stone-200 px-4 py-3 font-semibold">{t('echeances')}</h2>
          <table className="tableau">
            <thead><tr><th>{t('date')}</th><th>{t('libelle')}</th><th className="num">{t('montant')}</th><th className="num">{t('paye')}</th><th className="num">{t('du')}</th><th>{t('statut')}</th></tr></thead>
            <tbody>
              {s.echeances.map((e) => (
                <tr key={e.id} className={e.statut === 'reechelonnee' || e.statut === 'annulee' ? 'text-stone-400' : ''}>
                  <td>{date(e.dateEcheance, locale)}</td>
                  <td>{e.libelle}</td>
                  <td className="num">{mad(e.montant, locale)}</td>
                  <td className="num">{mad(e.montantPaye, locale)}</td>
                  <td className="num">{mad(e.resteDu, locale)}</td>
                  <td><Statut ns="lot.statuts" valeur={e.statut} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="carte h-fit overflow-x-auto">
          <h2 className="border-b border-stone-200 px-4 py-3 font-semibold">{t('encaissements')}</h2>
          <table className="tableau">
            <tbody>
              {s.encaissements.map((p) => (
                <tr key={p.id}>
                  <td><p>{date(p.date, locale)}</p><p className="text-xs text-stone-500">{t(`modes.${p.mode}`)} · {p.numeroRecu}</p></td>
                  <td className="num">{mad(p.montant, locale)}</td>
                  <td><Statut ns="lot.statutsPaiement" valeur={p.statut} /></td>
                  <td>{p.statut === 'valide' && <ContrePasser coproId={id} paiementId={p.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
