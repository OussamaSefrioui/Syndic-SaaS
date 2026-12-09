import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { config } from './config';

export async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('v1', { exclude: ['health'] });
  app.enableShutdownHooks();
  // Origines autorisées pour les navigateurs (aperçu web de l'application mobile, outils) ; aucune par défaut.
  const origines = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean);
  if (origines?.length) app.enableCors({ origin: origines, credentials: false });
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('API Syndic SaaS').setVersion('0.1').addBearerAuth().build());
  SwaggerModule.setup('docs', app, doc);
  await app.listen(config.port);
}

if (require.main === module) void bootstrap();
