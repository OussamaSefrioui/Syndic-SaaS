import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AuthContext } from './auth.types';

export const PUBLIC = 'public';
export const Public = () => SetMetadata(PUBLIC, true);

export const PLATFORM = 'platform';
/** Route réservée à la console éditeur (super-administrateur, sans tenant). */
export const Platform = () => SetMetadata(PLATFORM, true);

export const ROLES = 'roles';
/** Restreint aux adhésions « staff » ayant l'un de ces rôles (admin passe toujours). */
export const StaffRoles = (...roles: string[]) => SetMetadata(ROLES, roles);

export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => {
  return ctx.switchToHttp().getRequest().auth;
});
