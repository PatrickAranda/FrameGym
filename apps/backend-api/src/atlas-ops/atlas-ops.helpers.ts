// Funciones puras que usa Atlas de operaciones (admin y staff).
// Están separadas del servicio para poder probarlas sin Firestore.

export type OpsRole = 'admin' | 'staff';

/** Normaliza el rol guardado en `users` al de las vistas de operaciones. */
export function resolveOpsRole(rawRole: unknown): OpsRole | null {
  const r = String(rawRole || '')
    .toLowerCase()
    .trim();
  if (r === 'admin' || r === 'administrador') return 'admin';
  if (r === 'staff' || r === 'coach' || r === 'entrenador') return 'staff';
  return null;
}

/** Convierte las distintas formas de fecha de Firestore a Date. */
export function toDate(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  if (typeof raw?.toDate === 'function') return raw.toDate();
  if (typeof raw?._seconds === 'number') return new Date(raw._seconds * 1000);
  if (typeof raw === 'string') {
    const s = raw.trim();
    // 'YYYY-MM-DD' se interpreta como fin del día local (así lo guarda membresía).
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T23:59:59`);
    // 'DD-MM-YYYY' o 'DD/MM/YYYY' (formato es-CL).
    const cl = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (cl)
      return new Date(
        `${cl[3]}-${cl[2].padStart(2, '0')}-${cl[1].padStart(2, '0')}T23:59:59`,
      );
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'number') return new Date(raw);
  return null;
}

/** Días enteros desde `now` hasta `date` (negativo si ya pasó). */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.ceil((date.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

export function hasActivePlan(planName: unknown): boolean {
  const p = String(planName || '')
    .toUpperCase()
    .trim();
  return p !== '' && p !== 'SIN PLAN ACTIVO' && p !== 'NINGUNO';
}

export function displayName(d: any, fallback = 'Socio FrameGym'): string {
  const nombre =
    d?.nombre || d?.profile?.nombre || d?.personalizacion?.nombre || '';
  const apellido =
    d?.apellido || d?.profile?.apellido || d?.personalizacion?.apellido || '';
  const full = `${nombre} ${apellido}`.trim();
  if (full) return full;
  if (d?.username) return String(d.username);
  if (d?.email) return String(d.email).split('@')[0];
  return fallback;
}

/** Fecha local en formato YYYY-MM-DD (las clases se guardan así). */
export function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

export const ADMIN_SECTIONS = [
  'resumen',
  'socios',
  'vencimientos',
  'maquinas',
  'soporte',
  'clases',
  'anuncios',
] as const;

export const STAFF_SECTIONS = [
  'resumen',
  'agenda',
  'asistencia',
  'alumnos',
  'solicitudes',
  'maquinas',
] as const;

/** Filtra las secciones pedidas a las que el rol puede leer. */
export function allowedSections(
  role: OpsRole,
  raw: string | undefined,
): string[] {
  const allowed: readonly string[] =
    role === 'admin' ? ADMIN_SECTIONS : STAFF_SECTIONS;
  const asked = String(raw || 'resumen')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const out = asked.filter((s) => allowed.includes(s));
  return out.length > 0 ? Array.from(new Set(out)) : ['resumen'];
}
