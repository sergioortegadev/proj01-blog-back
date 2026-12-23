/**
 * backend/src/auth/auth.service.ts
 * AuthService (US-01-01-BE): verificación de credenciales argon2id (CV-03),
 * estado Active/Inactive (CV-13), emisión de access/refresh tokens con claims
 * CV-15 (sub, role, status — OQ-3032e230). TTLs CV-05 (15m) / CV-06 (7d).
 * Errores en español CV-18, sin filtrar existencia de cuentas (CV-09, SEC-06).
 */
import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import argon2 from 'argon2';

import { Account } from '../users/schemas/account.schema';
import { ARGON2_PARAMS } from '../common/argon2.constants';
import type { Role } from '../common/roles.constants';

/** TTLs fijados por el plan (CV-05/CV-06, OQ-961cc845). */
export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_TTL = '7d';

export interface JwtPayload {
  sub: string;
  role: Role;
  status: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; role: Role; status: string };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(Account.name) private readonly accountModel: Model<Account>,
    private readonly jwtService: JwtService,
  ) {}

  async login(email: string, password: string): Promise<LoginResult> {
    let account: Account | null;
    try {
      account = await this.accountModel.findOne({ email }).exec();
    } catch {
      // BD no responde → error controlado sin detalles internos (US-01-01-AC-04)
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }

    if (!account) {
      // Sin filtrar si el email existe (CV-18, US-01-01-AC-02)
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordValid = await argon2.verify(account.passwordHash, password);
    if (!passwordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (account.status !== 'Active') {
      // CV-13: cuenta Inactive denegada con mensaje claro (FR-01-AC-02)
      throw new UnauthorizedException('La cuenta se encuentra inactiva');
    }

    const payload: JwtPayload = {
      sub: String(account._id),
      role: account.role,
      status: account.status,
    };

    // jti único por token: garantiza rotación real del refresh_token (CV-06)
    const { randomUUID } = await import('node:crypto');
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        { expiresIn: ACCESS_TOKEN_TTL },
      ),
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        { expiresIn: REFRESH_TOKEN_TTL },
      ),
    ]);

    return {
      accessToken,
      refreshToken,
      user: {
        id: String(account._id),
        email: account.email,
        role: account.role,
        status: account.status,
      },
    };
  }

  /** Recupera la cuenta por id (rotación de refresh, CV-12). */
  async findAccountById(id: string): Promise<Account> {
    let account: Account | null;
    try {
      account = await this.accountModel.findById(id).exec();
    } catch {
      throw new InternalServerErrorException(
        'Ha ocurrido un error interno. Inténtelo de nuevo más tarde.',
      );
    }
    if (!account || account.status !== 'Active') {
      // Cuenta desactivada tras emisión → 401 (SEC-RSK-03, CV-13)
      throw new UnauthorizedException('No autenticado');
    }
    return account;
  }

  /** Re-emite tokens para una cuenta ya autenticada por refresh token (CV-12). */
  async reissueTokens(account: Account): Promise<LoginResult> {
    const payload: JwtPayload = {
      sub: String(account._id),
      role: account.role,
      status: account.status,
    };
    // jti único por token: rotación real del refresh_token (CV-06)
    const { randomUUID } = await import('node:crypto');
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        { expiresIn: ACCESS_TOKEN_TTL },
      ),
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        { expiresIn: REFRESH_TOKEN_TTL },
      ),
    ]);
    return {
      accessToken,
      refreshToken,
      user: {
        id: String(account._id),
        email: account.email,
        role: account.role,
        status: account.status,
      },
    };
  }
}
