/**
 * backend/src/common/guards/roles.guard.ts
 * RolesGuard global (ADR-008, NFR-05): denegación antes de la lógica de
 * negocio (BR-01). Jerarquía LIT-01 inclusiva (CV-02): rol superior hereda
 * permisos de inferiores. Fail-closed (SEC-01/SEC-04): sin roles requeridos
 * en la ruta → denegación por defecto; sin credenciales válidas → 401;
 * rol insuficiente → 403.
 *
 * JWT real (US-01-01-BE, ADR-007): la identidad llega en request.user vía
 * passport-jwt (claims CV-15: sub, role, status — OQ-3032e230). La cabecera
 * simulada x-simulated-roles (CV-14b) fue retirada (CV-17, SLICE-AC-02).
 */
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ROLES_KEY } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLE_LEVELS, type Role } from '../roles.constants';

interface RequestWithUser {
  user?: { id: string; role: Role; status: string };
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: import('@nestjs/common').ExecutionContext): boolean {
    // @Public explícito → ruta pública (REQ-SEC-03, ADR-008)
    const isPublic = this.reflector.get<boolean>(
      IS_PUBLIC_KEY,
      context.getHandler(),
    );
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();

    const requiredRoles = this.reflector.get<Role[]>(
      ROLES_KEY,
      context.getHandler(),
    );

    // Fail-closed: ruta sin metadata @Roles → denegación por defecto (SEC-04)
    if (!requiredRoles || requiredRoles.length === 0) return false;

    // request.user lo alimenta la estrategia passport-jwt (claims CV-15)
    const user = request.user;
    if (!user) {
      // Sin credenciales válidas → 401 (SEC-01, CV-18)
      throw new UnauthorizedException('No autenticado');
    }

    // Jerarquía inclusiva CV-02: el rol del usuario satisface el requisito si
    // su nivel es >= al nivel del rol requerido
    const granted = requiredRoles.some((required) =>
      this.satisfiesHierarchy([user.role], [required]),
    );

    if (!granted) {
      // Rol insuficiente → 403 (CV-09b)
      throw new ForbiddenException('Acceso denegado');
    }

    return true;
  }

  /** Jerarquía inclusiva: true si algún rol de usuario satisface algún rol requerido. */
  satisfiesHierarchy(userRoles: string[], requiredRoles: string[]): boolean {
    return requiredRoles.some((required) =>
      userRoles.some(
        (userRole) =>
          ROLE_LEVELS[userRole as Role] !== undefined &&
          ROLE_LEVELS[userRole as Role] >= ROLE_LEVELS[required as Role],
      ),
    );
  }
}
