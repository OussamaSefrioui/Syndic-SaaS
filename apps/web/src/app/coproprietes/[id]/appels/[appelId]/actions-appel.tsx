'use client';

import { Send, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { annulerAppel, emettreAppel } from '@/lib/actions';

export function ActionsAppel({ coproId, appelId, statut }: { coproId: string; appelId: string; statut: string }) {
  const t = useTranslations('appels');
  const [message, setMessage] = useState<string>();
  const [enCours, start] = useTransition();
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {statut !== 'annule' && (
          <button className="btn-secondaire" disabled={enCours} onClick={() => start(async () => { const r = await annulerAppel(coproId, appelId); setMessage(r.ok ? undefined : r.message); })}>
            <XCircle size={16} />{t('annuler')}
          </button>
        )}
        {statut === 'brouillon' && (
          <button className="btn-primaire" disabled={enCours} onClick={() => start(async () => { const r = await emettreAppel(coproId, appelId); setMessage(r.ok ? t('echeancesGenerees', { n: r.data.echeancesGenerees }) : r.message); })}>
            <Send size={16} />{t('emettre')}
          </button>
        )}
      </div>
      {message && <p className="text-sm text-stone-600">{message}</p>}
    </div>
  );
}
