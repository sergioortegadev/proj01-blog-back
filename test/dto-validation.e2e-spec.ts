/**
 * backend/test/dto-validation.e2e-spec.ts
 * US-08-03-AC-03 (CV-08, CV-08b, CV-09) actualizado a JWT real (REC-05,
 * US-01-01-BE): payload inválido → 400 con errores tipados en español, sin
 * detalles internos. La sesión se establece con JWT real (cookies HTTP-only).
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

describe('Validación DTO estricta (US-08-03-AC-03, CV-08, CV-09)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-dto';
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

  it('payload con campo ausente → 400 con errores tipados en español (CV-08b)', async () => {
    await seedAccount('dto-admin@correo.com', 'Pass1234!');
    const cookie = await loginAndGetCookieHeader('dto-admin@correo.com', 'Pass1234!');
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .send({});
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toMatch(/titulo|title|Solicitud/i);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('payload con tipo incorrecto → 400 (CV-08)', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 12345, password: 'Pass1234!' });
    expect(response.status).toBe(400);
  });

  it('payload con email malformado → 400', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'no-es-un-email', password: 'Pass1234!' });
    expect(response.status).toBe(400);
  });

  it('campo no permitido (forbidNonWhitelisted) → 400 (CV-08)', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'dto@correo.com', password: 'Pass1234!', extra: 'no permitido' });
    expect(response.status).toBe(400);
  });

  it('payload válido → 200 (login, US-08-03-AC-03)', async () => {
    await seedAccount('dto-valid@correo.com', 'Pass1234!');
    const response = await request(baseUrl)
      .post('/api/v1/auth/login')
      .send({ email: 'dto-valid@correo.com', password: 'Pass1234!' });
    expect([200, 201]).toContain(response.status);
    expect(response.body).toMatchObject({ email: 'dto-valid@correo.com' });
  });
});
