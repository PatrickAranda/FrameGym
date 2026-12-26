import { SetMetadata } from '@nestjs/common';

/** Roles que reconoce el backend. `coach` y `entrenador` cuentan como staff. */
export type AccessRole = 'admin' | 'staff';

export type OwnerSource = { in: 'params' | 'body'; field: string };

export const IS_PUBLIC_KEY = 'access:public';
export const ROLES_KEY = 'access:roles';
export const OWNER_KEY = 'access:owner';

/** La ruta no exige sesión. Úsalo solo en lecturas sin datos personales. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Exige que el usuario tenga uno de estos roles en `users/{uid}`. */
export const Roles = (...roles: AccessRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * El uid de `:field` debe ser el de la sesión. Los administradores pueden
 * operar sobre cualquier usuario.
 */
export const OwnerParam = (field: string) =>
  SetMetadata(OWNER_KEY, { in: 'params', field } satisfies OwnerSource);

/** Igual que `OwnerParam`, pero lee el uid desde el cuerpo de la petición. */
export const OwnerBody = (field: string) =>
  SetMetadata(OWNER_KEY, { in: 'body', field } satisfies OwnerSource);
