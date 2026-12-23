/**
 * backend/src/common/decorators/roles.decorator.ts
 * Decorador @Roles por ruta (ADR-008, NFR-05).
 */
import { SetMetadata } from '@nestjs/common';

import { ROLE_HIERARCHY, type Role } from '../roles.constants';

export const ROLES_KEY = 'required_roles';

/**
 * Fija la metadata de roles requeridos en la ruta.
 * Valores válidos: roles de CV-14c (Reader, Author, Editor, Admin).
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// Re-export para uso del guard
export { ROLE_HIERARCHY };
