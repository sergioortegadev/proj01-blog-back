/**
 * backend/src/main.ts — bootstrap NestJS (US-08-02-BE).
 * Prefijo global único /api/v1 (CV-01, ADR-006), ValidationPipe global (CV-08),
 * helmet (CV-10f), filtro de excepciones global (CV-09).
 */
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Reflector } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

async function bootstrap(): Promise<void> {
  // Validación de arranque JWT_SECRET (CV-04, CV-07, REC-03): fallo claro si
  // falta o es < 32 chars; nunca en logs (CV-16). Fail-closed: refuse to start.
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    console.error(
      '[backend] JWT_SECRET no está definida o tiene menos de 32 caracteres (CV-04); la aplicación no puede arrancar',
    );
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Cabeceras de seguridad (CV-10f, ADR-008)
  app.use(helmet());

  // cookie-parser: lectura de cookies HTTP-only por las estrategias passport-jwt (CV-07)
  app.use(cookieParser());

  // Prefijo global único (CV-01, ADR-006): única ruta API
  app.setGlobalPrefix('api/v1');

  // Guards globales (US-01-01-BE, ADR-007): autenticación JWT (request.user,
  // claims CV-15) y luego autorización por jerarquía LIT-01 (NFR-05, SEC-04)
  const reflector = app.get(Reflector);
  app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));

  // ValidationPipe global estricto (CV-08, ADR-008)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Filtro de excepciones global: RFC 7807-style en español, sin detalles internos (CV-09, SEC-06)
  app.useGlobalFilters(new HttpExceptionFilter());

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`[backend] API escuchando en el puerto ${port} bajo /api/v1 (CV-01)`);
}

void bootstrap();
