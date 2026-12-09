import { Module } from '@nestjs/common';
import { AppelsService } from './appels.service';
import { EncaissementsService } from './encaissements.service';
import { FinancesController } from './finances.controller';
import { SituationService } from './situation.service';

@Module({ controllers: [FinancesController], providers: [AppelsService, EncaissementsService, SituationService] })
export class FinancesModule {}
