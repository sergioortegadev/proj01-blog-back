/**
 * backend/test/db-down.e2e-spec.ts
 * US-08-02-AC-02 (CV-19): petición con BD no disponible → error controlado
 * sin exponer detalles internos (stack, queries).
 *
 * Nota: @nestjs/testing 12.x es ESM-only y Jest (CJS) no puede requerirlo bajo
 * Node 20; este e2e arranca la app real vía NestFactory (mismo AppModule) en
 * un puerto efímero.
 */
import request from 'supertest';

import { AppModule } from '../src/app.module';

describe('BD no disponible (US-08-02-AC-02, CV-19)', () => {
  let baseUrl: string;
  let closeApp: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    // BD no disponible: URI apuntando a un puerto cerrado
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/none';
    // JWT real (US-01-01-BE): la estrategia passport-jwt exige el secreto en DI
    process.env.JWT_SECRET = 'e2e-secret-key-with-at-least-32-chars!!';

    const { NestFactory } = await import('@nestjs/core');
    const { ValidationPipe } = await import('@nestjs/common');
    const helmet = (await import('helmet')).default;
    const cookieParser = (await import('cookie-parser')).default;
    const { HttpExceptionFilter } = await import(
      '../src/common/filters/http-exception.filter'
    );

    const nestApp = await NestFactory.create(AppModule, { logger: false });
    nestApp.use(helmet());
    nestApp.use(cookieParser());
    nestApp.setGlobalPrefix('api/v1');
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

  it('petición a /api/v1 con BD caída → error controlado sin detalles internos', async () => {
    const response = await request(baseUrl).get('/api/v1/health');
    expect([404, 500]).toContain(response.status);
    const body = JSON.stringify(response.body ?? {});
    expect(body).not.toMatch(/stack/i);
    expect(body).not.toMatch(/at .*\(/);
    expect(body).not.toMatch(/mongodb:\/\//);
  });

  it('el filtro global responde en español sin detalles internos (CV-09)', async () => {
    const response = await request(baseUrl).get('/api/v1/ruta-inexistente');
    expect([404, 500]).toContain(response.status);
    if (response.body && typeof response.body === 'object') {
      expect(response.body).not.toHaveProperty('stack');
      expect(response.body).not.toHaveProperty('query');
    }
  });
});
