'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import styles from './WikiTools.module.css';

export interface HowToStep {
  icon: ReactNode;
  title: string;
  text: ReactNode;
}

/**
 * Bloque "¿Para qué sirve y cómo usarla?" de las herramientas WikiMuscle:
 * una introducción plegable y los pasos como tarjetas numeradas.
 */
export default function HowToUse({ intro, steps }: { intro: ReactNode; steps: HowToStep[] }) {
  const [open, setOpen] = useState(true);

  return (
    <section className={styles.howTo}>
      <button
        type="button"
        className={styles.howToHeader}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className={styles.howToBadge}><Info size={18} /></span>
        <span className={styles.howToTitle}>¿Para qué sirve y cómo usarla?</span>
        <ChevronDown size={18} className={`${styles.howToChevron} ${open ? styles.howToChevronOpen : ''}`} />
      </button>

      <div className={`${styles.collapse} ${open ? styles.collapseOpen : ''}`}>
        <div className={styles.collapseInner}>
          <p className={styles.howToIntro}>{intro}</p>
          <ol className={styles.stepsGrid}>
            {steps.map((s, i) => (
              <li key={i} className={styles.stepCard} style={{ animationDelay: `${120 + i * 90}ms` }}>
                <div className={styles.stepTop}>
                  <span className={styles.stepNumber}>{i + 1}</span>
                  <span className={styles.stepIcon}>{s.icon}</span>
                </div>
                <strong className={styles.stepTitle}>{s.title}</strong>
                <span className={styles.stepText}>{s.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
