/**
 * backend/src/common/decorators/public.decorator.ts
 * Decorador @Public (ADR-008, REQ-SEC-03): marca rutas públicas explícitas.
 * RolesGuard omite la verificación para rutas con esta metadata (IS_PUBLIC_KEY).
 * Cambio atómico con RolesGuard (REC-02): ninguna ruta queda desprotegida.
 */
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'is_public';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
