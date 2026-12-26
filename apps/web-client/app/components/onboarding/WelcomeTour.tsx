'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FiArrowLeft, FiArrowRight, FiCheck, FiSkipForward, FiX } from 'react-icons/fi';
import AgentDuo, { agentName } from './AgentDuo';
import { TOUR_STEPS, type TourStep } from './tourSteps';
import { tourStepStorageKey } from './socioAccess';
import styles from './Onboarding.module.css';

type Rect = { top: number; left: number; width: number; height: number };
type Phase = 'navigating' | 'searching' | 'shown';

const FIND_TIMEOUT_MS = 7000;
const FIND_INTERVAL_MS = 150;
const PAD = 8;
const CARD_W = 380;
const GAP = 14;

function findTarget(id: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    const cs = window.getComputedStyle(el);
    if (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none') {
      return el;
    }
  }
  return null;
}

function measure(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

function readSavedIndex(uid: string, max: number): number {
  try {
    const raw = sessionStorage.getItem(tourStepStorageKey(uid));
    const n = raw === null ? 0 : Number(raw);
    return Number.isInteger(n) && n >= 0 && n < max ? n : 0;
  } catch {
    return 0;
  }
}

/**
 * Tour de bienvenida: recorre el navbar y cada sección resaltando sus
 * elementos (marcados con data-tour). Atlas y Atenea "hablan" en la tarjeta.
 */
export default function WelcomeTour({
  uid,
  nombre,
  onFinish,
  steps = TOUR_STEPS,
}: {
  uid: string;
  nombre: string;
  onFinish: () => void;
  steps?: TourStep[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [index, setIndex] = useState(() => readSavedIndex(uid, steps.length));
  // Resultado de buscar el elemento del paso actual (rect null = tarjeta centrada).
  const [found, setFound] = useState<{ id: string; rect: Rect | null } | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const directionRef = useRef<1 | -1>(1);
  const targetRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(240);

  const step = steps[index];
  const total = steps.length;
  const onStepPage = !step.path || pathname === step.path;
  const phase: Phase = !onStepPage
    ? 'navigating'
    : !step.target || found?.id === step.id
      ? 'shown'
      : 'searching';
  const rect = phase === 'shown' && found?.id === step.id ? found.rect : null;
  const isLast = index === total - 1;
  const firstName = (nombre || '').split(' ')[0] || 'atleta';

  const fill = useCallback((t: string) => t.replace(/\{nombre\}/g, firstName), [firstName]);

  // Guarda el paso para retomarlo si la página se recarga a mitad del tour.
  useEffect(() => {
    try {
      sessionStorage.setItem(tourStepStorageKey(uid), String(index));
    } catch {}
  }, [uid, index]);

  const go = useCallback(
    (next: number, dir: 1 | -1) => {
      directionRef.current = dir;
      if (next >= total) {
        onFinish();
        return;
      }
      setIndex(Math.max(0, next));
    },
    [total, onFinish],
  );

  // Navega a la página del paso y busca el elemento a resaltar.
  useEffect(() => {
    targetRef.current = null;

    if (!onStepPage) {
      router.push(step.path!);
      return;
    }
    if (!step.target) return;

    const started = Date.now();
    let settleTimer: number | undefined;
    const poll = window.setInterval(() => {
      const el = findTarget(step.target!);
      if (el) {
        window.clearInterval(poll);
        targetRef.current = el;
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        settleTimer = window.setTimeout(() => setFound({ id: step.id, rect: measure(el) }), 380);
        return;
      }
      if (Date.now() - started > FIND_TIMEOUT_MS) {
        window.clearInterval(poll);
        const dir = directionRef.current;
        if (step.optional && index + dir >= 0) {
          // El elemento no existe para este socio (ej. sin cobros): se salta.
          go(index + dir, dir);
        } else {
          setFound({ id: step.id, rect: null });
        }
      }
    }, FIND_INTERVAL_MS);

    return () => {
      window.clearInterval(poll);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [index, onStepPage, step, router, go]);

  // Sigue al elemento si la página se mueve o cambia de tamaño.
  useEffect(() => {
    const update = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = targetRef.current;
      if (el && el.isConnected) {
        setFound((prev) => (prev && prev.rect ? { id: prev.id, rect: measure(el) } : prev));
      }
    };
    let raf = requestAnimationFrame(update);
    const onChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    window.addEventListener('resize', onChange);
    window.addEventListener('scroll', onChange, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onChange);
      window.removeEventListener('scroll', onChange, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [index, phase, rect]);

  // Atajos: flechas para avanzar/retroceder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'shown') return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        go(index + 1, 1);
      } else if (e.key === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        go(index - 1, -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, index, go]);

  // Bloquea el scroll con rueda mientras la tarjeta está centrada.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const nextSectionIndex = useMemo(() => {
    for (let i = index + 1; i < total; i++) {
      if (steps[i].section !== step.section) return i;
    }
    return total;
  }, [index, step.section, total, steps]);

  const sectionSteps = useMemo(
    () => steps.filter((s) => s.section === step.section),
    [step.section, steps],
  );
  const sectionPos = sectionSteps.findIndex((s) => s.id === step.id) + 1;

  // Posición de la tarjeta: debajo del elemento, o arriba si no cabe.
  const cardStyle = useMemo<React.CSSProperties>(() => {
    const vw = viewport.w || 1280;
    const vh = viewport.h || 800;
    const width = Math.min(CARD_W, vw - 24);
    if (!rect || phase !== 'shown') {
      return { width, left: (vw - width) / 2, top: Math.max(16, (vh - cardH) / 2) };
    }
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), vw - width - 12);
    const below = rect.top + rect.height + GAP;
    const above = rect.top - GAP - cardH;
    if (below + cardH <= vh - 12) return { width, left, top: below };
    if (above >= 12) return { width, left, top: above };
    // Elemento muy alto: la tarjeta queda fija abajo a la derecha.
    return { width, left: vw - width - 16, top: vh - cardH - 16 };
  }, [rect, phase, viewport, cardH]);

  const speakerLabel = step.agent ? agentName(step.agent) : 'Atlas y Atenea';
  const loadingLabel =
    phase === 'navigating'
      ? `Vamos a ${step.section}…`
      : `${speakerLabel} ${step.agent ? 'está buscando' : 'están buscando'} el botón…`;

  return (
    <div className={styles.tourRoot} role="dialog" aria-modal="true" aria-label="Tour de bienvenida">
      {/* Capa que bloquea clics; oscurece todo si no hay elemento resaltado */}
      <div className={`${styles.tourBlocker} ${rect && phase === 'shown' ? '' : styles.tourBlockerDim}`} />

      {rect && phase === 'shown' && (
        <div
          className={styles.tourSpotlight}
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          aria-hidden
        />
      )}

      <div ref={cardRef} className={styles.tourCard} style={cardStyle}>
        {phase !== 'shown' ? (
          <div className={styles.tourLoading} role="status" aria-live="polite">
            <AgentDuo speaker={step.agent} size={40} />
            <span>{loadingLabel}</span>
          </div>
        ) : (
          <>
            <div className={styles.tourHead}>
              <AgentDuo speaker={step.agent} size={48} />
              <div className={styles.tourHeadText}>
                <span className={styles.tourKicker}>
                  {step.section}
                  {sectionSteps.length > 1 && ` · ${sectionPos}/${sectionSteps.length}`}
                </span>
                <span className={styles.tourSpeaker}>
                  {speakerLabel} {step.agent ? 'te explica' : 'te explican'}
                </span>
              </div>
              <button
                type="button"
                className={styles.tourClose}
                onClick={onFinish}
                aria-label="Omitir tour"
                title="Omitir tour"
              >
                <FiX size={16} />
              </button>
            </div>

            <h3 className={styles.tourTitle}>{fill(step.title)}</h3>
            <p className={styles.tourBody} aria-live="polite">
              {fill(step.body)}
            </p>

            <div className={styles.tourProgress} aria-hidden>
              <span style={{ width: `${((index + 1) / total) * 100}%` }} />
            </div>

            <div className={styles.tourActions}>
              <div className={styles.tourActionsLeft}>
                <button type="button" className={styles.tourGhostBtn} onClick={onFinish}>
                  Omitir tour
                </button>
                {!isLast && index > 0 && nextSectionIndex < total && (
                  <button
                    type="button"
                    className={styles.tourGhostBtn}
                    onClick={() => go(nextSectionIndex, 1)}
                    title="Saltar al siguiente tema"
                  >
                    <FiSkipForward size={13} /> Saltar sección
                  </button>
                )}
              </div>
              <div className={styles.tourActionsRight}>
                {index > 0 && (
                  <button
                    type="button"
                    className={styles.tourIconBtn}
                    onClick={() => go(index - 1, -1)}
                    aria-label="Paso anterior"
                  >
                    <FiArrowLeft size={16} />
                  </button>
                )}
                <button type="button" className={styles.tourPrimaryBtn} onClick={() => go(index + 1, 1)} autoFocus>
                  {isLast ? (
                    <>
                      <FiCheck size={15} /> Terminar
                    </>
                  ) : index === 0 ? (
                    <>
                      Comenzar <FiArrowRight size={15} />
                    </>
                  ) : (
                    <>
                      Siguiente <FiArrowRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
