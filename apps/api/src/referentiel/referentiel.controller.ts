import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CoproprieteCreateSchema, GroupeCreateSchema, LotCreateSchema, MutationSchema, PersonneCreateSchema, ProprieteCreateSchema,
  type CoproprieteCreateInput, type LotCreateInput, type PersonneCreateInput,
} from '@syndic/shared';
import { Response } from 'express';
import { z } from 'zod';
import { AuthContext } from '../auth/auth.types';
import { Auth, StaffRoles } from '../auth/decorators';
import { RegleMetier } from '../common/errors.filter';
import { ZodPipe } from '../common/zod.pipe';
import { ImportService } from './import.service';
import { ouvrirAcces, ReferentielService } from './referentiel.service';
import { hashPassword } from '../auth/auth.service';
import { DbService } from '../db/db.service';

const GESTION = ['gestionnaire', 'comptable'];
const AccesSchema = z.object({ email: z.string().email(), password: z.string().min(10), type: z.enum(['coproprietaire', 'resident']).default('coproprietaire') });

@Controller()
export class ReferentielController {
  constructor(private readonly svc: ReferentielService, private readonly imports: ImportService, private readonly db: DbService) {}

  @Get('coproprietes')
  list(@Auth() auth: AuthContext) {
    return this.svc.listCoproprietes(auth);
  }

  @StaffRoles('admin')
  @Post('coproprietes')
  create(@Auth() auth: AuthContext, @Body(new ZodPipe(CoproprieteCreateSchema)) body: CoproprieteCreateInput) {
    return this.svc.createCopropriete(auth, body);
  }

  @Get('coproprietes/:id')
  get(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getCopropriete(auth, id);
  }

  @StaffRoles(...GESTION)
  @Post('coproprietes/:id/groupes')
  groupe(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(GroupeCreateSchema)) body: z.infer<typeof GroupeCreateSchema>) {
    return this.svc.createGroupe(auth, id, body);
  }

  @StaffRoles(...GESTION, 'recouvrement')
  @Get('coproprietes/:id/lots')
  lots(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.listLots(auth, id);
  }

  @StaffRoles(...GESTION)
  @Post('coproprietes/:id/lots')
  createLot(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(LotCreateSchema)) body: LotCreateInput) {
    return this.svc.createLot(auth, id, body);
  }

  @StaffRoles(...GESTION)
  @Get('import/modele-lots.xlsx')
  async modele(@Res() res: Response) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="modele-import-lots.xlsx"');
    res.send(await this.imports.modele());
  }

  @StaffRoles(...GESTION)
  @Post('coproprietes/:id/import')
  @UseInterceptors(FileInterceptor('fichier', { limits: { fileSize: 10 * 1024 * 1024 } }))
  importer(
    @Auth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() fichier: Express.Multer.File | undefined,
    @Query('dateOuverture') dateOuverture?: string,
  ) {
    if (!fichier) throw new RegleMetier('Fichier « fichier » manquant');
    const date = dateOuverture ?? new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RegleMetier('dateOuverture au format AAAA-MM-JJ');
    return this.imports.importer(auth, id, fichier.buffer, date);
  }

  @StaffRoles(...GESTION, 'recouvrement')
  @Get('personnes')
  personnes(@Auth() auth: AuthContext) {
    return this.svc.listPersonnes(auth);
  }

  @StaffRoles(...GESTION)
  @Post('personnes')
  createPersonne(@Auth() auth: AuthContext, @Body(new ZodPipe(PersonneCreateSchema)) body: PersonneCreateInput) {
    return this.svc.createPersonne(auth, body);
  }

  @Get('personnes/:id')
  personne(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getPersonne(auth, id);
  }

  /** Ouvre le portail à un copropriétaire (l'envoi d'invitation par email viendra avec le module notifications). */
  @StaffRoles(...GESTION)
  @Post('personnes/:id/acces')
  async acces(
    @Auth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(AccesSchema)) body: z.infer<typeof AccesSchema>,
  ) {
    return ouvrirAcces(this.db, auth, id, { email: body.email, passwordHash: await hashPassword(body.password), type: body.type });
  }

  @StaffRoles(...GESTION)
  @Post('proprietes')
  propriete(@Auth() auth: AuthContext, @Body(new ZodPipe(ProprieteCreateSchema)) body: z.infer<typeof ProprieteCreateSchema>) {
    return this.svc.ajouterProprietaire(auth, body);
  }

  @StaffRoles(...GESTION)
  @Post('mutations')
  mutation(@Auth() auth: AuthContext, @Body(new ZodPipe(MutationSchema)) body: z.infer<typeof MutationSchema>) {
    return this.svc.mutation(auth, body);
  }
}
