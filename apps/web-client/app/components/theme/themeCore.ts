export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'fg_theme';
export const THEME_EVENT = 'fg-theme-change';

export function getStoredTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

export function getPreferredTheme(): Theme {
  const stored = getStoredTheme();
  if (stored) return stored;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

/** Aplica el tema en <html>. Todas las vistas (socio, admin y staff) lo respetan. */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export type Area = 'admin' | 'staff';

/** Zona de la app según la ruta: admin y staff usan el tema "serio" (ver app/admin/area-serio.css). */
export function getArea(pathname: string | null | undefined): Area | null {
  if (!pathname) return null;
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  if (pathname === '/staff' || pathname.startsWith('/staff/')) return 'staff';
  return null;
}

/** Marca <html data-area> para que admin y staff tomen su paleta propia. */
export function applyArea(area: Area | null) {
  const root = document.documentElement;
  if (area) root.dataset.area = area;
  else delete root.dataset.area;
}

/**
 * Script en línea que corre antes del primer pintado para evitar el
 * "flash" de tema incorrecto. Mantener en sincronía con las funciones de arriba.
 */
export const themeInitScript = `(function(){try{var k='${THEME_STORAGE_KEY}';var t=localStorage.getItem(k);if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='dark';}try{var p=location.pathname;if(/^\\/(admin|staff)(\\/|$)/.test(p)){document.documentElement.dataset.area=p.split('/')[1];}}catch(e){}})();`;
