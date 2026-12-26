'use client';

import { useId, type MouseEvent } from 'react';
import { useTheme } from './useTheme';
import styles from './ThemeToggle.module.css';

type Props = {
  className?: string;
  /** "floating": botón fijo en una esquina (login, registro, formularios). */
  variant?: 'inline' | 'floating';
};

export default function ThemeToggle({ className = '', variant = 'inline' }: Props) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const maskId = `fg-moon-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label={isLight ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
      title={isLight ? 'Tema oscuro' : 'Tema claro'}
      onClick={onClick}
      className={`${styles.toggle} ${isLight ? styles.isLight : ''} ${
        variant === 'floating' ? styles.floating : ''
      } ${className}`}
      suppressHydrationWarning
    >
      <span className={styles.track} aria-hidden>
        <span className={styles.stars}>
          <i />
          <i />
          <i />
        </span>
        <span className={styles.thumb}>
          <svg viewBox="0 0 24 24" className={styles.icon}>
            <mask id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="white" />
              <circle className={styles.moonCut} cx="17" cy="7" r="6" fill="black" />
            </mask>
            <circle className={styles.core} cx="12" cy="12" r="6" mask={`url(#${maskId})`} />
            <g className={styles.rays}>
              <line x1="12" y1="1.5" x2="12" y2="3.5" />
              <line x1="12" y1="20.5" x2="12" y2="22.5" />
              <line x1="1.5" y1="12" x2="3.5" y2="12" />
              <line x1="20.5" y1="12" x2="22.5" y2="12" />
              <line x1="4.6" y1="4.6" x2="6" y2="6" />
              <line x1="18" y1="18" x2="19.4" y2="19.4" />
              <line x1="4.6" y1="19.4" x2="6" y2="18" />
              <line x1="18" y1="6" x2="19.4" y2="4.6" />
            </g>
          </svg>
        </span>
      </span>
    </button>
  );
}
