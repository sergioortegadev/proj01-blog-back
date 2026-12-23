/**
 * backend/src/common/roles.constants.ts
 * Fuente única de la jerarquía de roles LIT-01 (CV-02, CV-14c).
 * Jerarquía inclusiva: el rol superior hereda los permisos de los inferiores.
 */
export const ROLE_HIERARCHY = ['Reader', 'Author', 'Editor', 'Admin'] as const;

export type Role = (typeof ROLE_HIERARCHY)[number];

export const ROLE_LEVELS: Record<Role, number> = {
  Reader: 1,
  Author: 2,
  Editor: 3,
  Admin: 4,
};
