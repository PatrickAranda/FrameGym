'use client';

import { useEffect, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import styles from './WikiTools.module.css';

/** Animación mostrada mientras se calcula un resultado. */
export default function CalcLoader({ messages }: { messages: string[] }) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % messages.length), 450);
    return () => clearInterval(t);
  }, [messages.length]);

  return (
    <div className={styles.loader} role="status" aria-live="polite">
      <div className={styles.loaderOrb}>
        <span className={styles.loaderRing} />
        <span className={`${styles.loaderRing} ${styles.loaderRing2}`} />
        <Dumbbell size={30} className={styles.loaderIcon} />
      </div>
      <p key={idx} className={styles.loaderText}>{messages[idx]}</p>
      <div className={styles.loaderBar}><span /></div>
    </div>
  );
}

/** Espera mínima para que la animación de cálculo se alcance a ver. */
export const minDelay = (ms: number) => new Promise((r) => setTimeout(r, ms));
