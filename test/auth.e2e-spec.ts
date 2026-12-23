/**
 * backend/test/auth.e2e-spec.ts
 * US-01-01-BE e2e (NestFactory directo, ESM): login/logout/refresh con cookies
 * HTTP-only (CV-07), cuenta inactiva (CV-13), credenciales inválidas (CV-18),
 * rotación de refresh (SEC-RSK-03), ruta protegida sin sesión → 401.
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

describe('Auth e2e (US-01-01-BE, CV-12, CV-07)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-auth';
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

  async function seedAccount(
    email: string,
    password: string,
    overrides: { status?: string; role?: string } = {},
  ): Promise<string> {
    const mongoose = await import('mongoose');
    const argon2 = await import('argon2');
    const conn = await mongoose.default
      .createConnection(process.env.MONGODB_URI as string, {
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();
    const passwordHash = await argon2.hash('Pass1234!', {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    await conn.collection('accounts').updateOne(
      { email },
      {
        $set: {
          email,
          passwordHash: await argon2.hash(password, {
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1,
          }),
          role: overrides.role ?? 'Admin',
          status: overrides.status ?? 'Active',
          isActive: true,
        },
      },
      { upsert: true },
    );
    await conn.close();
    return passwordHash;
  }

  it('ruta protegida sin sesión → 401 (fail-closed, SEC-01)', async () => {
    const response = await request(baseUrl).get('/api/v1/auth/session');
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('login de cuenta Active → 200 + cookies HttpOnly (FR-01-AC-01, CV-07)', async () => {
    await seedAccount('login-active@correo.com', 'Pass1234!');
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'login-active@correo.com', password: 'Pass1234!' });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ email: 'login-active@correo.com', role: 'Admin' });
    const setCookie = Array.isArray(response.headers['set-cookie'])
      ? response.headers['set-cookie'].join('; ')
      : String(response.headers['set-cookie'] ?? '');
    expect(setCookie).toContain('access_token=');
    expect(setCookie).toContain('refresh_token=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toMatch(/path=\/|Path=\//i);
  });

  it('credenciales inválidas → 401 "Credenciales inválidas" (FR-01-AC-03)', async () => {
    await seedAccount('login-bad@correo.com', 'Pass1234!');
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'login-bad@correo.com', password: 'otra-clave' });
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).toContain('Credenciales inválidas');
  });

  it('cuenta Inactive con credenciales válidas → 401 con mensaje claro (FR-01-AC-02, CV-13)', async () => {
    await seedAccount('login-inactive@correo.com', 'Pass1234!', { status: 'Inactive' });
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'login-inactive@correo.com', password: 'Pass1234!' });
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).toContain('La cuenta se encuentra inactiva');
  });

  it('refresh rota el refresh_token y re-emite access_token (FAC-05, CV-06)', async () => {
    await seedAccount('login-refresh@correo.com', 'Pass1234!');
    const login = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'login-refresh@correo.com', password: 'Pass1234!' });
    expect(login.status).toBe(200);
    const oldRefresh = (login.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('refresh_token='));

    const refreshed = await request(baseUrl)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader(login.headers['set-cookie']));
    expect(refreshed.status).toBe(200);
    const newRefresh = (refreshed.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('refresh_token='));
    expect(newRefresh).toBeDefined();
    // Rotación: el nuevo refresh_token difiere del anterior (CV-06)
    expect(newRefresh!.split(';')[0]).not.toBe(oldRefresh!.split(';')[0]);
  });

  it('logout borra ambas cookies (FAC-06)', async () => {
    await seedAccount('login-logout@correo.com', 'Pass1234!');
    const login = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'login-logout@correo.com', password: 'Pass1234!' });
    expect(login.status).toBe(200);

    const logout = await request(baseUrl)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookieHeader(login.headers['set-cookie']));
    expect(logout.status).toBe(200);
    const setCookie = Array.isArray(logout.headers['set-cookie'])
      ? logout.headers['set-cookie'].join('; ')
      : String(logout.headers['set-cookie'] ?? '');
    expect(setCookie).toContain('access_token=;');
    expect(setCookie).toContain('refresh_token=;');
  });

  it('cabecera x-simulated-roles presente → ignorada (CV-17 retirada)', async () => {
    const response = await request(baseUrl)
      .get('/api/v1/auth/session')
      .set('x-simulated-roles', 'Admin');
    // La cabecera ya no forma parte del contrato: sin sesión JWT → 401
    expect(response.status).toBe(401);
  });
});

function cookieHeader(setCookie: unknown): string {
  const cookies = Array.isArray(setCookie) ? setCookie : [String(setCookie ?? '')];
  return cookies
    .map((c) => c.split(';')[0])
    .filter((c) => c.startsWith('access_token=') || c.startsWith('refresh_token='))
    .join('; ');
}
