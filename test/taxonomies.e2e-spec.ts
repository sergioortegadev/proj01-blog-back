/**
 * backend/test/taxonomies.e2e-spec.ts
 * Integration (US-04-01-BE): CRUD feliz como Editor; creación como Reader →
 * 403; sin sesión → 401; slug duplicado → 409; soft delete y reutilización
 * de slug (OQ-9b776452). Arranque vía NestFactory directo (AGENTS.md).
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

const JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

describe('Taxonomies e2e (US-04-01-BE, CV-P08, CV-P11)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-taxonomies';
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

    // Limpieza de colecciones de taxonomías (idempotencia entre runs)
    const mongoose = await import('mongoose');
    const conn = await mongoose.default
      .createConnection(process.env.MONGODB_URI as string, {
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();
    await conn.collection('categories').deleteMany({});
    await conn.collection('tags').deleteMany({});
    await conn.close();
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

  it('TC-TAX-01: CRUD feliz de categoría como Editor → 201/200 (FAC-06)', async () => {
    await seedAccount('tax-editor@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('tax-editor@correo.com');

    const created = await request(baseUrl)
      .post('/api/v1/taxonomies/categories')
      .set('Cookie', cookie)
      .send({ name: 'Tecnología', slug: 'tecnologia', description: 'Artículos técnicos' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: 'Tecnología',
      slug: 'tecnologia',
      isActive: true,
    });
    const categoryId = created.body.id;

    const list = await request(baseUrl)
      .get('/api/v1/taxonomies/categories')
      .set('Cookie', cookie);
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body)).toBe(true);

    const updated = await request(baseUrl)
      .patch(`/api/v1/taxonomies/categories/${categoryId}`)
      .set('Cookie', cookie)
      .send({ description: 'Actualizada' });
    expect(updated.status).toBe(200);
    expect(updated.body.description).toBe('Actualizada');

    const deleted = await request(baseUrl)
      .delete(`/api/v1/taxonomies/categories/${categoryId}`)
      .set('Cookie', cookie);
    expect(deleted.status).toBe(200);
  });

  it('TC-TAX-02: slug duplicado activo → 409 (FAC-07, CV-P11)', async () => {
    await seedAccount('tax-dup@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('tax-dup@correo.com');

    const first = await request(baseUrl)
      .post('/api/v1/taxonomies/tags')
      .set('Cookie', cookie)
      .send({ name: 'Node', slug: 'node' });
    expect(first.status).toBe(201);

    const duplicate = await request(baseUrl)
      .post('/api/v1/taxonomies/tags')
      .set('Cookie', cookie)
      .send({ name: 'NodeJS', slug: 'node' });
    expect(duplicate.status).toBe(409);
  });

  it('TC-TAX-03: slug de taxonomía desactivada reutilizable (OQ-9b776452, CV-P11)', async () => {
    await seedAccount('tax-reuse@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('tax-reuse@correo.com');

    const created = await request(baseUrl)
      .post('/api/v1/taxonomies/tags')
      .set('Cookie', cookie)
      .send({ name: 'Web', slug: 'web' });
    expect(created.status).toBe(201);
    const tagId = created.body.id;

    // Soft delete → slug liberado (índice único parcial)
    await request(baseUrl)
      .delete(`/api/v1/taxonomies/tags/${tagId}`)
      .set('Cookie', cookie);

    const recreated = await request(baseUrl)
      .post('/api/v1/taxonomies/tags')
      .set('Cookie', cookie)
      .send({ name: 'Web 2', slug: 'web' });
    expect(recreated.status).toBe(201);
  });

  it('FAC-08: creación como Reader → 403 (US-04-01-AC-03, SEC-04)', async () => {
    await seedAccount('tax-reader@correo.com', 'Reader');
    const cookie = await loginAndGetCookieHeader('tax-reader@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/taxonomies/categories')
      .set('Cookie', cookie)
      .send({ name: 'X', slug: 'x' });
    expect(response.status).toBe(403);
  });

  it('sin sesión → 401 (SEC-01, fail-closed)', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/taxonomies/categories')
      .send({ name: 'X', slug: 'x' });
    expect(response.status).toBe(401);
  });

  it('campos inválidos → 400 (ValidationPipe global, CV-08)', async () => {
    await seedAccount('tax-invalid@correo.com', 'Editor');
    const cookie = await loginAndGetCookieHeader('tax-invalid@correo.com');

    const response = await request(baseUrl)
      .post('/api/v1/taxonomies/categories')
      .set('Cookie', cookie)
      .send({ name: 'X', slug: 'Slug Inválido!' });
    expect(response.status).toBe(400);
  });
});
