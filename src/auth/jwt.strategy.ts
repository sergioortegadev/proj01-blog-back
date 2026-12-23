/**
 * backend/src/auth/jwt.strategy.ts
 * Estrategia passport-jwt (US-01-01-BE, ADR-007): valida firma del access_token
 * (cookie HTTP-only CV-07) y estado Active (CV-13); alimenta request.user con
 * claims CV-15 (sub, role, status — OQ-3032e230).
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';

import type { Role } from '../common/roles.constants';
import type { JwtPayload } from './auth.service';

export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';

export interface AuthenticatedUser {
  id: string;
  role: Role;
  status: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => request?.cookies?.[ACCESS_TOKEN_COOKIE] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') as string,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // Estado Active revalidado en cada request (CV-13, SEC-04)
    if (payload.status !== 'Active') {
      throw new UnauthorizedException('La cuenta se encuentra inactiva');
    }
    return { id: payload.sub, role: payload.role, status: payload.status };
  }
}
