/**
 * backend/test/profile.e2e-spec.ts
 * Integration (US-01-05-BE): edición de perfil, cambio de contraseña
 * (FR-02, argon2id), auth fail-closed (401 sin sesión). Arranque vía
 * NestFactory directo (AGENTS.md).
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

describe('Profile e2e (US-01-05-BE, CV-P12..CV-P17)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-profile';
    process.env.JWT_SECRET = JWT_SECRET;

    const { NestFactory } = await import('@nestjs/core');
    const { ValidationPipe } = await import('@nestjs/common');
    const { Reflector } = await import('@nestjs/core');
    const helmet = (await import('helmet')).default;
    const cookieParser = (await import('cookie-parser')).default;
    const { HttpExceptionFilter } = await import(
      '../src/common/filters/http-exception.filter'
    );
    const { RolesGuard } = await import('../src/common/guards/roles.guard');
    const { JwtAuthGuard } = await import('../src/common/guards/jwt-auth.guard');

    const nestApp = await NestFactory.create(AppModule, { logger: false });
    nestApp.use(helmet());
    nestApp.use(cookieParser());
    nestApp.setGlobalPrefix('api/v1');
    nestApp.useGlobalGuards(new JwtAuthGuard(new Reflector()), new RolesGuard(new Reflector()));
    nestApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    nestApp.useGlobalFilters(new HttpExceptionFilter());
    await nestApp.listen(0);
    baseUrl = await nestApp.getUrl();
    closeApp = () => nestApp.close();
  }, 60000);

  afterAll(async () => {
    await closeApp?.();
  }, 60000);

  async function seedAccountWithProfile(
    email: string,
    role: string,
  ): Promise<string> {
    const mongoose = await import('mongoose');
    const argon2 = await import('argon2');
    const conn = await mongoose.default
      .createConnection(process.env.MONGODB_URI as string, {
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();
    const account = await conn.collection('accounts').findOneAndUpdate(
      { email },
      {
        $set: {
          email,
          passwordHash: await argon2.hash('Pass1234!', {
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1,
          }),
          role,
          status: 'Active',
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    const accountId = String(account!._id);
    await conn.collection('profiles').updateOne(
      { accountId },
      {
        $set: {
          accountId,
          firstName: 'Ana',
          lastName: 'García',
          bio: '',
          avatarUrl: '',
        },
      },
      { upsert: true },
    );
    await conn.close();
    return accountId;
  }

  async function loginAndGetCookieHeader(email: string): Promise<string> {
    const login = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email, password: 'Pass1234!' });
    expect(login.status).toBe(200);
    const setCookie = login.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [String(setCookie ?? '')];
    return cookies
      .map((c) => c.split(';')[0])
      .filter((c) => c.startsWith('access_token=') || c.startsWith('refresh_token='))
      .join('; ');
  }

  it('TC-PRF-01: GET/PUT perfil propio → 200 con campos actualizados (FAC-10)', async () => {
    await seedAccountWithProfile('prf-user@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('prf-user@correo.com');

    const updated = await request(baseUrl)
      .put('/api/v1/users/profile')
      .set('Cookie', cookie)
      .send({
        firstName: 'Ana',
        lastName: 'García',
        bio: 'Editora técnica',
      });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      firstName: 'Ana',
      lastName: 'García',
      bio: 'Editora técnica',
    });

    const fetched = await request(baseUrl)
      .get('/api/v1/users/profile')
      .set('Cookie', cookie);
    expect(fetched.status).toBe(200);
    expect(fetched.body).toMatchObject({ firstName: 'Ana', bio: 'Editora técnica' });
  });

  it('TC-PRF-02: contraseña que no cumple FR-02 → 400 (FAC-11, CV-P14)', async () => {
    await seedAccountWithProfile('prf-pass@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('prf-pass@correo.com');

    const response = await request(baseUrl)
      .put('/api/v1/users/profile/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'Pass1234!', newPassword: 'SinSimbolo123' });
    expect(response.status).toBe(400);
  });

  it('TC-PRF-03: cambio de contraseña válido → 200 y login con la nueva (FAC-11, CV-P17)', async () => {
    await seedAccountWithProfile('prf-change@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('prf-change@correo.com');

    const response = await request(baseUrl)
      .put('/api/v1/users/profile/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'Pass1234!', newPassword: 'Nueva1234!' });
    expect(response.status).toBe(200);

    // La nueva contraseña permite login (hash argon2id verificado)
    const relogin = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'prf-change@correo.com', password: 'Nueva1234!' });
    expect(relogin.status).toBe(200);
  });

  it('TC-PRF-04: contraseña actual incorrecta → 400 genérico sin enumeración (SEC-D05, OQ-48535a51)', async () => {
    await seedAccountWithProfile('prf-wrong@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('prf-wrong@correo.com');

    const response = await request(baseUrl)
      .put('/api/v1/users/profile/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'Incorrecta1!', newPassword: 'Nueva1234!' });
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('FAC-12: edición sin sesión → 401 (US-01-05-AC-03, SEC-01)', async () => {
    const response = await request(baseUrl)
      .put('/api/v1/users/profile')
      .send({ firstName: 'X', lastName: 'Y' });
    expect(response.status).toBe(401);
  });
});
