import { getTranslations } from 'next-intl/server';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  const t = await getTranslations('app');
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-marque text-lg font-bold text-white">S</div>
          <span className="text-xl font-semibold">{t('nom')}</span>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
