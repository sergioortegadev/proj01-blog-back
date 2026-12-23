/**
 * backend/src/auth/jwt-refresh.strategy.ts
 * Estrategia refresh_token (US-01-01-BE, ADR-007): valida firma del
 * refresh_token (cookie HTTP-only CV-07) y revalida estado Active en cada uso
 * (SEC-RSK-03); alimenta request.user para la rotación de tokens (CV-06).
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';

import type { JwtPayload } from './auth.service';
import { REFRESH_TOKEN_COOKIE, type AuthenticatedUser } from './jwt.strategy';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => request?.cookies?.[REFRESH_TOKEN_COOKIE] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') as string,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // Revalidación de estado Active en cada refresh (SEC-RSK-03, CV-13)
    if (payload.status !== 'Active') {
      throw new UnauthorizedException('La cuenta se encuentra inactiva');
    }
    return { id: payload.sub, role: payload.role, status: payload.status };
  }
}
