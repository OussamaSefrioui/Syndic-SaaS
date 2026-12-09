import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { ErrorsFilter } from './common/errors.filter';
import { DbModule } from './db/db.module';
import { FinancesModule } from './finances/finances.module';
import { HealthController } from './health.controller';
import { PlatformModule } from './platform/platform.module';
import { ReferentielModule } from './referentiel/referentiel.module';

@Module({
  imports: [DbModule, AuthModule, PlatformModule, ReferentielModule, FinancesModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: ErrorsFilter }],
})
export class AppModule {}
