/**
 * backend/src/auth/auth.controller.ts
 * POST /api/v1/auth/login, /auth/logout, /auth/refresh (CV-12, ADR-006,
 * OQ-f0929ab0). Tokens JWT solo en cookies HTTP-only (CV-07, LIT-20):
 * HttpOnly, SameSite=Lax, Secure en producción, path=/.
 * Prohibido localStorage (REQ-SEC-02).
 */
import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { CookieOptions, Response } from 'express';

import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthService } from './auth.service';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from './jwt.strategy';
import { LoginDto } from './dto/login.dto';

/** Flags de cookie CV-07 (LIT-20, ADR-007): HttpOnly, SameSite=Lax, Secure en producción. */
function cookieOptions(configService: ConfigService): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: configService.get<string>('NODE_ENV') === 'production',
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * POST /api/v1/auth/login — @Public (CV-12). 200 + cookies HTTP-only
   * access_token (maxAge CV-05) y refresh_token (maxAge CV-06).
   */
  @Public()
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) response: import('express').Response,
  ) {
    const { accessToken, refreshToken, user } = await this.authService.login(
      loginDto.email,
      loginDto.password,
    );

    const options = cookieOptions(this.configService);
    response.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...options,
      maxAge: 15 * 60 * 1000, // CV-05: 15m
    });
    response.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      ...options,
      maxAge: 7 * 24 * 60 * 60 * 1000, // CV-06: 7d
    });

    return { email: user.email, role: user.role };
  }

  /**
   * POST /api/v1/auth/logout — borra ambas cookies (maxAge 0); 204 si no hay
   * sesión (CV-12).
   */
  @Public()
  @HttpCode(200)
  @Post('logout')
  logout(@Res({ passthrough: true }) response: import('express').Response) {
    const hadSession =
      Boolean(response.req?.cookies?.[ACCESS_TOKEN_COOKIE]) ||
      Boolean(response.req?.cookies?.[REFRESH_TOKEN_COOKIE]);
    const options = cookieOptions(this.configService);
    response.cookie(ACCESS_TOKEN_COOKIE, '', { ...options, maxAge: 0 });
    response.cookie(REFRESH_TOKEN_COOKIE, '', { ...options, maxAge: 0 });
    return { message: 'Sesión cerrada' };
  }

  /**
   * POST /api/v1/auth/refresh — rota el refresh_token (nueva cookie, maxAge
   * CV-06) y re-emite el access_token; 401 si token inválido o cuenta
   * Inactive (SEC-RSK-03).
   */
  @Public()
  @UseGuards(AuthGuard('jwt-refresh'))
  @HttpCode(200)
  @Post('refresh')
  async refresh(
    @Req() request: { user: { id: string; role: string; status: string } },
    @Res({ passthrough: true }) response: import('express').Response,
  ) {
    const account = await this.authService.findAccountById(request.user.id);
    const { accessToken, refreshToken, user } =
      await this.authService.reissueTokens(account);

    const options = cookieOptions(this.configService);
    response.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...options,
      maxAge: 15 * 60 * 1000, // CV-05
    });
    response.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      ...options,
      maxAge: 7 * 24 * 60 * 60 * 1000, // CV-06
    });

    return { email: user.email, role: user.role };
  }

  /**
   * GET /api/v1/auth/session — ruta protegida de verificación de sesión
   * (sustituye al endpoint temporal /auth/verify del slice-01). Requiere
   * sesión JWT válida; devuelve el rol efectivo del token (CV-15).
   */
  @Roles('Reader')
  @Get('session')
  session(@Req() request: { user: { id: string; role: string } }) {
    return {
      email: undefined,
      role: request.user.role,
    };
  }
}
