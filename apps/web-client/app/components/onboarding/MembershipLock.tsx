'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { FiArrowRight, FiHome } from 'react-icons/fi';
import AgentDuo from './AgentDuo';
import styles from './Onboarding.module.css';

const UNLOCKS = [
  'Clases y sesiones con tu coach',
  'Tienda con retiro en tu sede',
  'Rutinas y seguimiento de progreso',
  'Comunidad FrameGym y WikiMuscle',
];

/**
 * Capa sobre una sección bloqueada. Deja el navbar usable (queda por encima)
 * y lleva al socio a Membresías.
 */
export default function MembershipLock({ checking = false }: { checking?: boolean }) {
  // Alto real del navbar (en móvil ocupa varias filas) para no tapar la tarjeta.
  const [navBottom, setNavBottom] = useState(96);

  useEffect(() => {
    const measure = () => {
      const nav = document.querySelector('header');
      const bottom = nav ? Math.round(nav.getBoundingClientRect().bottom) : 0;
      setNavBottom(Math.max(16, bottom + 16));
    };
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    const body = document.body;
    const prev = body.style.overflow;
    body.style.overflow = 'hidden';
    body.dataset.fgLocked = '1';
    return () => {
      body.style.overflow = prev;
      delete body.dataset.fgLocked;
    };
  }, []);

  return (
    <div
      className={styles.lockOverlay}
      style={{ paddingTop: navBottom }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fg-lock-title"
    >
      {!checking && (
        <div className={`${styles.lockCard} fg-dark-scope`}>
          <span className={styles.lockIcon} aria-hidden>
            <Lock size={22} strokeWidth={2.4} />
          </span>
          <AgentDuo size={54} />
          <h2 id="fg-lock-title" className={styles.lockTitle}>
            Estas funciones se activarán al adquirir tu membresía
          </h2>
          <p className={styles.lockText}>
            Por ahora tienes disponibles el Inicio y Membresías. Elige un plan y
            Atlas y Atenea te mostrarán todo lo que se desbloquea.
          </p>
          <ul className={styles.lockList}>
            {UNLOCKS.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          <div className={styles.lockActions}>
            <Link href="/membresia" className={styles.lockPrimary}>
              Ver membresías <FiArrowRight size={16} />
            </Link>
            <Link href="/dashboard" className={styles.lockSecondary}>
              <FiHome size={15} /> Volver al inicio
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
