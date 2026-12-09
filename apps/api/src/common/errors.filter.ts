import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';

/** Traduit les erreurs PostgreSQL et métier en réponses HTTP lisibles. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreurs');

  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (err instanceof HttpException) {
      res.status(err.getStatus()).json(err.getResponse());
      return;
    }
    const pg = err as { code?: string; detail?: string; message?: string };
    if (pg.code === '23505') return void res.status(409).json({ statusCode: 409, message: 'Doublon', detail: pg.detail });
    if (pg.code === '23503') return void res.status(400).json({ statusCode: 400, message: 'Référence inconnue' });
    if (pg.code === '23514') return void res.status(400).json({ statusCode: 400, message: 'Contrainte non respectée', detail: pg.message });
    if (pg.code === '42501') return void res.status(403).json({ statusCode: 403, message: 'Accès refusé' });
    if (pg.code === 'P0001') return void res.status(409).json({ statusCode: 409, message: pg.message });
    if (err instanceof Error && err.name === 'RegleMetier') {
      return void res.status(422).json({ statusCode: 422, message: err.message });
    }
    this.logger.error(err);
    res.status(500).json({ statusCode: 500, message: 'Erreur interne' });
  }
}

/** Erreur de règle métier (422). */
export class RegleMetier extends Error {
  override name = 'RegleMetier';
}
