'use client';

import { fromCents, genererEcheancesRegulieres, repartir, toCents, type Periodicite } from '@syndic/finance';
import { PERIODICITES, TYPES_APPEL } from '@syndic/shared';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, useTransition } from 'react';
import { creerAppel } from '@/lib/actions';
import { date, mad } from '@/lib/format';

interface LotApercu { id: string; numero: string; tantiemes: number; proprietaire: string }

/** Formulaire d'appel avec aperçu calculé par @syndic/finance, identique au calcul de l'API. */
export function FormAppel({ coproId, lots }: { coproId: string; lots: LotApercu[] }) {
  const t = useTranslations('appels');
  const locale = useLocale();
  const router = useRouter();
  const annee = new Date().getFullYear() + 1;
  const [f, setF] = useState({
    libelle: `Charges courantes ${annee}`, type: 'budget', mode: 'repartition', montant: '', cle: 'tantiemes',
    periodeDebut: `${annee}-01-01`, periodeFin: `${annee}-12-31`, periodicite: 'trimestrielle' as Periodicite, nombreEcheances: 4, premiereEcheance: `${annee}-01-05`,
  });
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: k === 'nombreEcheances' ? Number(e.target.value) : e.target.value }));

  const apercu = useMemo(() => {
    try {
      const c = toCents(f.montant || '0');
      if (c <= 0 || lots.length === 0) return null;
      const lignes = f.mode === 'repartition'
        ? repartir(c, lots.map((l) => ({ lotId: l.id, tantiemes: f.cle === 'tantiemes' ? l.tantiemes : 1 })))
        : lots.map((l) => ({ lotId: l.id, montant: c }));
      const echeances = genererEcheancesRegulieres({ montant: 100, premiereEcheance: f.premiereEcheance, periodicite: f.periodicite, nombreEcheances: f.nombreEcheances });
      return { lignes, total: lignes.reduce((a, l) => a + l.montant, 0), dates: echeances.map((e) => e.dateEcheance) };
    } catch {
      return null;
    }
  }, [f, lots]);

  const parId = new Map(lots.map((l) => [l.id, l]));
  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <form
        className="carte h-fit space-y-3 p-5"
        action={() =>
          start(async () => {
            setErreur(undefined);
            const r = await creerAppel(coproId, {
              libelle: f.libelle, type: f.type, mode: f.mode, cle: f.cle,
              ...(f.mode === 'repartition' ? { montantGlobal: f.montant } : { montantParLot: f.montant }),
              periodeDebut: f.periodeDebut, periodeFin: f.periodeFin,
              plan: { periodicite: f.periodicite, nombreEcheances: f.periodicite === 'ponctuelle' ? 1 : f.nombreEcheances, premiereEcheance: f.premiereEcheance },
            });
            if (r.ok) router.push(`/coproprietes/${coproId}/appels/${r.data.id}`);
            else setErreur(r.erreurs?.map((e) => `${e.champ} : ${e.message}`).join(', ') || r.message);
          })
        }
      >
        <div><label className="etiquette">{t('libelle')}</label><input className="champ" value={f.libelle} onChange={maj('libelle')} required /></div>
        <div><label className="etiquette">{t('typeAppel')}</label><select className="champ" value={f.type} onChange={maj('type')}>{TYPES_APPEL.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</select></div>
        <div>
          <label className="etiquette">{t('mode')}</label>
          <select className="champ" value={f.mode} onChange={maj('mode')}><option value="repartition">{t('repartition')}</option><option value="montant_par_lot">{t('parLot')}</option></select>
        </div>
        <div><label className="etiquette">{f.mode === 'repartition' ? t('montantGlobal') : t('montantParLot')}</label><input className="champ" inputMode="decimal" value={f.montant} onChange={maj('montant')} placeholder="0,00" required /></div>
        {f.mode === 'repartition' && (
          <div><label className="etiquette">{t('cle')}</label><select className="champ" value={f.cle} onChange={maj('cle')}><option value="tantiemes">{t('cleTantiemes')}</option><option value="parts_egales">{t('clePartsEgales')}</option></select></div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div><label className="etiquette">{t('du')}</label><input type="date" className="champ" value={f.periodeDebut} onChange={maj('periodeDebut')} /></div>
          <div><label className="etiquette">{t('au')}</label><input type="date" className="champ" value={f.periodeFin} onChange={maj('periodeFin')} /></div>
          <div><label className="etiquette">{t('periodicite')}</label><select className="champ" value={f.periodicite} onChange={maj('periodicite')}>{PERIODICITES.map((x) => <option key={x} value={x}>{t(`periodicites.${x}`)}</option>)}</select></div>
          <div><label className="etiquette">{t('nombre')}</label><input type="number" min={1} max={120} className="champ" value={f.periodicite === 'ponctuelle' ? 1 : f.nombreEcheances} onChange={maj('nombreEcheances')} disabled={f.periodicite === 'ponctuelle'} /></div>
        </div>
        <div><label className="etiquette">{t('premiere')}</label><input type="date" className="champ" value={f.premiereEcheance} onChange={maj('premiereEcheance')} /></div>
        {erreur && <p className="text-sm text-red-600">{erreur}</p>}
        <button className="btn-primaire w-full justify-center" disabled={enCours || !apercu}>{t('creer')}</button>
      </form>

      <div className="carte overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <h2 className="font-semibold">{t('apercu')}</h2>
          {apercu && <span className="text-sm font-semibold tabular-nums">{mad(fromCents(apercu.total), locale)}</span>}
        </div>
        {apercu && (
          <p className="border-b border-stone-100 px-5 py-2 text-xs text-stone-500">{apercu.dates.map((d) => date(d, locale)).join(' · ')}</p>
        )}
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="tableau">
            <tbody>
              {(apercu?.lignes ?? []).map((l) => {
                const lot = parId.get(l.lotId)!;
                return (
                  <tr key={l.lotId}>
                    <td className="font-medium">{lot.numero}</td>
                    <td className="text-stone-600">{lot.proprietaire}</td>
                    <td className="num text-stone-500">{lot.tantiemes}</td>
                    <td className="num font-medium">{mad(fromCents(l.montant), locale)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
