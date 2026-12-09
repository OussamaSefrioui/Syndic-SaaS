'use client';

import { fromCents, proposerEchelonnement, toCents } from '@syndic/finance';
import { MODES_PAIEMENT } from '@syndic/shared';
import { CalendarRange, Plus, Undo2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, useTransition } from 'react';
import { contrePasser, encaisser, reechelonner } from '@/lib/actions';
import { aujourdhui, date, mad } from '@/lib/format';

function Modale({ titre, children, fermer }: { titre: string; children: React.ReactNode; fermer: () => void }) {
  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center bg-black/20 p-4 pt-20" onClick={fermer}>
      <div className="carte w-full max-w-md space-y-3 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{titre}</h2>
        {children}
      </div>
    </div>
  );
}

export function Encaisser({ coproId, lotId }: { coproId: string; lotId: string }) {
  const t = useTranslations('lot');
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  return (
    <>
      <button className="btn-primaire" onClick={() => setOuvert(true)}><Plus size={16} />{t('nouvelEncaissement')}</button>
      {ouvert && (
        <Modale titre={t('nouvelEncaissement')} fermer={() => setOuvert(false)}>
          <form
            className="space-y-3"
            action={(f) => start(async () => {
              const r = await encaisser(coproId, { lotId, mode: f.get('mode'), montant: f.get('montant'), dateEncaissement: f.get('date'), reference: f.get('reference') || undefined });
              if (r.ok) setOuvert(false);
              else setErreur(r.erreurs?.map((e) => e.message).join(', ') || r.message);
            })}
          >
            <div className="grid grid-cols-2 gap-3">
              <div><label className="etiquette">{t('mode')}</label><select name="mode" className="champ">{MODES_PAIEMENT.map((m) => <option key={m} value={m}>{t(`modes.${m}`)}</option>)}</select></div>
              <div><label className="etiquette">{t('montant')}</label><input name="montant" inputMode="decimal" className="champ" required /></div>
              <div><label className="etiquette">{t('date')}</label><input name="date" type="date" defaultValue={aujourdhui()} className="champ" required /></div>
              <div><label className="etiquette">{t('reference')}</label><input name="reference" className="champ" /></div>
            </div>
            {erreur && <p className="text-sm text-red-600">{erreur}</p>}
            <button className="btn-primaire w-full justify-center" disabled={enCours}>{t('enregistrer')}</button>
          </form>
        </Modale>
      )}
    </>
  );
}

export function ContrePasser({ coproId, paiementId }: { coproId: string; paiementId: string }) {
  const t = useTranslations('lot');
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  return (
    <>
      <button className="text-stone-400 hover:text-red-600" title={t('contrePasser')} onClick={() => setOuvert(true)}><Undo2 size={16} /></button>
      {ouvert && (
        <Modale titre={t('contrePasser')} fermer={() => setOuvert(false)}>
          <form className="space-y-3" action={(f) => start(async () => {
            const r = await contrePasser(coproId, paiementId, String(f.get('motif')));
            if (r.ok) setOuvert(false); else setErreur(r.message);
          })}>
            <div><label className="etiquette">{t('motif')}</label><input name="motif" className="champ" required minLength={3} /></div>
            {erreur && <p className="text-sm text-red-600">{erreur}</p>}
            <button className="btn-primaire w-full justify-center bg-red-600" disabled={enCours}>{t('contrePasser')}</button>
          </form>
        </Modale>
      )}
    </>
  );
}

/** Assistant d'échelonnement : aperçu calculé par @syndic/finance avant validation. */
export function Echelonner({ coproId, lotId, echues }: { coproId: string; lotId: string; echues: { id: string; resteDu: string }[] }) {
  const t = useTranslations('lot');
  const locale = useLocale();
  const [ouvert, setOuvert] = useState(false);
  const [nombre, setNombre] = useState(6);
  const [debut, setDebut] = useState(aujourdhui());
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  const total = echues.reduce((a, e) => a + toCents(e.resteDu), 0);
  const plan = useMemo(() => {
    try { return total > 0 ? proposerEchelonnement(total, debut, nombre) : []; } catch { return []; }
  }, [total, debut, nombre]);
  return (
    <>
      <button className="btn-secondaire" onClick={() => setOuvert(true)}><CalendarRange size={16} />{t('echelonner')}</button>
      {ouvert && (
        <Modale titre={t('echelonner')} fermer={() => setOuvert(false)}>
          {total === 0 ? <p className="text-sm text-stone-500">{t('aucuneEcheue')}</p> : (
            <form className="space-y-3" action={() => start(async () => {
              const r = await reechelonner(coproId, { lotId, echeanceIds: echues.map((e) => e.id), versements: plan.map((p) => ({ dateEcheance: p.dateEcheance, montant: fromCents(p.montant) })) });
              if (r.ok) setOuvert(false); else setErreur(r.message);
            })}>
              <p className="text-sm">{t('montantEchelonne')} : <strong>{mad(fromCents(total), locale)}</strong></p>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="etiquette">{t('versements')}</label><input type="number" min={1} max={60} value={nombre} onChange={(e) => setNombre(Number(e.target.value))} className="champ" /></div>
                <div><label className="etiquette">{t('debut')}</label><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="champ" /></div>
              </div>
              <ul className="max-h-48 overflow-y-auto rounded-lg bg-stone-50 p-3 text-sm">
                {plan.map((p) => <li key={p.rang} className="flex justify-between"><span>{date(p.dateEcheance, locale)}</span><span className="tabular-nums">{mad(fromCents(p.montant), locale)}</span></li>)}
              </ul>
              {erreur && <p className="text-sm text-red-600">{erreur}</p>}
              <button className="btn-primaire w-full justify-center" disabled={enCours || plan.length === 0}>{t('valider')}</button>
            </form>
          )}
        </Modale>
      )}
    </>
  );
}
