'use client';

import { TYPES_LOT } from '@syndic/shared';
import { Plus, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { creerLot, importerLots, type ResultatImport } from '@/lib/actions';

export function NouveauLot({ coproId, groupes }: { coproId: string; groupes: { id: string; nom: string }[] }) {
  const t = useTranslations('lots');
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  if (!ouvert) return <button className="btn-primaire" onClick={() => setOuvert(true)}><Plus size={16} />{t('nouveau')}</button>;
  return (
    <form
      className="carte fixed inset-x-4 top-20 z-10 mx-auto max-w-md space-y-3 p-6 shadow-xl"
      action={(f) =>
        start(async () => {
          const r = await creerLot(coproId, {
            numero: f.get('numero'), type: f.get('type'), tantiemes: Number(f.get('tantiemes')),
            superficie: f.get('superficie') ? Number(f.get('superficie')) : undefined,
            etage: f.get('etage') || undefined, groupeId: f.get('groupeId') || undefined,
          });
          if (r.ok) setOuvert(false);
          else setErreur(r.erreurs?.map((e) => `${e.champ} : ${e.message}`).join(', ') || r.message);
        })
      }
    >
      <h2 className="text-lg font-semibold">{t('nouveau')}</h2>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="etiquette">{t('numero')}</label><input name="numero" className="champ" required /></div>
        <div><label className="etiquette">{t('type')}</label><select name="type" className="champ">{TYPES_LOT.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</select></div>
        <div><label className="etiquette">{t('tantiemes')}</label><input name="tantiemes" type="number" min={1} className="champ" required /></div>
        <div><label className="etiquette">{t('surface')}</label><input name="superficie" type="number" step="0.01" min={0} className="champ" /></div>
        <div><label className="etiquette">{t('etage')}</label><input name="etage" className="champ" /></div>
        <div>
          <label className="etiquette">{t('batiment')}</label>
          <select name="groupeId" className="champ"><option value="">—</option>{groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}</select>
        </div>
      </div>
      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondaire" onClick={() => setOuvert(false)}>✕</button>
        <button className="btn-primaire" disabled={enCours}>{t('ajouter')}</button>
      </div>
    </form>
  );
}

export function ImportLots({ coproId }: { coproId: string }) {
  const t = useTranslations('lots');
  const [ouvert, setOuvert] = useState(false);
  const [resultat, setResultat] = useState<ResultatImport>();
  const [erreur, setErreur] = useState<string>();
  const [enCours, start] = useTransition();
  if (!ouvert) return <button className="btn-secondaire" onClick={() => setOuvert(true)}><Upload size={16} />{t('importer')}</button>;
  return (
    <form
      className="carte fixed inset-x-4 top-20 z-10 mx-auto max-h-[80vh] max-w-lg space-y-3 overflow-y-auto p-6 shadow-xl"
      action={(f) =>
        start(async () => {
          setErreur(undefined);
          const r = await importerLots(coproId, f);
          if (r.ok) setResultat(r.data);
          else setErreur(r.message);
        })
      }
    >
      <h2 className="text-lg font-semibold">{t('importer')}</h2>
      <a className="text-sm text-marque underline" href={`/export/modele-lots`}>{t('modele')}</a>
      <input name="fichier" type="file" accept=".xlsx" className="champ" required />
      <div><label className="etiquette">{t('dateOuverture')}</label><input name="dateOuverture" type="date" className="champ" defaultValue={new Date().toISOString().slice(0, 10)} required /></div>
      {resultat?.importe && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{t('importOk', { lots: resultat.lots ?? 0, personnes: resultat.personnesCreees ?? 0 })}</p>}
      {resultat && !resultat.importe && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p className="mb-1 font-medium">{t('importKo')}</p>
          <ul className="list-disc ps-5">{resultat.erreurs.map((e, i) => <li key={i}>{t('ligne', { n: e.ligne })} : {e.message}</li>)}</ul>
        </div>
      )}
      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondaire" onClick={() => { setOuvert(false); setResultat(undefined); }}>✕</button>
        <button className="btn-primaire" disabled={enCours}>{t('lancerImport')}</button>
      </div>
    </form>
  );
}
