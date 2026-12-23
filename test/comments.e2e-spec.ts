/**
 * backend/test/comments.e2e-spec.ts
 * E2E (US-05-01-BE, US-05-02-BE, US-05-03-BE): TC-BE-LIKE-03, TC-BE-FAV-03,
 * TC-BE-COM-03 — sin sesión → 401 fail-closed en 100% de rutas de
 * interacción (SEC-01, CV-09, NFR-05). Arranque NestFactory directo (NestJS
 * 12 ESM — @nestjs/testing no cargable desde Jest CJS). Patrón:
 * test/guards.e2e-spec.ts.
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

describe('Interacciones fail-closed sin sesión (US-05-01/02/03-AC-03, SEC-01)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/blog-e2e-comments';
    process.env.JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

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

  it('TC-BE-LIKE-03: POST /api/v1/articles/:id/likes sin sesión → 401 (SEC-01, CV-09)', async () => {
    const response = await request(baseUrl).post(
      '/api/v1/articles/507f1f77bcf86cd799439011/likes',
    );
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).not.toMatch(/stack/i);
  });

  it('TC-BE-LIKE-03b: DELETE /api/v1/articles/:id/likes sin sesión → 401 (SEC-01)', async () => {
    const response = await request(baseUrl).delete(
      '/api/v1/articles/507f1f77bcf86cd799439011/likes',
    );
    expect(response.status).toBe(401);
  });

  it('TC-BE-FAV-03: POST /api/v1/favorites sin sesión → 401 (SEC-01, CV-09)', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/favorites')
      .send({ articleId: '507f1f77bcf86cd799439011' });
    expect(response.status).toBe(401);
  });

  it('TC-BE-FAV-03b: GET /api/v1/favorites sin sesión → 401 (SEC-01)', async () => {
    const response = await request(baseUrl).get('/api/v1/favorites');
    expect(response.status).toBe(401);
  });

  it('TC-BE-FAV-03c: DELETE /api/v1/favorites/:articleId sin sesión → 401 (SEC-01)', async () => {
    const response = await request(baseUrl).delete(
      '/api/v1/favorites/507f1f77bcf86cd799439011',
    );
    expect(response.status).toBe(401);
  });

  it('TC-BE-COM-03: POST /api/v1/comments sin sesión → 401 (SEC-01, CV-09)', async () => {
    const response = await request(baseUrl)
      .post('/api/v1/comments')
      .send({ articleId: '507f1f77bcf86cd799439011', content: 'Hola' });
    expect(response.status).toBe(401);
  });

  it('TC-BE-COM-03b: GET /api/v1/articles/:id/comments sin sesión → 401 (SEC-01)', async () => {
    const response = await request(baseUrl).get(
      '/api/v1/articles/507f1f77bcf86cd799439011/comments',
    );
    expect(response.status).toBe(401);
  });
});
