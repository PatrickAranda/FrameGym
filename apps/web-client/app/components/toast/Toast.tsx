'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './Toast.module.css';

type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type?: ToastType;
  onClose: () => void;
  duration?: number; // en ms (default: 3500)
}

/**
 * Aviso flotante de FrameGym.
 * El lienzo con el mensaje se despliega desde la derecha.
 * El tiempo se pausa con el mouse encima o con el foco del teclado, y al cerrar
 * el lienzo se enrolla de vuelta antes de avisar al padre (onClose).
 *
 * Se usa igual que antes en todas las vistas (socio, admin y staff):
 *   {toast.show && <Toast message={toast.message} type={toast.type} onClose={...} />}
 * Si cambia el mensaje mientras está abierto, la animación vuelve a empezar.
 */
export default function Toast(props: ToastProps) {
  // Se monta en <body> para que ningún contenedor con transform/overflow lo recorte
  // (en el servidor no hay <body>, así que ahí no se pinta).
  const host = useSyncExternalStore(
    noopSubscribe,
    () => document.body,
    () => null,
  );

  if (!host) return null;
  return createPortal(
    <ToastCard
      key={`${props.type ?? 'success'}|${props.message}`}
      {...props}
    />,
    host,
  );
}

const noopSubscribe = () => () => {};

// Un cuadro de espera para que el navegador pinte el estado cerrado y anime la apertura.
const ENTER_MS = 30;
const FOLD_MS = 420;

const LABELS: Record<ToastType, string> = {
  success: 'Listo',
  error: 'Algo salió mal',
  info: 'Aviso',
};

function ToastCard({
  message,
  type = 'success',
  onClose,
  duration = 3500,
}: ToastProps) {
  const [phase, setPhase] = useState<'enter' | 'open' | 'closing'>('enter');
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);

  // El padre suele pasar una función nueva en cada render: se guarda en un ref
  // para que eso no reinicie los tiempos del aviso.
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const t = window.setTimeout(
      () => setPhase((p) => (p === 'enter' ? 'open' : p)),
      reduce ? 0 : ENTER_MS,
    );
    return () => window.clearTimeout(t);
  }, []);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setPhase('closing');
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    window.setTimeout(() => onCloseRef.current(), reduce ? 120 : FOLD_MS);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div
      className={`${styles.toast} ${styles[type]} ${styles[phase]}`}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <div className={styles.canvas}>
        <div className={styles.canvasInner}>
          <span className={styles.icon} aria-hidden>
            {type === 'success' && (
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path d="M5 12.5l4.2 4.2L19 7" />
              </svg>
            )}
            {type === 'error' && (
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path d="M12 7v6M12 17h.01" />
              </svg>
            )}
            {type === 'info' && (
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path d="M12 11v6M12 7h.01" />
              </svg>
            )}
          </span>
          <div className={styles.body}>
            <span className={styles.label}>{LABELS[type]}</span>
            <span className={styles.message}>{message}</span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={close}
            aria-label="Cerrar aviso"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {phase !== 'enter' && (
          <span
            className={styles.progress}
            style={{ animationDuration: `${duration}ms` }}
            onAnimationEnd={close}
            aria-hidden
          />
        )}
      </div>
    </div>
  );
}
