import type { ReactNode } from 'react';
import styles from './WikiTools.module.css';

/**
 * Decoración de fondo para las herramientas: halos de color e iconos
 * flotando muy tenues. Es puramente visual (aria-hidden).
 */
export default function ToolDecor({ icons }: { icons: ReactNode[] }) {
  const spots = [
    { top: '12%', left: '6%' },
    { top: '62%', left: '4%' },
    { top: '22%', right: '6%' },
    { top: '72%', right: '7%' },
    { top: '44%', left: '12%' },
    { top: '40%', right: '14%' },
  ];
  return (
    <div className={styles.decor} aria-hidden="true">
      <span className={`${styles.glow} ${styles.glowBlue}`} />
      <span className={`${styles.glow} ${styles.glowGold}`} />
      <span className={styles.gridPattern} />
      {icons.slice(0, spots.length).map((icon, i) => (
        <span
          key={i}
          className={styles.floatIcon}
          style={{ ...spots[i], animationDelay: `${i * -1.7}s` }}
        >
          {icon}
        </span>
      ))}
    </div>
  );
}
