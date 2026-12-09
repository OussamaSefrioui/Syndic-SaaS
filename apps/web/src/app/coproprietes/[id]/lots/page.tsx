import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { api } from '@/lib/api';
import { montant } from '@/lib/format';
import type { CoproprieteDetail, Lot } from '@/lib/types';
import { ImportLots, NouveauLot } from './lots-forms';

export default async function Lots({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations('lots');
  const locale = await getLocale();
  const [copro, lots] = await Promise.all([api<CoproprieteDetail>(`/coproprietes/${id}`), api<Lot[]>(`/coproprietes/${id}/lots`)]);
  const groupes = new Map(copro.groupes.map((g) => [g.id, g.nom]));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('titre')}</h1>
          <p className="text-sm text-stone-500">{t('resume', { lots: copro.nombreLots, tantiemes: copro.totalTantiemes })}</p>
        </div>
        <div className="flex gap-2">
          <ImportLots coproId={id} />
          <NouveauLot coproId={id} groupes={copro.groupes} />
        </div>
      </div>
      <div className="carte overflow-x-auto">
        <table className="tableau">
          <thead>
            <tr>
              <th>{t('lot')}</th><th>{t('type')}</th><th>{t('batiment')}</th><th>{t('etage')}</th>
              <th className="num">{t('surface')}</th><th className="num">{t('tantiemes')}</th><th>{t('proprietaire')}</th><th>{t('reference')}</th>
            </tr>
          </thead>
          <tbody>
            {lots.map((l) => (
              <tr key={l.id} className="hover:bg-stone-50">
                <td className="font-semibold"><Link className="hover:text-marque" href={`/coproprietes/${id}/lots/${l.id}`}>{l.numero}</Link></td>
                <td>{t(`types.${l.type}`)}</td>
                <td>{l.unitGroupId ? groupes.get(l.unitGroupId) : '—'}</td>
                <td>{l.etage ?? '—'}</td>
                <td className="num">{l.superficie ? `${montant(l.superficie, locale)} m²` : '—'}</td>
                <td className="num">{l.tantiemes}</td>
                <td>{l.proprietaires.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ') || '—'}</td>
                <td className="font-mono text-xs text-stone-500">{l.referencePaiement}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
