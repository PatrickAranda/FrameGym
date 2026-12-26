'use client';

import { useMemo, useState } from 'react';
import { BarChart3, MousePointerClick, User, UserRound } from 'lucide-react';
import tools from '../_components/WikiTools.module.css';
import styles from './CalculadoraIMC.module.css';

type Gender = 'hombre' | 'mujer';

const IDEAL_WEIGHT: Record<Gender, { h: number; min: number; max: number }[]> = {
  hombre: [
    { h: 155, min: 52, max: 63 },
    { h: 160, min: 56, max: 68 },
    { h: 165, min: 60, max: 73 },
    { h: 170, min: 64, max: 79 },
    { h: 175, min: 68, max: 84 },
    { h: 180, min: 72, max: 89 },
    { h: 185, min: 77, max: 95 },
  ],
  mujer: [
    { h: 150, min: 45, max: 55 },
    { h: 155, min: 48, max: 59 },
    { h: 160, min: 51, max: 63 },
    { h: 165, min: 55, max: 68 },
    { h: 170, min: 59, max: 72 },
    { h: 175, min: 63, max: 77 },
    { h: 180, min: 67, max: 82 },
  ],
};

const SCALE_MIN = 40;
const SCALE_MAX = 100;
const TICKS = [40, 55, 70, 85, 100];
const pct = (kg: number) =>
  ((Math.min(SCALE_MAX, Math.max(SCALE_MIN, kg)) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;

/**
 * Gráfico interactivo de peso ideal por estatura. Resalta la fila más
 * cercana a la estatura ingresada y marca el peso del usuario sobre ella.
 */
export default function IdealWeightChart({ userHeight, userWeight }: { userHeight?: number; userWeight?: number }) {
  const [gender, setGender] = useState<Gender>('hombre');
  const [hovered, setHovered] = useState<number | null>(null);
  const rows = IDEAL_WEIGHT[gender];

  const matchIdx = useMemo(() => {
    if (!userHeight || userHeight < 140 || userHeight > 200) return null;
    let best = 0;
    rows.forEach((r, i) => {
      if (Math.abs(r.h - userHeight) < Math.abs(rows[best].h - userHeight)) best = i;
    });
    return best;
  }, [rows, userHeight]);

  const activeIdx = hovered ?? matchIdx;
  const active = activeIdx !== null ? rows[activeIdx] : null;
  const weightOk = active && userWeight ? userWeight >= active.min && userWeight <= active.max : null;

  return (
    <aside className={`${tools.toolCard} ${styles.chartCard}`} style={{ animationDelay: '120ms' }}>
      <div className={styles.chartHeader}>
        <span className={styles.chartIcon}><BarChart3 size={20} /></span>
        <div>
          <h2 className={styles.chartTitle}>Peso ideal por estatura</h2>
          <p className={styles.chartSubtitle}>Rango de referencia según tu género</p>
        </div>
      </div>

      <div className={tools.segmented} role="group" aria-label="Género">
        <span className={`${tools.segmentedPill} ${gender === 'mujer' ? tools.segmentedPillRight : ''}`} />
        <button type="button" aria-pressed={gender === 'hombre'} onClick={() => { setGender('hombre'); setHovered(null); }}>
          <User size={15} /> Hombre
        </button>
        <button type="button" aria-pressed={gender === 'mujer'} onClick={() => { setGender('mujer'); setHovered(null); }}>
          <UserRound size={15} /> Mujer
        </button>
      </div>

      {/* Lectura del dato activo */}
      <div className={styles.readout} aria-live="polite">
        {active ? (
          <>
            <div>
              <span className={styles.readoutLabel}>Estatura</span>
              <strong className={styles.readoutValue}>{active.h} cm</strong>
            </div>
            <div>
              <span className={styles.readoutLabel}>Rango ideal</span>
              <strong className={styles.readoutValue}>{active.min}–{active.max} kg</strong>
            </div>
            {userWeight && weightOk !== null && (
              <span className={`${styles.readoutChip} ${weightOk ? styles.chipOk : styles.chipOff}`}>
                Tu peso: {userWeight} kg {weightOk ? '· en rango' : '· fuera de rango'}
              </span>
            )}
          </>
        ) : (
          <span className={styles.readoutHint}>
            <MousePointerClick size={16} /> Pasa el cursor por una barra o ingresa tu estatura
          </span>
        )}
      </div>

      <div className={styles.chart} key={gender}>
        {rows.map((r, i) => {
          const isActive = activeIdx === i;
          const showMarker = matchIdx === i && userWeight;
          return (
            <button
              type="button"
              key={r.h}
              className={`${styles.chartRow} ${isActive ? styles.chartRowActive : ''}`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              aria-label={`${r.h} cm: de ${r.min} a ${r.max} kg`}
            >
              <span className={styles.chartRowLabel}>{r.h}</span>
              <span className={styles.chartTrack}>
                <span
                  className={styles.chartBar}
                  style={{
                    left: `${pct(r.min)}%`,
                    width: `${pct(r.max) - pct(r.min)}%`,
                    animationDelay: `${i * 70}ms`,
                  }}
                >
                  <span className={styles.chartBarText}>{r.min}–{r.max}</span>
                </span>
                {showMarker && (
                  <span
                    className={`${styles.chartMarker} ${weightOk ? styles.markerOk : styles.markerOff}`}
                    style={{ left: `${pct(userWeight!)}%` }}
                    title={`Tu peso: ${userWeight} kg`}
                  />
                )}
              </span>
            </button>
          );
        })}

        <div className={styles.chartAxis} aria-hidden="true">
          <span className={styles.chartRowLabel}>cm</span>
          <span className={styles.chartAxisTrack}>
            {TICKS.map((t) => (
              <span key={t} style={{ left: `${pct(t)}%` }}>{t}</span>
            ))}
          </span>
        </div>
      </div>

      <p className={styles.chartFoot}>Valores en kg. Referencia general; consulta a un profesional para una evaluación personalizada.</p>
    </aside>
  );
}
