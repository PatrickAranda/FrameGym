'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { applyTheme, getPreferredTheme, THEME_EVENT, THEME_STORAGE_KEY, type Theme } from './themeCore';

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyTheme(getPreferredTheme());
      cb();
    }
  };
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

const getSnapshot = (): Theme => getPreferredTheme();
const getServerSnapshot = (): Theme => 'dark';

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  /** Cambia el tema. Si se pasa el origen (botón), anima un revelado circular desde ahí. */
  const setTheme = useCallback((next: Theme, origin?: { x: number; y: number }) => {
    const root = document.documentElement;
    const commit = () => {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        /* modo privado: solo se aplica en esta sesión */
      }
      applyTheme(next);
      window.dispatchEvent(new Event(THEME_EVENT));
    };

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const doc = document as ViewTransitionDoc;

    if (!reduceMotion && doc.startViewTransition && origin) {
      const r = Math.hypot(
        Math.max(origin.x, window.innerWidth - origin.x),
        Math.max(origin.y, window.innerHeight - origin.y),
      );
      root.style.setProperty('--fg-vt-x', `${origin.x}px`);
      root.style.setProperty('--fg-vt-y', `${origin.y}px`);
      root.style.setProperty('--fg-vt-r', `${r}px`);
      doc.startViewTransition(commit);
      return;
    }

    if (!reduceMotion) {
      root.classList.add('fg-theme-switching');
      window.setTimeout(() => root.classList.remove('fg-theme-switching'), 400);
    }
    commit();
  }, []);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => setTheme(theme === 'dark' ? 'light' : 'dark', origin),
    [setTheme, theme],
  );

  return { theme, setTheme, toggleTheme };
}
