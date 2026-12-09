import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { LoginSchema, type LoginInput } from '@syndic/shared';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService } from './auth.service';
import { verifyToken } from './tokens';
import { Public } from './decorators';
import { UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  login(@Body(new ZodPipe(LoginSchema)) body: LoginInput) {
    return this.auth.login(body.email, body.password, body.tenantId);
  }

  /** Liste des espaces du compte (sociétés), utilisable avec un jeton sans tenant. */
  @Public()
  @Get('espaces')
  espaces(@Req() req: Request) {
    return this.auth.espaces(this.claims(req).sub);
  }

  @Public()
  @Post('espace')
  switch(@Req() req: Request, @Body(new ZodPipe(z.object({ tenantId: z.string().uuid() }))) body: { tenantId: string }) {
    const c = this.claims(req);
    return this.auth.switchEspace(c.sub, !!c.pa, body.tenantId);
  }

  private claims(req: Request) {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw new UnauthorizedException('Jeton manquant');
    try {
      return verifyToken(h.slice(7));
    } catch {
      throw new UnauthorizedException('Jeton invalide ou expiré');
    }
  }
}
