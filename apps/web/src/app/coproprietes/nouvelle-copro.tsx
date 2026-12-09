'use client';

import { TYPES_COPROPRIETE } from '@syndic/shared';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { creerCopropriete } from '@/lib/actions';

export function NouvelleCopro() {
  const t = useTranslations('copros');
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();

  if (!ouvert) return <button className="btn-primaire" onClick={() => setOuvert(true)}><Plus size={16} />{t('nouvelle')}</button>;
  return (
    <form
      className="carte fixed inset-x-4 top-20 z-10 mx-auto max-w-md space-y-3 p-6 shadow-xl"
      action={(f) =>
        start(async () => {
          const input = Object.fromEntries([...f.entries()].filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]));
          const r = await creerCopropriete(input);
          if (r.ok) router.push(`/coproprietes/${r.data.id}/lots`);
          else setErreur(r.erreurs?.map((e) => `${e.champ} : ${e.message}`).join(', ') || r.message);
        })
      }
    >
      <h2 className="text-lg font-semibold">{t('nouvelle')}</h2>
      <div><label className="etiquette">{t('nom')}</label><input name="nom" className="champ" required minLength={2} /></div>
      <div>
        <label className="etiquette">{t('type')}</label>
        <select name="type" className="champ">{TYPES_COPROPRIETE.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="etiquette">{t('ville')}</label><input name="ville" className="champ" /></div>
        <div><label className="etiquette">{t('titreFoncier')}</label><input name="titreFoncier" className="champ" /></div>
      </div>
      <div><label className="etiquette">{t('adresse')}</label><input name="adresse" className="champ" /></div>
      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondaire" onClick={() => setOuvert(false)}>✕</button>
        <button className="btn-primaire" disabled={enCours}>{t('creer')}</button>
      </div>
    </form>
  );
}
