'use server';

import { revalidatePath } from 'next/cache';
import { action, api } from './api';

export async function creerCopropriete(input: Record<string, string>) {
  return action(async () => {
    const r = await api<{ id: string }>('/coproprietes', { method: 'POST', json: input });
    revalidatePath('/coproprietes');
    return r;
  });
}

export async function creerLot(coproId: string, input: Record<string, unknown>) {
  return action(async () => {
    const r = await api(`/coproprietes/${coproId}/lots`, { method: 'POST', json: input });
    revalidatePath(`/coproprietes/${coproId}/lots`);
    return r;
  });
}

export interface ResultatImport { importe: boolean; lots?: number; personnesCreees?: number; erreurs: { ligne: number; message: string }[] }

export async function importerLots(coproId: string, form: FormData) {
  return action(async () => {
    const fichier = form.get('fichier') as File | null;
    const dateOuverture = String(form.get('dateOuverture') ?? '');
    if (!fichier || fichier.size === 0) throw new Error('Fichier manquant');
    const body = new FormData();
    body.set('fichier', fichier, fichier.name);
    const r = await api<ResultatImport>(`/coproprietes/${coproId}/import?dateOuverture=${encodeURIComponent(dateOuverture)}`, { method: 'POST', body });
    revalidatePath(`/coproprietes/${coproId}/lots`);
    return r;
  });
}

export async function creerAppel(coproId: string, input: Record<string, unknown>) {
  return action(async () => {
    const r = await api<{ id: string }>(`/coproprietes/${coproId}/appels`, { method: 'POST', json: input });
    revalidatePath(`/coproprietes/${coproId}/appels`);
    return r;
  });
}

export async function emettreAppel(coproId: string, appelId: string) {
  return action(async () => {
    const r = await api<{ echeancesGenerees: number }>(`/appels/${appelId}/emettre`, { method: 'POST' });
    revalidatePath(`/coproprietes/${coproId}`, 'layout');
    return r;
  });
}

export async function annulerAppel(coproId: string, appelId: string) {
  return action(async () => {
    const r = await api(`/appels/${appelId}/annuler`, { method: 'POST' });
    revalidatePath(`/coproprietes/${coproId}`, 'layout');
    return r;
  });
}

export async function encaisser(coproId: string, input: Record<string, unknown>) {
  return action(async () => {
    const r = await api<{ numeroRecu: string }>('/encaissements', { method: 'POST', json: input });
    revalidatePath(`/coproprietes/${coproId}`, 'layout');
    return r;
  });
}

export async function contrePasser(coproId: string, paiementId: string, motif: string) {
  return action(async () => {
    const r = await api(`/encaissements/${paiementId}/contre-passer`, { method: 'POST', json: { motif } });
    revalidatePath(`/coproprietes/${coproId}`, 'layout');
    return r;
  });
}

export async function reechelonner(coproId: string, input: Record<string, unknown>) {
  return action(async () => {
    const r = await api('/reechelonnements', { method: 'POST', json: input });
    revalidatePath(`/coproprietes/${coproId}`, 'layout');
    return r;
  });
}

