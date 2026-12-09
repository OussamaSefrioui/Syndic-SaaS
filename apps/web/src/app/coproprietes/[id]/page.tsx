import { redirect } from 'next/navigation';

export default async function Copro({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/coproprietes/${(await params).id}/lots`);
}
