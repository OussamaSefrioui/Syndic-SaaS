import { Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import { DbService } from '../db/db.service';
import { membership, tenant, userAccount } from '../db/schema';
import { signToken } from './tokens';

// Hachage factice pour garder un temps de réponse comparable quand le compte n'existe pas.
let hashFactice: Promise<string> | undefined;
const getHashFactice = () => (hashFactice ??= hash('mot-de-passe-factice', { algorithm: 2 }));

export const hashPassword = (p: string) => hash(p, { algorithm: 2 /* Argon2id */ });

@Injectable()
export class AuthService {
  constructor(private readonly db: DbService) {}

  async login(email: string, password: string, tenantId?: string) {
    const [u] = await this.db.withUser(null, (tx) => tx.select().from(userAccount).where(eq(userAccount.email, email.toLowerCase())));
    const ok = await verify(u?.passwordHash ?? (await getHashFactice()), password).catch(() => false);
    if (!u || !ok) throw new UnauthorizedException('Identifiants invalides');

    const espaces = await this.espaces(u.id);
    const choisi = tenantId ? espaces.find((e) => e.tenantId === tenantId) : espaces.length === 1 ? espaces[0] : undefined;
    if (tenantId && !choisi) throw new UnauthorizedException('Aucun accès à cette société');

    return {
      accessToken: signToken({ sub: u.id, tid: choisi?.tenantId, mid: choisi?.membershipId, pa: u.isPlatformAdmin || undefined }),
      utilisateur: { id: u.id, nom: u.nom, email: u.email, langue: u.langue, isPlatformAdmin: u.isPlatformAdmin },
      espaceCourant: choisi ?? null,
      espaces,
    };
  }

  /** Sélecteur d'espace : un même compte peut avoir des lots chez plusieurs sociétés. */
  async espaces(userId: string) {
    return this.db.withUser(userId, async (tx) => {
      const rows = await tx
        .select({ membershipId: membership.id, tenantId: membership.tenantId, type: membership.type, role: membership.role })
        .from(membership)
        .where(and(eq(membership.userAccountId, userId), eq(membership.statut, 'actif')));
      // Le nom de chaque société est lu sous son propre tenant (la politique RLS de tenant l'exige).
      const out = [];
      for (const r of rows) {
        await tx.execute(sql`SELECT set_config('app.tenant_id', ${r.tenantId}, true)`);
        const [t] = await tx.select({ raisonSociale: tenant.raisonSociale, sousDomaine: tenant.sousDomaine, statut: tenant.statut }).from(tenant);
        if (t?.statut === 'actif') out.push({ ...r, societe: t.raisonSociale, sousDomaine: t.sousDomaine });
      }
      return out;
    });
  }

  async switchEspace(userId: string, isPlatformAdmin: boolean, tenantId: string) {
    const e = (await this.espaces(userId)).find((x) => x.tenantId === tenantId);
    if (!e) throw new UnauthorizedException('Aucun accès à cette société');
    return { accessToken: signToken({ sub: userId, tid: e.tenantId, mid: e.membershipId, pa: isPlatformAdmin || undefined }), espaceCourant: e };
  }
}
