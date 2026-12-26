/**
 * Reglas de acceso del socio (sin React): qué secciones se bloquean sin
 * membresía y cuándo una membresía cuenta como activa.
 */

/** Secciones que solo se abren con una membresía activa. */
export const LOCKED_SECTION_PREFIXES = [
  '/clases',
  '/tienda',
  '/progreso',
  '/rutinas',
  '/comunidad',
  '/wikimuscle',
  '/atlas-muscular',
  '/calculadora-imc',
  '/calculadora-calorias',
  '/nutri-guia',
] as const;

/** Vistas de socio donde puede correr el tour de bienvenida. */
export const SOCIO_PATH_PREFIXES = [
  '/dashboard',
  '/membresia',
  '/mi-cuenta',
  '/soporte',
  ...LOCKED_SECTION_PREFIXES,
] as const;

const matches = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export function isLockedSection(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return LOCKED_SECTION_PREFIXES.some((p) => matches(pathname, p));
}

export function isSocioPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return SOCIO_PATH_PREFIXES.some((p) => matches(pathname, p));
}

export const NO_PLAN = 'SIN PLAN ACTIVO';

/**
 * Misma regla que /membresia: hay plan asignado y no está vencido.
 * `vencimiento` viene como 'YYYY-MM-DD' (o '---' cuando no hay plan).
 */
export function isMembershipActive(
  planName: unknown,
  vencimiento: unknown,
  now: Date = new Date(),
): boolean {
  const plan = typeof planName === 'string' ? planName.trim() : '';
  if (!plan || plan.toUpperCase() === NO_PLAN) return false;

  const venc = typeof vencimiento === 'string' ? vencimiento.trim() : '';
  if (!venc || venc === '---') return true;

  const expiry = new Date(`${venc}T23:59:59`);
  if (Number.isNaN(expiry.getTime())) return true;
  return expiry.getTime() > now.getTime();
}

const STAFF_ROLES = new Set(['staff', 'coach', 'entrenador', 'admin', 'administrador']);

export function isStaffRole(role: unknown): boolean {
  return STAFF_ROLES.has(String(role || '').toLowerCase().trim());
}

export const tourDoneStorageKey = (uid: string) => `fg_tour_socio_done_${uid}`;
export const tourStepStorageKey = (uid: string) => `fg_tour_socio_step_${uid}`;
