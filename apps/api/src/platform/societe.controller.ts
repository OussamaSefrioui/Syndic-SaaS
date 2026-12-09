import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { BrandingSchema } from '@syndic/shared';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { hashPassword } from '../auth/auth.service';
import { AuthContext } from '../auth/auth.types';
import { Auth, StaffRoles } from '../auth/decorators';
import { audit } from '../common/access';
import { RegleMetier } from '../common/errors.filter';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { copropriete, membership, staffAssignment, tenant, userAccount } from '../db/schema';

const CollaborateurSchema = z.object({
  email: z.string().email(),
  nom: z.string().min(1),
  password: z.string().min(12),
  role: z.enum(['admin', 'gestionnaire', 'comptable', 'recouvrement']),
  coproprieteIds: z.array(z.string().uuid()).default([]),
});

/** Espace société (M2) : profil, marque, collaborateurs et affectations. */
@Controller('societe')
export class SocieteController {
  constructor(private readonly db: DbService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.db.withTenant(auth, async (tx) => {
      const [t] = await tx.select().from(tenant);
      return t;
    });
  }

  @StaffRoles('admin')
  @Patch('branding')
  branding(@Auth() auth: AuthContext, @Body(new ZodPipe(BrandingSchema)) body: z.infer<typeof BrandingSchema>) {
    return this.db.withTenant(auth, async (tx) => {
      const [avant] = await tx.select({ branding: tenant.branding }).from(tenant);
      const branding = { ...(avant?.branding as object), ...body };
      await tx.update(tenant).set({ branding }).where(eq(tenant.id, auth.tenantId));
      await audit(tx, auth, 'modification', 'tenant_branding', auth.tenantId, branding, avant?.branding);
      return branding;
    });
  }

  @StaffRoles('admin')
  @Get('collaborateurs')
  collaborateurs(@Auth() auth: AuthContext) {
    return this.db.withTenant(auth, (tx) =>
      tx
        .select({ membershipId: membership.id, role: membership.role, statut: membership.statut, userAccountId: membership.userAccountId })
        .from(membership)
        .where(and(eq(membership.tenantId, auth.tenantId), eq(membership.type, 'staff'))),
    );
  }

  @StaffRoles('admin')
  @Post('collaborateurs')
  async ajouterCollaborateur(@Auth() auth: AuthContext, @Body(new ZodPipe(CollaborateurSchema)) body: z.infer<typeof CollaborateurSchema>) {
    const passwordHash = await hashPassword(body.password);
    return this.db.withTenant(auth, async (tx) => {
      const email = body.email.toLowerCase();
      let [u] = await tx.select().from(userAccount).where(eq(userAccount.email, email));
      if (!u) [u] = await tx.insert(userAccount).values({ email, nom: body.nom, passwordHash }).returning();
      const [m] = await tx.insert(membership).values({ tenantId: auth.tenantId, userAccountId: u!.id, type: 'staff', role: body.role }).returning();
      for (const cid of body.coproprieteIds) {
        const [c] = await tx.select({ id: copropriete.id }).from(copropriete).where(eq(copropriete.id, cid));
        if (!c) throw new RegleMetier(`Copropriété inconnue : ${cid}`);
        await tx.insert(staffAssignment).values({ tenantId: auth.tenantId, membershipId: m!.id, coproprieteId: cid });
      }
      await audit(tx, auth, 'creation', 'membership', m!.id, { role: body.role, coproprieteIds: body.coproprieteIds });
      return { membershipId: m!.id, userAccountId: u!.id, role: body.role, coproprieteIds: body.coproprieteIds };
    });
  }
}
