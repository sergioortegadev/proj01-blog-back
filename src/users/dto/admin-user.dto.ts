/**
 * backend/src/users/dto/admin-user.dto.ts
 * DTOs de administración de usuarios (US-02-01-BE, CV-12): ListUsersQueryDto
 * (búsqueda + filtro por rol/estado + paginación CV-07), UpdateUserRoleDto
 * (role ∈ LIT-01) y UpdateUserStatusDto (status ∈ LIT-02). class-validator
 * estricto (ValidationPipe global whitelist + forbidNonWhitelisted, SEC-09).
 * Patrón: backend/src/users/dto/register.dto.ts.
 */
import { IsIn, IsNumberString, IsOptional, IsString } from 'class-validator';

/** Jerarquía LIT-01 (CV-02) — fuente única: roles.constants.ts. */
const ROLES = ['Reader', 'Author', 'Editor', 'Admin'] as const;

/** Estados de cuenta LIT-02 (CV-03). */
const STATUSES = ['Active', 'Inactive'] as const;

export class ListUsersQueryDto {
  /** Búsqueda por email (regex case-insensitive, escapado en el servicio). */
  @IsOptional()
  @IsString({ message: 'El parámetro search debe ser una cadena de texto' })
  search?: string;

  /** Filtro exacto por rol (LIT-01). */
  @IsOptional()
  @IsIn(ROLES as unknown as string[], {
    message: 'El rol debe ser Reader, Author, Editor o Admin',
  })
  role?: string;

  /** Filtro exacto por estado (LIT-02). */
  @IsOptional()
  @IsIn(STATUSES as unknown as string[], {
    message: 'El estado debe ser Active o Inactive',
  })
  status?: string;

  /** Página (CV-07: default 1). */
  @IsOptional()
  @IsNumberString({}, { message: 'El parámetro page debe ser numérico' })
  page?: string;

  /** Tamaño de página (CV-07/CV-18: default 10, máximo 100). */
  @IsOptional()
  @IsNumberString({ no_symbols: true }, { message: 'El parámetro limit debe ser numérico' })
  limit?: string;
}

export class UpdateUserRoleDto {
  /** Nuevo rol (LIT-01); fuera del enum → 400 por ValidationPipe (SEC-09). */
  @IsIn(ROLES as unknown as string[], {
    message: 'El rol debe ser Reader, Author, Editor o Admin',
  })
  role!: string;
}

export class UpdateUserStatusDto {
  /** Nuevo estado (LIT-02); fuera del enum → 400 por ValidationPipe (SEC-09). */
  @IsIn(STATUSES as unknown as string[], {
    message: 'El estado debe ser Active o Inactive',
  })
  status!: 'Active' | 'Inactive';
}
