import jwt from 'jsonwebtoken';
import { config } from '../config';

export interface TokenClaims {
  sub: string;
  tid?: string;
  mid?: string;
  pa?: boolean;
}

export function signToken(claims: TokenClaims): string {
  return jwt.sign(claims, config.jwtSecret, { algorithm: 'HS256', expiresIn: config.jwtTtlSeconds, issuer: 'syndic-api' });
}

export function verifyToken(token: string): TokenClaims {
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: 'syndic-api' }) as TokenClaims;
}
