import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import { Request } from 'express';
import { config } from '../config';
import { DbService } from '../db/db.service';
import { membership, tenant } from '../db/schema';
import { AuthContext } from './auth.types';
import { PLATFORM, PUBLIC, ROLES } from './decorators';
import { verifyToken } from './tokens';

/**
 * 1. Vérifie le jeton.
 * 2. Si l'hôte est <sous-domaine>.<BASE_DOMAIN>, le tenant de l'hôte doit être celui du jeton.
 * 3. Recharge l'adhésion (statut actif) sous RLS du tenant : une adhésion révoquée coupe l'accès.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: DbService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { auth?: AuthContext; platform?: { userId: string } }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Jeton manquant');
    let claims;
    try {
      claims = verifyToken(header.slice(7));
    } catch {
      throw new UnauthorizedException('Jeton invalide ou expiré');
    }

    if (this.reflector.getAllAndOverride<boolean>(PLATFORM, targets)) {
      if (!claims.pa) throw new ForbiddenException('Réservé à l’éditeur de la plateforme');
      req.platform = { userId: claims.sub };
      return true;
    }

    if (!claims.tid || !claims.mid) throw new ForbiddenException('Aucun espace sélectionné');
    const sousDomaine = this.sousDomaine(req);

    const auth = await this.db.withTenant({ tenantId: claims.tid, userId: claims.sub }, async (tx) => {
      const [t] = await tx.select({ sousDomaine: tenant.sousDomaine, statut: tenant.statut }).from(tenant);
      if (!t || t.statut !== 'actif') throw new ForbiddenException('Société suspendue ou inconnue');
      if (sousDomaine && sousDomaine !== t.sousDomaine.toLowerCase()) {
        throw new ForbiddenException('Le jeton n’appartient pas à cette société');
      }
      const [m] = await tx
        .select()
        .from(membership)
        .where(and(eq(membership.id, claims.mid!), eq(membership.userAccountId, claims.sub), eq(membership.tenantId, claims.tid!)));
      if (!m || m.statut !== 'actif') throw new ForbiddenException('Adhésion inactive');
      return {
        userId: claims.sub,
        tenantId: claims.tid!,
        membershipId: m.id,
        type: m.type as AuthContext['type'],
        role: m.role,
        personneId: m.personneId,
        isPlatformAdmin: !!claims.pa,
      } satisfies AuthContext;
    });

    const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES, targets);
    if (roles) {
      if (auth.type !== 'staff') throw new ForbiddenException('Réservé aux collaborateurs de la société');
      if (auth.role !== 'admin' && !roles.includes(auth.role)) throw new ForbiddenException('Rôle insuffisant');
    }
    req.auth = auth;
    return true;
  }

  private sousDomaine(req: Request): string | null {
    const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(':')[0]!.toLowerCase();
    const suffix = `.${config.baseDomain.toLowerCase()}`;
    if (!host.endsWith(suffix)) return null;
    const sub = host.slice(0, -suffix.length);
    return sub && !sub.includes('.') ? sub : null;
  }
}
