import { getLocale, getTranslations } from 'next-intl/server';
import { Kpi, Shell } from '@/components/shell';
import { Statut } from '@/components/statut';
import { api } from '@/lib/api';
import { date, mad } from '@/lib/format';
import type { SituationLot } from '@/lib/types';

/** Portail copropriétaire (web) : situation, échéances et reçus de chacun de ses lots. */
export default async function Portail() {
  const t = await getTranslations('portail');
  const tl = await getTranslations('lot');
  const ts = await getTranslations('situation');
  const locale = await getLocale();
  const { lots } = await api<{ lots: SituationLot[] }>('/moi/situation');
  return (
    <Shell>
      <h1 className="mb-6 text-2xl font-semibold">{t('titre')}</h1>
      {lots.length === 0 && <p className="text-stone-500">{t('aucunLot')}</p>}
      {lots.map((s) => (
        <section key={s.lot.id} className="mb-10">
          <h2 className="mb-3 text-lg font-semibold">{s.lot.numero}</h2>
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <Kpi libelle={t('solde')} valeur={mad(s.situation.resteAPayer, locale)} />
            <Kpi libelle={ts('retard')} valeur={mad(s.situation.montantEnRetard, locale)} alerte={Number(s.situation.montantEnRetard) > 0} />
            <Kpi libelle={ts('prochaine')} valeur={s.situation.prochaineEcheance ? mad(s.situation.prochaineEcheance.montant, locale) : '—'} aide={s.situation.prochaineEcheance ? date(s.situation.prochaineEcheance.date, locale) : undefined} />
          </div>
          <p className="mb-4 text-sm text-stone-600">{t('refVirement')} : <span className="font-mono font-semibold">{s.lot.referencePaiement}</span></p>
          <div className="grid gap-4 2xl:grid-cols-[3fr_2fr]">
            <div className="carte overflow-x-auto">
              <table className="tableau">
                <thead><tr><th>{tl('date')}</th><th>{tl('libelle')}</th><th className="num">{tl('du')}</th><th>{tl('statut')}</th></tr></thead>
                <tbody>
                  {s.echeances.filter((e) => e.statut !== 'annulee').map((e) => (
                    <tr key={e.id}><td>{date(e.dateEcheance, locale)}</td><td>{e.libelle}</td><td className="num">{mad(e.resteDu, locale)}</td><td><Statut ns="lot.statuts" valeur={e.statut} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="carte overflow-x-auto">
              <table className="tableau">
                <thead><tr><th>{tl('date')}</th><th>{tl('recu')}</th><th className="num">{tl('montant')}</th></tr></thead>
                <tbody>
                  {s.encaissements.map((p) => (
                    <tr key={p.id}><td>{date(p.date, locale)}</td><td>{p.numeroRecu}</td><td className="num">{mad(p.montant, locale)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ))}
    </Shell>
  );
}
