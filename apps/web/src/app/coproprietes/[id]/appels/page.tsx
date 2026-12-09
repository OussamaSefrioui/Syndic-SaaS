import { Plus } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { Statut } from '@/components/statut';
import { api } from '@/lib/api';
import { date, mad } from '@/lib/format';
import type { Appel } from '@/lib/types';

export default async function Appels({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations('appels');
  const locale = await getLocale();
  const appels = await api<Appel[]>(`/coproprietes/${id}/appels`);
  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t('titre')}</h1>
        <Link className="btn-primaire" href={`/coproprietes/${id}/appels/nouveau`}><Plus size={16} />{t('nouveau')}</Link>
      </div>
      {appels.length === 0 ? <p className="text-stone-500">{t('aucun')}</p> : (
        <div className="carte overflow-x-auto">
          <table className="tableau">
            <thead><tr><th>{t('libelle')}</th><th>{t('typeAppel')}</th><th>{t('periode')}</th><th>{t('periodicite')}</th><th className="num">{t('montant')}</th><th>{t('statut')}</th></tr></thead>
            <tbody>
              {appels.map((a) => (
                <tr key={a.id} className="hover:bg-stone-50">
                  <td className="font-medium"><Link className="hover:text-marque" href={`/coproprietes/${id}/appels/${a.id}`}>{a.libelle}</Link></td>
                  <td>{t(`types.${a.type}`)}</td>
                  <td>{date(a.periodeDebut, locale)} – {date(a.periodeFin, locale)}</td>
                  <td>{t(`periodicites.${a.plan.periodicite}`)} × {a.plan.nombreEcheances}</td>
                  <td className="num">{mad(a.montantTotal, locale)}</td>
                  <td><Statut ns="appels.statuts" valeur={a.statut} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
