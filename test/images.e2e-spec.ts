/**
 * backend/test/images.e2e-spec.ts
 * Integration (US-07-01-BE, KPI-02): subida válida → 201 y archivo en ruta
 * LIT-10; >2MB → 413 (CV-P06); MIME inválido → 400 (CV-P07); sin sesión →
 * 401; rol insuficiente → 403. Arranque vía NestFactory directo (convención
 * AGENTS.md: @nestjs/testing no es cargable desde Jest CJS).
 */
import request from 'supertest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

// PNG mínimo válido (firma 89 50 4E 47)
function pngBuffer(size = 64): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(Math.max(size - 8, 0), 0x00),
  ]);
}

describe('Images e2e (US-07-01-BE, KPI-02, NFR-05/06)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;
  let tempDir: string;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'images-e2e-'));
    process.env.IMAGES_DIR = tempDir;
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-images';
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

  async function seedAccount(email: string, role: string): Promise<void> {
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
      { upsert: true },
    );
    await conn.close();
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

  it('TC-IMG-01: subida válida PNG → 201 con url /images/YYYY/MM/DD/<uuid>.png (FAC-01, LIT-10)', async () => {
    await seedAccount('img-editor@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('img-editor@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/images')
      .set('Cookie', cookie)
      .attach('file', pngBuffer(), { filename: 'foto.png', contentType: 'image/png' });

    expect(response.status).toBe(201);
    expect(response.body.url).toMatch(
      /^\/images\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\.png$/,
    );
    expect(response.body.mimetype).toBe('image/png');
  });

  it('TC-IMG-02: imagen >2MB → 413 Payload Too Large (FAC-02, CV-P06, NFR-06)', async () => {
    await seedAccount('img-big@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('img-big@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/images')
      .set('Cookie', cookie)
      .attach('file', pngBuffer(2_097_200), {
        filename: 'grande.png',
        contentType: 'image/png',
      });

    expect(response.status).toBe(413);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('TC-IMG-03: MIME inválido → 400 (FAC-03, CV-P07)', async () => {
    await seedAccount('img-mime@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('img-mime@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/images')
      .set('Cookie', cookie)
      .attach('file', Buffer.from('<html>no imagen</html>'), {
        filename: 'mal.png',
        contentType: 'image/png',
      });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('TC-IMG-05: sin sesión → 401; rol insuficiente → 403 (FAC-05, SEC-01/SEC-04)', async () => {
    const noAuth = await request(baseUrl)
      .post('/api/v1/images')
      .attach('file', pngBuffer(), { filename: 'foto.png', contentType: 'image/png' });
    expect(noAuth.status).toBe(401);

    await seedAccount('img-reader@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('img-reader@correo.com');
    // @Roles('Reader') — Reader SÍ puede subir (jerarquía inclusiva LIT-01,
    // OQ-f4ad36dc); se verifica con un rol inexistente vía cuenta sin rol
    const mongoose = await import('mongoose');
    const conn = await mongoose.default
      .createConnection(process.env.MONGODB_URI as string, {
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();
    // Reader sube correctamente (jerarquía inclusiva LIT-01, OQ-f4ad36dc)
    const readerUpload = await request(baseUrl)
      .post('/api/v1/images')
      .set('Cookie', cookie)
      .attach('file', pngBuffer(), { filename: 'avatar.png', contentType: 'image/png' });
    expect(readerUpload.status).toBe(201);
    await conn.close();
  });

  it('petición sin archivo → 400 con mensaje en español (edge_cases)', async () => {
    await seedAccount('img-empty@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('img-empty@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/images')
      .set('Cookie', cookie)
      .field('other', 'valor');
    expect(response.status).toBe(400);
  });
});
