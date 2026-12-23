/**
 * backend/src/users/users.service.spec.ts
 * Unit: registro público (US-01-02-BE). RED de TDAD (phase_2 paso 1).
 * Casos: registro válido → Account role Reader + status Active (FR-03-AC-01);
 * contraseña sin política CV-10 → rechazada (FR-02-AC-01); email duplicado →
 * rechazo sin exponer datos de la cuenta existente (US-01-02-AC-03);
 * BD no responde → error controlado sin registros parciales (US-01-02-AC-04).
 */
import { jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';

import { UsersService } from './users.service';
import { ARGON2_PARAMS } from '../common/argon2.constants';
import type { Account } from './schemas/account.schema';
import type { Profile } from './schemas/profile.schema';

describe('UsersService (US-01-02-BE, CV-10, CV-14)', () => {
  let service: UsersService;
  let accountModel: { create: any; findOne?: any; updateOne?: any };
  let profileModel: { create: any; findOne?: any; findOneAndUpdate?: any };
  let storedImageModel: { findOne?: any };

  beforeEach(() => {
    accountModel = { create: jest.fn<() => Promise<Account>>().mockResolvedValue({} as Account) };
    profileModel = { create: jest.fn<() => Promise<Profile>>().mockResolvedValue({} as Profile) };
    storedImageModel = { findOne: jest.fn<(q: unknown) => Promise<unknown>>().mockResolvedValue({ url: '/images/x.png' }) };
    service = new UsersService(
      accountModel as never,
      profileModel as never,
      storedImageModel as never,
    );
  });

  it('registro válido → Account role Reader + status Active (FR-03-AC-01, CV-14, CV-13)', async () => {
    const result = await service.register({
      email: 'nuevo@correo.com',
      password: 'Pass1234!',
      firstName: 'Ana',
      lastName: 'García',
    });

    expect(result.account).toBeDefined();
    expect(result.profile).toBeDefined();
    expect(accountModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'nuevo@correo.com',
        role: 'Reader',
        status: 'Active',
        isActive: true,
      }),
    );
    expect(profileModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Ana', lastName: 'García' }),
    );
  });

  it('hash argon2id con parámetros OWASP CV-03 (m=19456, t=2, p=1)', async () => {
    const argon2 = await import('argon2');
    await service.register({
      email: 'hash@correo.com',
      password: 'Pass1234!',
      firstName: 'B',
      lastName: 'C',
    });
    // El hash guardado verifica la contraseña con los parámetros CV-03
    const savedHash = (accountModel.create as any).mock.calls[0][0].passwordHash;
    expect(await argon2.verify(savedHash, 'Pass1234!')).toBe(true);
    expect(ARGON2_PARAMS).toEqual({ memoryCost: 19456, timeCost: 2, parallelism: 1 });
  });

  it('contraseña sin política CV-10 (menos de 8 chars) → rechazada (FR-02-AC-01)', async () => {
    await expect(
      service.register({
        email: 'corta@correo.com',
        password: 'Ab1!',
        firstName: 'A',
        lastName: 'B',
      }),
    ).rejects.toThrow();
  });

  it('contraseña sin símbolo permitido de CV-10 → rechazada (FR-02-AC-01)', async () => {
    await expect(
      service.register({
        email: 'sin-simbolo@correo.com',
        password: 'Abcdefg1',
        firstName: 'A',
        lastName: 'B',
      }),
    ).rejects.toThrow();
  });

  it('email duplicado → ConflictException sin exponer datos de la cuenta existente (US-01-02-AC-03)', async () => {
    const mongoError = Object.assign(new Error('E11000 duplicate key'), {
      code: 11000,
    });
    accountModel.create = jest.fn<() => Promise<Account>>().mockRejectedValue(mongoError);

    await expect(
      service.register({
        email: 'duplicado@correo.com',
        password: 'Pass1234!',
        firstName: 'A',
        lastName: 'B',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('BD no responde → error controlado sin registros parciales (US-01-02-AC-04)', async () => {
    accountModel.create = jest.fn<() => Promise<Account>>().mockRejectedValue(
      new Error('ECONNREFUSED'),
    );
    await expect(
      service.register({
        email: 'dbdown@correo.com',
        password: 'Pass1234!',
        firstName: 'A',
        lastName: 'B',
      }),
    ).rejects.toThrow('Ha ocurrido un error interno');
    // Sin registros parciales: Profile nunca se crea si Account falla
    expect(profileModel.create).not.toHaveBeenCalled();
  });
});

describe('UsersService perfil propio (US-01-05-BE, CV-P12..CV-P17)', () => {
  let service: UsersService;
  let accountModel: Record<string, any>;
  let profileModel: Record<string, any>;
  let storedImageModel: Record<string, any>;

  /** Envuelve un valor/rechazo en un "query" con .exec() (el servicio llama .exec()). */
  function queryLike(promise: Promise<unknown>): { exec: () => Promise<unknown> } {
    return { exec: () => promise };
  }

  beforeEach(() => {
    accountModel = {
      create: jest.fn<() => Promise<Account>>().mockResolvedValue({} as Account),
      findOne: jest
        .fn<(q: unknown) => unknown>()
        .mockReturnValue({
          exec: () =>
            Promise.resolve({
              _id: 'acc-1',
              passwordHash: 'hash',
              isActive: true,
            }),
        }),
      updateOne: jest
        .fn<(q: unknown, p: unknown) => unknown>()
        .mockReturnValue({ exec: () => Promise.resolve({}) }),
    };
    profileModel = {
      create: jest.fn<() => Promise<Profile>>().mockResolvedValue({} as Profile),
      findOne: jest.fn<(q: unknown) => unknown>().mockReturnValue({
        exec: () =>
          Promise.resolve({
            firstName: 'Ana',
            lastName: 'García',
            bio: '',
            avatarUrl: '',
          }),
      }),
      findOneAndUpdate: jest
        .fn<(q: unknown, p: unknown, o?: unknown) => unknown>()
        .mockReturnValue({
          exec: () =>
            Promise.resolve({
              firstName: 'Ana',
              lastName: 'García',
              bio: 'nueva bio',
              avatarUrl: '',
            }),
        }),
    };
    storedImageModel = {
      findOne: jest.fn<(q: unknown) => unknown>().mockReturnValue({
        exec: () =>
          Promise.resolve({ url: '/images/2026/12/04/x.png' }),
      }),
    };
    service = new UsersService(
      accountModel as never,
      profileModel as never,
      storedImageModel as never,
    );
  });

  it('getProfile → perfil del accountId autenticado (CV-P12, US-01-05-AC-03)', async () => {
    const profile = await service.getProfile('acc-1');
    expect(profile).toMatchObject({ firstName: 'Ana' });
    expect(profileModel.findOne).toHaveBeenCalledWith({ accountId: 'acc-1' });
  });

  it('getProfile sin perfil → NotFoundException 404', async () => {
    profileModel.findOne = jest.fn<(q: unknown) => unknown>().mockReturnValue({
      exec: () => Promise.resolve(null),
    });
    await expect(service.getProfile('sin-perfil')).rejects.toThrow(
      'Perfil no encontrado',
    );
  });

  it('updateProfile actualiza campos LIT-22 (CV-P13, US-01-05-AC-01)', async () => {
    const updated = (await service.updateProfile('acc-1', {
      firstName: 'Ana',
      lastName: 'García',
      bio: 'nueva bio',
    })) as { bio: string };
    expect(updated.bio).toBe('nueva bio');
    expect(profileModel.findOneAndUpdate).toHaveBeenCalledWith(
      { accountId: 'acc-1' },
      expect.objectContaining({ firstName: 'Ana', bio: 'nueva bio' }),
      expect.objectContaining({ new: true }),
    );
  });

  it('changePassword con política FR-02 inválida → BadRequestException (FAC-11, CV-P14)', async () => {
    await expect(
      service.changePassword('acc-1', {
        currentPassword: 'Pass1234!',
        newPassword: 'SinSimbolo123',
      }),
    ).rejects.toThrow('La contraseña debe tener al menos 8 caracteres');
  });

  it('changePassword con contraseña actual incorrecta → 400 genérico (SEC-D05, OQ-48535a51)', async () => {
    accountModel.findOne = jest.fn<(q: unknown) => unknown>().mockReturnValue({
      exec: () =>
        Promise.resolve({
          _id: 'acc-1',
          passwordHash: 'hash',
          isActive: true,
        }),
    });
    await expect(
      service.changePassword('acc-1', {
        currentPassword: 'Incorrecta1!',
        newPassword: 'Nueva1234!',
      }),
    ).rejects.toThrow('La contraseña actual es incorrecta');
  });

  it('changePassword válido → re-hashea con argon2id OWASP (FAC-11, OQ-f7962195)', async () => {
    const argon2 = await import('argon2');
    const realHash = await argon2.hash('Pass1234!', ARGON2_PARAMS);
    accountModel.findOne = jest.fn<(q: unknown) => unknown>().mockReturnValue({
      exec: () =>
        Promise.resolve({
          _id: 'acc-1',
          passwordHash: realHash,
          isActive: true,
        }),
    });
    await service.changePassword('acc-1', {
      currentPassword: 'Pass1234!',
      newPassword: 'Nueva1234!',
    });
    const savedHash = (accountModel.updateOne as any).mock.calls[0][1]
      .passwordHash;
    expect(await argon2.verify(savedHash, 'Nueva1234!')).toBe(true);
    expect(ARGON2_PARAMS).toEqual({
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  });

  it('updateAvatar con URL de imagen registrada → actualiza avatarUrl (CV-P16)', async () => {
    profileModel.findOneAndUpdate = jest
      .fn<(q: unknown, p: unknown, o?: unknown) => unknown>()
      .mockImplementation((q: unknown, p: unknown) => ({
        exec: () => Promise.resolve({ avatarUrl: (p as { avatarUrl: string }).avatarUrl }),
      }));
    const updated = (await service.updateAvatar(
      'acc-1',
      '/images/2026/12/04/x.png',
    )) as { avatarUrl: string };
    expect(updated.avatarUrl).toBe('/images/2026/12/04/x.png');
  });

  it('updateAvatar con URL no registrada → BadRequestException (IG-02, CV-P16)', async () => {
    storedImageModel.findOne = jest
      .fn<(q: unknown) => unknown>()
      .mockReturnValue({ exec: () => Promise.resolve(null) });
    await expect(
      service.updateAvatar('acc-1', '/images/inexistente.png'),
    ).rejects.toThrow('La imagen indicada no existe');
  });

  it('updateAvatar con avatarUrl vacío → elimina la foto (US-01-05-AC-01)', async () => {
    await service.updateAvatar('acc-1', '');
    expect(storedImageModel.findOne).not.toHaveBeenCalled();
    expect(profileModel.findOneAndUpdate).toHaveBeenCalledWith(
      { accountId: 'acc-1' },
      { avatarUrl: '' },
      { new: true },
    );
  });
});

// ---------------------------------------------------------------------------
// Administración de usuarios (US-02-01-BE): TC-BE-ADM-01..04
// ---------------------------------------------------------------------------

import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

describe('UsersService administración (US-02-01-BE, TC-BE-ADM-01..04)', () => {
  let accountModel: Record<string, jest.Mock>;
  let profileModel: Record<string, jest.Mock>;
  let service: UsersService;

  beforeEach(() => {
    accountModel = {
      find: jest.fn<(q: unknown) => unknown>(),
      countDocuments: jest.fn<(q: unknown) => unknown>(),
      findOneAndUpdate: jest.fn<(q: unknown, u: unknown, o: unknown) => unknown>(),
    };
    profileModel = {
      find: jest.fn<(q: unknown) => unknown>(),
    };
    service = new UsersService(
      accountModel as never,
      profileModel as never,
      {} as never,
    );
  });

  it('TC-BE-ADM-01: listado con búsqueda/filtro/paginación y clamp CV-07 (FR-05-AC-01)', async () => {
    const account = {
      _id: 'acc-2',
      email: 'user@test.com',
      role: 'Reader',
      status: 'Active',
      createdAt: new Date('2026-01-01'),
    };
    accountModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => ({ exec: () => Promise.resolve([account]) }),
        }),
      }),
    });
    accountModel.countDocuments.mockReturnValue({
      exec: () => Promise.resolve(1),
    });
    profileModel.find.mockReturnValue({
      exec: () => Promise.resolve([{ accountId: 'acc-2', firstName: 'Ana', lastName: 'García' }]),
    });

    const result = (await service.listUsers({
      search: 'user@test.com',
      role: 'Reader',
      status: 'Active',
      page: 2,
      limit: 500, // clamp CV-18 → 100
    })) as unknown as {
      items: Array<Record<string, unknown>>;
      total: number;
      limit: number;
    };

    expect(result.total).toBe(1);
    expect(result.limit).toBe(100); // clamp máximo CV-18
    expect(result.items[0].firstName).toBe('Ana');
    expect(result.items[0].lastName).toBe('García');
    // Sin passwordHash en el item (CV-16)
    expect('passwordHash' in result.items[0]).toBe(false);
  });

  it('TC-BE-ADM-02: cambio de rol persiste y devuelve {id, role, status} (FR-05-AC-02)', async () => {
    accountModel.findOneAndUpdate.mockReturnValue({
      exec: () =>
        Promise.resolve({ _id: 'acc-2', role: 'Editor', status: 'Active' }),
    });

    const result = (await service.updateRole('acc-2', 'Editor', 'admin-1')) as {
      role: string;
    };

    expect(result.role).toBe('Editor');
    expect(accountModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'acc-2', isActive: true },
      { role: 'Editor' },
      { new: true },
    );
  });

  it('TC-BE-ADM-03a: auto-cambio de rol propio → 400 (SEC-07, OQ-16f0b30f)', async () => {
    await expect(service.updateRole('admin-1', 'Editor', 'admin-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('TC-BE-ADM-03b: auto-desactivación propia → 400 (SEC-07, RSK-S6-02)', async () => {
    await expect(
      service.updateStatus('admin-1', 'Inactive', 'admin-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-BE-ADM-03c: cuenta inexistente o ya desactivada → 404 (US-02-01-AC-04)', async () => {
    accountModel.findOneAndUpdate.mockReturnValue({
      exec: () => Promise.resolve(null),
    });

    await expect(service.updateRole('no-existe', 'Editor', 'admin-1')).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.updateStatus('no-existe', 'Inactive', 'admin-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('TC-BE-ADM-04: BD caída en listado/rol/estado → 500 genérico en español (US-02-01-AC-05, CV-06)', async () => {
    accountModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => ({ exec: () => Promise.reject(new Error('ECONNREFUSED')) }),
        }),
      }),
    });
    accountModel.countDocuments.mockReturnValue({
      exec: () => Promise.resolve(0),
    });

    await expect(service.listUsers({})).rejects.toThrow(InternalServerErrorException);

    accountModel.findOneAndUpdate.mockReturnValue({
      exec: () => Promise.reject(new Error('ECONNREFUSED')),
    });
    await expect(service.updateRole('acc-2', 'Editor', 'admin-1')).rejects.toThrow(
      InternalServerErrorException,
    );
    await expect(
      service.updateStatus('acc-2', 'Inactive', 'admin-1'),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
