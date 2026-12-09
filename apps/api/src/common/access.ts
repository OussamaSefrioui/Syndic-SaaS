import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, or, gte, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { AuthContext } from '../auth/auth.types';
import { Tx } from '../db/db.service';
import { auditLog, copropriete, lot, ownership, staffAssignment } from '../db/schema';

/** Rôles qui voient toutes les copropriétés de la société. */
const ROLES_GLOBAUX = new Set(['admin']);

/**
 * Filtrage par copropriété (architecture §3.1 point 4) : RLS isole les sociétés,
 * l'API restreint ensuite un gestionnaire à ses copropriétés affectées
 * et un copropriétaire à celles où il possède un lot.
 * Renvoie null quand toutes les copropriétés du tenant sont visibles.
 */
export async function coproprietesVisibles(tx: Tx, auth: AuthContext): Promise<string[] | null> {
  if (auth.type === 'staff') {
    if (ROLES_GLOBAUX.has(auth.role)) return null;
    const rows = await tx
      .select({ id: staffAssignment.coproprieteId })
      .from(staffAssignment)
      .where(eq(staffAssignment.membershipId, auth.membershipId));
    return rows.map((r) => r.id);
  }
  if (!auth.personneId) return [];
  const rows = await tx
    .selectDistinct({ id: lot.coproprieteId })
    .from(ownership)
    .innerJoin(lot, eq(lot.id, ownership.lotId))
    .where(and(eq(ownership.personId, auth.personneId), proprieteActive()));
  return rows.map((r) => r.id);
}

export function proprieteActive() {
  return or(isNull(ownership.dateFin), gte(ownership.dateFin, sql`current_date`))!;
}

export async function assertCopropriete(tx: Tx, auth: AuthContext, coproprieteId: string): Promise<void> {
  const [c] = await tx.select({ id: copropriete.id }).from(copropriete).where(eq(copropriete.id, coproprieteId));
  if (!c) throw new NotFoundException('Copropriété introuvable');
  const visibles = await coproprietesVisibles(tx, auth);
  if (visibles && !visibles.includes(coproprieteId)) throw new ForbiddenException('Copropriété non affectée');
}

/** Staff uniquement : vérifie le lot et renvoie sa copropriété. */
export async function assertLotStaff(tx: Tx, auth: AuthContext, lotId: string) {
  if (auth.type !== 'staff') throw new ForbiddenException('Réservé aux collaborateurs');
  const [l] = await tx.select().from(lot).where(eq(lot.id, lotId));
  if (!l) throw new NotFoundException('Lot introuvable');
  await assertCopropriete(tx, auth, l.coproprieteId);
  return l;
}

/** Lot visible : staff affecté, ou copropriétaire propriétaire du lot. */
export async function assertLotVisible(tx: Tx, auth: AuthContext, lotId: string) {
  if (auth.type === 'staff') return assertLotStaff(tx, auth, lotId);
  const [l] = await tx.select().from(lot).where(eq(lot.id, lotId));
  if (!l || !auth.personneId) throw new NotFoundException('Lot introuvable');
  const [o] = await tx
    .select({ id: ownership.id })
    .from(ownership)
    .where(and(eq(ownership.lotId, lotId), eq(ownership.personId, auth.personneId), proprieteActive()));
  if (!o) throw new NotFoundException('Lot introuvable');
  return l;
}

/** Condition SQL « colonne dans les copropriétés visibles » (undefined = pas de restriction). */
export function filtreCopro(col: AnyPgColumn, visibles: string[] | null) {
  if (!visibles) return undefined;
  return visibles.length ? inArray(col, visibles) : sql`false`;
}

export async function audit(
  tx: Tx,
  auth: Pick<AuthContext, 'tenantId' | 'userId'>,
  action: string,
  entite: string,
  entiteId: string | null,
  apres?: unknown,
  avant?: unknown,
) {
  await tx.insert(auditLog).values({
    tenantId: auth.tenantId,
    userAccountId: auth.userId,
    action,
    entite,
    entiteId,
    apres: (apres ?? null) as never,
    avant: (avant ?? null) as never,
  });
}
