import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { SocieteCreateSchema, type SocieteCreateInput, ROLES_PREDEFINIS } from '@syndic/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { hashPassword } from '../auth/auth.service';
import { Platform } from '../auth/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { auditLog, membership, tenant, userAccount } from '../db/schema';

/** Console éditeur (M1) : création et suspension des sociétés de gestion. */
@Platform()
@Controller('platform/societes')
export class PlatformController {
  constructor(private readonly db: DbService) {}

  @Get()
  list() {
    return this.db.asPlatform((tx) =>
      tx.select({ id: tenant.id, raisonSociale: tenant.raisonSociale, sousDomaine: tenant.sousDomaine, statut: tenant.statut, createdAt: tenant.createdAt }).from(tenant),
    );
  }

  @Post()
  async create(@Req() req: { platform: { userId: string } }, @Body(new ZodPipe(SocieteCreateSchema)) body: SocieteCreateInput) {
    const passwordHash = await hashPassword(body.admin.password);
    return this.db.asPlatform(async (tx) => {
      const [t] = await tx
        .insert(tenant)
        .values({
          raisonSociale: body.raisonSociale,
          sousDomaine: body.sousDomaine,
          ice: body.ice,
          rc: body.rc,
          identifiantFiscal: body.identifiantFiscal,
          adresse: body.adresse,
        })
        .returning();
      const email = body.admin.email.toLowerCase();
      let [u] = await tx.select().from(userAccount).where(eq(userAccount.email, email));
      if (!u) [u] = await tx.insert(userAccount).values({ email, nom: body.admin.nom, passwordHash }).returning();
      await tx.insert(membership).values({ tenantId: t!.id, userAccountId: u!.id, type: 'staff', role: 'admin' });
      await tx.insert(auditLog).values({ tenantId: t!.id, userAccountId: req.platform.userId, action: 'creation', entite: 'tenant', entiteId: t!.id });
      return { ...t, rolesDisponibles: ROLES_PREDEFINIS };
    });
  }

  @Patch(':id/statut')
  async statut(
    @Req() req: { platform: { userId: string } },
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(z.object({ statut: z.enum(['actif', 'suspendu', 'resilie']) }))) body: { statut: 'actif' | 'suspendu' | 'resilie' },
  ) {
    return this.db.asPlatform(async (tx) => {
      const [t] = await tx.update(tenant).set({ statut: body.statut }).where(eq(tenant.id, id)).returning();
      if (!t) throw new NotFoundException('Société introuvable');
      await tx.insert(auditLog).values({ tenantId: id, userAccountId: req.platform.userId, action: `statut:${body.statut}`, entite: 'tenant', entiteId: id });
      return t;
    });
  }
}
