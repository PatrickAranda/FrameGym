'use client';

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FiX } from 'react-icons/fi';
import styles from '../Micuenta.module.css';

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  tone?: 'gold' | 'danger';
  onClose: () => void;
  /** Evita cerrar mientras hay una petición en curso. */
  busy?: boolean;
  children: React.ReactNode;
}

/** Ventana modal de Mi Cuenta: degradado azul→negro, borde dorado y entrada animada. */
export default function AccountModal({ open, title, subtitle, icon, tone = 'gold', onClose, busy, children }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('input, button')?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, busy, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`${styles.modal} ${tone === 'danger' ? styles.modalDanger : ''}`}
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <button type="button" className={styles.modalClose} onClick={onClose} disabled={busy} aria-label="Cerrar">
              <FiX />
            </button>
            <div className={styles.modalHeader}>
              {icon && <span className={styles.modalIcon}>{icon}</span>}
              <div>
                <h2 className={styles.modalTitle}>{title}</h2>
                {subtitle && <p className={styles.modalSubtitle}>{subtitle}</p>}
              </div>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
