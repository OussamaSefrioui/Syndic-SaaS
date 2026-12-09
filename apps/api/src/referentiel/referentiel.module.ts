import { Module } from '@nestjs/common';
import { ImportService } from './import.service';
import { ReferentielController } from './referentiel.controller';
import { ReferentielService } from './referentiel.service';

@Module({ controllers: [ReferentielController], providers: [ReferentielService, ImportService], exports: [ReferentielService] })
export class ReferentielModule {}
