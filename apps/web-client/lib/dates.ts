/**
 * Fecha local en formato YYYY-MM-DD.
 * No usar toISOString() para esto: convierte a UTC y, en Chile, después de las
 * 21:00 devuelve el día siguiente.
 */
export function toLocalIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** true si la fecha YYYY-MM-DD es anterior a hoy (hora local). */
export function isPastIsoDate(iso: string | undefined | null): boolean {
  return Boolean(iso) && String(iso) < toLocalIso();
}
