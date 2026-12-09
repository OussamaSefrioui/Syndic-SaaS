'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { choisirEspace, connexion } from '@/lib/session';

export function LoginForm() {
  const t = useTranslations('login');
  const [etat, envoyer, enCours] = useActionState(connexion, {});

  if (etat.espaces) {
    return (
      <div className="carte p-6">
        <h1 className="mb-1 text-lg font-semibold">{t('espace')}</h1>
        <p className="mb-4 text-sm text-stone-500">{t('espaceAide')}</p>
        <ul className="space-y-2">
          {etat.espaces.map((e) => (
            <li key={e.tenantId}>
              <button className="btn-secondaire w-full justify-between" onClick={() => choisirEspace(e.tenantId)}>
                <span>{e.societe}</span>
                <span className="text-xs text-stone-500">{e.role}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <form action={envoyer} className="carte space-y-4 p-6">
      <h1 className="text-lg font-semibold">{t('titre')}</h1>
      <div>
        <label className="etiquette" htmlFor="email">{t('email')}</label>
        <input className="champ" id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div>
        <label className="etiquette" htmlFor="password">{t('motDePasse')}</label>
        <input className="champ" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {etat.erreur && <p className="text-sm text-red-600">{t('erreur')}</p>}
      <button className="btn-primaire w-full justify-center" disabled={enCours}>{t('valider')}</button>
    </form>
  );
}
