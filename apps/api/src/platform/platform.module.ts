import { Module } from '@nestjs/common';
import { PlatformController } from './platform.controller';
import { SocieteController } from './societe.controller';

@Module({ controllers: [PlatformController, SocieteController] })
export class PlatformModule {}
