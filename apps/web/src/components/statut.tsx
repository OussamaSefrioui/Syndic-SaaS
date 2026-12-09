import { getTranslations } from 'next-intl/server';

const COULEURS: Record<string, string> = {
  payee: 'bg-green-50 text-green-700', a_venir: 'bg-stone-100 text-stone-600', echue: 'bg-red-50 text-red-700',
  reechelonnee: 'bg-blue-50 text-blue-700', annulee: 'bg-stone-100 text-stone-400 line-through',
  brouillon: 'bg-amber-50 text-amber-700', emis: 'bg-green-50 text-green-700', annule: 'bg-stone-100 text-stone-500',
  valide: 'bg-green-50 text-green-700', contre_passe: 'bg-stone-100 text-stone-500 line-through', contre_passation: 'bg-red-50 text-red-700',
};

export async function Statut({ ns, valeur }: { ns: 'lot.statuts' | 'appels.statuts' | 'lot.statutsPaiement'; valeur: string }) {
  const t = await getTranslations(ns);
  return <span className={`pastille ${COULEURS[valeur] ?? 'bg-stone-100'}`}>{t(valeur)}</span>;
}

export async function Retard({ jours }: { jours: number }) {
  const t = await getTranslations('situation');
  if (jours === 0) return <span className="pastille bg-green-50 text-green-700">{t('aJour')}</span>;
  return <span className={`pastille ${jours > 60 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{t('retardJ', { j: jours })}</span>;
}
