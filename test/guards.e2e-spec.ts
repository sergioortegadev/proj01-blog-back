/**
 * backend/test/guards.e2e-spec.ts
 * US-08-02-AC-03, US-08-03-AC-01/02 actualizado a JWT real (REC-05,
 * US-01-01-BE): 401 sin sesión, 200 con sesión válida (cookies HTTP-only),
 * cabecera simulada ignorada (CV-17), cabeceras helmet presentes.
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

describe('Guards con JWT real (US-01-01-BE, SEC-01, SEC-04)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-guards';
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

  async function seedAccount(email: string, password: string): Promise<void> {
    const mongoose = await import('mongoose');
    const argon2 = await import('argon2');
    const conn = await mongoose.default
      .createConnection(process.env.MONGODB_URI as string, {
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();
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
          role: 'Admin',
          status: 'Active',
          isActive: true,
        },
      },
      { upsert: true },
    );
    await conn.close();
  }

  async function loginAndGetCookieHeader(
    email: string,
    password: string,
  ): Promise<string> {
    const login = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email, password });
    expect(login.status).toBe(200);
    const setCookie = login.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [String(setCookie ?? '')];
    return cookies
      .map((c) => c.split(';')[0])
      .filter((c) => c.startsWith('access_token=') || c.startsWith('refresh_token='))
      .join('; ');
  }

  it('sin sesión → 401 (US-08-02-AC-03, SEC-01)', async () => {
    const response = await request(baseUrl).get('/api/v1/auth/session');
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('cabecera x-simulated-roles con rol desconocido → ignorada, 401 (CV-17 retirada)', async () => {
    const response = await request(baseUrl)
      .get('/api/v1/auth/session')
      .set('x-simulated-roles', 'SuperAdmin');
    expect(response.status).toBe(401);
  });

  it('sesión JWT con rol suficiente → 200 (US-08-03-AC-01)', async () => {
    await seedAccount('guards-admin@correo.com', 'Pass1234!');
    const cookie = await loginAndGetCookieHeader(
      'guards-admin@correo.com',
      'Pass1234!',
    );
    const response = await request(baseUrl)
      .get('/api/v1/auth/session')
      .set('Cookie', cookie);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ role: 'Admin' });
  });

  it('cabeceras helmet presentes (CV-10f)', async () => {
    await seedAccount('guards-helmet@correo.com', 'Pass1234!');
    const cookie = await loginAndGetCookieHeader(
      'guards-helmet@correo.com',
      'Pass1234!',
    );
    const response = await request(baseUrl)
      .get('/api/v1/auth/session')
      .set('Cookie', cookie);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
  });
});
