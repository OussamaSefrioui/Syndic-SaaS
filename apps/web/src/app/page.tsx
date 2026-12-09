import { redirect } from 'next/navigation';
import { espaceCourant } from '@/lib/session';

export default async function Accueil() {
  const e = await espaceCourant();
  if (!e) redirect('/login');
  redirect(e.type === 'staff' ? '/coproprietes' : '/portail');
}
