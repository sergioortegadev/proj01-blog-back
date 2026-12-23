/**
 * backend/src/auth/auth.service.spec.ts
 * Unit: verificación de credenciales argon2id (CV-03), estado Active/Inactive
 * (CV-13), emisión de tokens con claims CV-15 (sub, role, status).
 * RED de TDAD (phase_1 paso 2).
 */
import { jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';

import { AuthService } from './auth.service';
import { ARGON2_PARAMS } from '../common/argon2.constants';
import type { Account } from '../users/schemas/account.schema';

function accountDoc(overrides: Partial<Account> = {}): Account {
  return {
    _id: '507f1f77bcf86cd799439011',
    email: 'admin@correo.com',
    passwordHash: '',
    role: 'Admin',
    status: 'Active',
    isActive: true,
    ...overrides,
  } as unknown as Account;
}

describe('AuthService (US-01-01-BE, CV-03, CV-13, CV-15)', () => {
  let service: AuthService;
  let accountModel: { findOne: any; exec: any };
  let jwtService: { signAsync: any };

  beforeEach(() => {
    accountModel = {
      findOne: jest.fn<() => any>().mockReturnThis(),
      exec: jest.fn<() => Promise<Account | null>>().mockResolvedValue(null),
    };
    jwtService = { signAsync: jest.fn<() => Promise<string>>().mockResolvedValue('signed-token') };
    service = new AuthService(
      accountModel as unknown as Model<Account>,
      jwtService as unknown as JwtService,
    );
  });

  it('credenciales válidas de cuenta Active → tokens emitidos con claims CV-15', async () => {
    const account = accountDoc();
    account.passwordHash = await import('argon2').then((a) =>
      a.hash('Pass1234!', ARGON2_PARAMS),
    );
    accountModel.exec.mockResolvedValue(account);

    const result = await service.login('admin@correo.com', 'Pass1234!');

    expect(result.user.email).toBe('admin@correo.com');
    expect(result.user.role).toBe('Admin');
    expect(result.accessToken).toBe('signed-token');
    expect(result.refreshToken).toBe('signed-token');
    // Claims CV-15: sub, role, status
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: String(account._id), role: 'Admin', status: 'Active' }),
      expect.objectContaining({ expiresIn: '15m' }),
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: String(account._id), role: 'Admin', status: 'Active' }),
      expect.objectContaining({ expiresIn: '7d' }),
    );
  });

  it('credenciales inválidas → UnauthorizedException "Credenciales inválidas" (CV-18)', async () => {
    const account = accountDoc();
    account.passwordHash = await import('argon2').then((a) =>
      a.hash('Pass1234!', ARGON2_PARAMS),
    );
    accountModel.exec.mockResolvedValue(account);

    await expect(service.login('admin@correo.com', 'otra-clave')).rejects.toThrow(
      'Credenciales inválidas',
    );
  });

  it('email inexistente → UnauthorizedException "Credenciales inválidas" (sin filtrar existencia)', async () => {
    accountModel.exec.mockResolvedValue(null);
    await expect(service.login('fantasma@correo.com', 'Pass1234!')).rejects.toThrow(
      'Credenciales inválidas',
    );
  });

  it('cuenta Inactive con credenciales válidas → UnauthorizedException "La cuenta se encuentra inactiva" (CV-13, CV-18)', async () => {
    const account = accountDoc({ status: 'Inactive' });
    account.passwordHash = await import('argon2').then((a) =>
      a.hash('Pass1234!', ARGON2_PARAMS),
    );
    accountModel.exec.mockResolvedValue(account);

    await expect(service.login('admin@correo.com', 'Pass1234!')).rejects.toThrow(
      'La cuenta se encuentra inactiva',
    );
  });

  it('hash argon2id verificado con parámetros OWASP CV-03 (m=19456, t=2, p=1)', async () => {
    const argon2 = await import('argon2');
    const account = accountDoc();
    account.passwordHash = await argon2.hash('Pass1234!', ARGON2_PARAMS);
    accountModel.exec.mockResolvedValue(account);

    // La verificación argon2id con CV-03 se ejercita vía el flujo de login:
    // credenciales correctas → login resuelve (verify true implícito)
    await expect(service.login('admin@correo.com', 'Pass1234!')).resolves.toBeDefined();
    // Parámetros OWASP (ADR-007, OQ-f7962195)
    expect(ARGON2_PARAMS).toEqual({ memoryCost: 19456, timeCost: 2, parallelism: 1 });
  });

  it('BD no responde en login → error controlado sin exponer detalles internos (US-01-01-AC-04)', async () => {
    accountModel.exec.mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:27017'));
    await expect(service.login('admin@correo.com', 'Pass1234!')).rejects.toThrow(
      'Ha ocurrido un error interno',
    );
  });
});
