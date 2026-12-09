import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { AppelCreateSchema, ContrePassationSchema, EncaissementCreateSchema, ReechelonnementSchema, type AppelCreateInput, type EncaissementCreateInput, type ReechelonnementInput } from '@syndic/shared';
import { Response } from 'express';
import { AuthContext } from '../auth/auth.types';
import { Auth, StaffRoles } from '../auth/decorators';
import { RegleMetier } from '../common/errors.filter';
import { ZodPipe } from '../common/zod.pipe';
import { AppelsService } from './appels.service';
import { EncaissementsService } from './encaissements.service';
import { SituationService } from './situation.service';

const date = (d?: string) => {
  if (d === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new RegleMetier('Date au format AAAA-MM-JJ');
  return d;
};

@Controller()
export class FinancesController {
  constructor(private readonly appels: AppelsService, private readonly encaissements: EncaissementsService, private readonly situation: SituationService) {}

  /* ---------- Appels de fonds ---------- */

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Get('coproprietes/:id/appels')
  listAppels(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.appels.list(auth, id);
  }

  @StaffRoles('gestionnaire', 'comptable')
  @Post('coproprietes/:id/appels')
  createAppel(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(AppelCreateSchema)) body: AppelCreateInput) {
    return this.appels.create(auth, id, body);
  }

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Get('appels/:id')
  getAppel(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.appels.get(auth, id);
  }

  @StaffRoles('gestionnaire', 'comptable')
  @Post('appels/:id/emettre')
  emettre(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.appels.emettre(auth, id);
  }

  @StaffRoles('gestionnaire', 'comptable')
  @Post('appels/:id/annuler')
  annuler(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.appels.annuler(auth, id);
  }

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Post('reechelonnements')
  reechelonner(@Auth() auth: AuthContext, @Body(new ZodPipe(ReechelonnementSchema)) body: ReechelonnementInput) {
    return this.appels.reechelonner(auth, body);
  }

  /* ---------- Encaissements ---------- */

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Post('encaissements')
  encaisser(@Auth() auth: AuthContext, @Body(new ZodPipe(EncaissementCreateSchema)) body: EncaissementCreateInput) {
    return this.encaissements.create(auth, body);
  }

  @StaffRoles('gestionnaire', 'comptable')
  @Post('encaissements/:id/contre-passer')
  contrePasser(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(ContrePassationSchema)) body: { motif: string }) {
    return this.encaissements.contrePasser(auth, id, body.motif);
  }

  @Get('lots/:id/encaissements')
  listEncaissements(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.encaissements.list(auth, id);
  }

  /* ---------- Situation des paiements ---------- */

  @Get('lots/:id/situation')
  situationLot(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('date') d?: string) {
    return this.situation.lot(auth, id, date(d));
  }

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Get('coproprietes/:id/situation')
  async situationCopro(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('date') d?: string) {
    const { _brut, ...s } = await this.situation.copropriete(auth, id, date(d));
    return s;
  }

  @StaffRoles('gestionnaire', 'comptable', 'recouvrement')
  @Get('coproprietes/:id/impayes.xlsx')
  async impayes(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response, @Query('date') d?: string) {
    const buf = await this.situation.impayesXlsx(auth, id, date(d));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="etat-impayes.xlsx"');
    res.send(buf);
  }

  @Get('moi/situation')
  moi(@Auth() auth: AuthContext, @Query('date') d?: string) {
    return this.situation.moi(auth, date(d));
  }
}
