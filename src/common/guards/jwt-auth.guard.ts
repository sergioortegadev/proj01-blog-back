/**
 * backend/src/common/guards/jwt-auth.guard.ts
 * Guard global de autenticación JWT (US-01-01-BE, ADR-007): ejecuta la
 * estrategia 'jwt' (passport-jwt) y alimenta request.user con los claims
 * CV-15. Omite las rutas @Public (REQ-SEC-03). Se registra ANTES de
 * RolesGuard (autenticación → autorización). Fail-closed (SEC-01).
 */
import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.get<boolean>(
      IS_PUBLIC_KEY,
      context.getHandler(),
    );
    if (isPublic) {
      return true;
    }
    return super.canActivate(context);
  }
}
