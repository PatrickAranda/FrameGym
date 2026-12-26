'use client';

/**
 * RoutineSummaryPanel — "Resumen de rutina" de la vista detalle.
 * Tarjetas de métricas con icono y contador animado, anillo de distribución
 * muscular animado, barras por músculo y chips con datos secundarios.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BarChart3,
  Dumbbell,
  Flame,
  Layers,
  Repeat,
  Timer,
  Weight,
  Zap,
} from 'lucide-react';
import styles from './Rutinas.module.css';

interface SummarySerie {
  tipo?: string;
  kg?: number | string;
  reps?: number | string;
}

interface SummaryItem {
  grupoMuscular?: string;
  descansoSegundos?: number;
  series?: SummarySerie[];
}

interface MuscleRow {
  muscle: string;
  sets: number;
  pct: number;
}

interface Props {
  items: SummaryItem[];
  totalExercises: number;
  totalSets: number;
  durationLabel: string;
  muscleBreakdown: MuscleRow[];
}

// Paleta amarillo ↔ azul coherente con la estética FrameGym
const MUSCLE_COLORS = [
  '#fbbf24',
  '#3b82f6',
  '#f59e0b',
  '#60a5fa',
  '#fde047',
  '#1d4ed8',
  '#fcd34d',
  '#93c5fd',
];

function useCountUp(target: number, duration = 750, delay = 0): number {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    let start = 0;
    const timeout = window.setTimeout(() => {
      const tick = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setValue(Math.round(target * eased));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      window.clearTimeout(timeout);
      cancelAnimationFrame(raf);
    };
  }, [target, duration, delay, reduce]);

  return reduce ? target : value;
}

function formatRestShort(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}s`;
  return r === 0 ? `${m}min` : `${m}min ${r}s`;
}

function formatVolume(kg: number): string {
  return `${kg.toLocaleString('es-CL')} kg`;
}

function StatTile({
  icon,
  label,
  value,
  display,
  index,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  display?: (n: number) => string;
  index: number;
}) {
  const animated = useCountUp(value, 750, 120 + index * 90);
  return (
    <motion.div
      className={styles.summaryStatTile}
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.96 },
        show: { opacity: 1, y: 0, scale: 1 },
      }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      whileHover={{ y: -2 }}
    >
      <span className={styles.summaryStatIcon}>{icon}</span>
      <div className={styles.summaryStatText}>
        <strong>{display ? display(animated) : animated}</strong>
        <span>{label}</span>
      </div>
    </motion.div>
  );
}

export default function RoutineSummaryPanel({
  items,
  totalExercises,
  totalSets,
  durationLabel,
  muscleBreakdown,
}: Props) {
  const reduce = useReducedMotion();

  const extra = useMemo(() => {
    let volume = 0;
    let reps = 0;
    let restSum = 0;
    let restCount = 0;
    const types = { efectiva: 0, calentamiento: 0, drop_set: 0 };

    items.forEach((it) => {
      const series = Array.isArray(it.series) ? it.series : [];
      if (series.length > 0) {
        restSum += Number(it.descansoSegundos ?? 150);
        restCount += 1;
      }
      series.forEach((s) => {
        const r = Number(s.reps || 0);
        const kg = Number(s.kg || 0);
        reps += r;
        volume += r * kg;
        const t = String(s.tipo || 'efectiva');
        if (t === 'calentamiento') types.calentamiento += 1;
        else if (t === 'drop_set') types.drop_set += 1;
        else types.efectiva += 1;
      });
    });

    return {
      volume: Math.round(volume),
      reps,
      avgRest: restCount > 0 ? restSum / restCount : 0,
      setsPerExercise:
        totalExercises > 0 ? Math.round((totalSets / totalExercises) * 10) / 10 : 0,
      types,
    };
  }, [items, totalExercises, totalSets]);

  // Minutos estimados como número para el contador animado
  const durationMinutes = useMemo(() => {
    const h = durationLabel.match(/(\d+)h/);
    const m = durationLabel.match(/(\d+)min/);
    return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  }, [durationLabel]);

  const formatMinutes = (n: number) => {
    if (n >= 60) return `${Math.floor(n / 60)}h ${n % 60}min`;
    return `${n}min`;
  };

  // Anillo de distribución (SVG)
  const RADIUS = 42;
  const CIRC = 2 * Math.PI * RADIUS;
  const totalForRing = muscleBreakdown.reduce((a, m) => a + m.sets, 0) || 1;
  const fractions = muscleBreakdown.map((m) => m.sets / totalForRing);
  const segments = muscleBreakdown.map((m, i) => ({
    ...m,
    color: MUSCLE_COLORS[i % MUSCLE_COLORS.length],
    length: Math.max(
      0,
      fractions[i] * CIRC - (muscleBreakdown.length > 1 ? 3 : 0),
    ),
    offset: fractions.slice(0, i).reduce((a, f) => a + f, 0) * CIRC,
  }));
  const top = muscleBreakdown[0];

  return (
    <motion.div
      className={styles.hevySummarySideCard}
      initial="hidden"
      animate="show"
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: {
          opacity: 1,
          y: 0,
          transition: { staggerChildren: 0.07, delayChildren: 0.05 },
        },
      }}
    >
      <div className={styles.summaryHeaderRow}>
        <span className={styles.summaryHeaderBadge}>
          <BarChart3 size={17} />
        </span>
        <div>
          <h3>Resumen de rutina</h3>
          <span>Vista general de tu entrenamiento</span>
        </div>
      </div>

      <div className={styles.summaryStatsGrid}>
        <StatTile
          index={0}
          icon={<Dumbbell size={17} />}
          label="Ejercicios"
          value={totalExercises}
        />
        <StatTile
          index={1}
          icon={<Layers size={17} />}
          label="Series totales"
          value={totalSets}
        />
        <StatTile
          index={2}
          icon={<Timer size={17} />}
          label="Duración estimada"
          value={durationMinutes}
          display={formatMinutes}
        />
        {extra.volume > 0 ? (
          <StatTile
            index={3}
            icon={<Weight size={17} />}
            label="Volumen total"
            value={extra.volume}
            display={formatVolume}
          />
        ) : (
          <StatTile
            index={3}
            icon={<Repeat size={17} />}
            label="Repeticiones"
            value={extra.reps}
          />
        )}
      </div>

      {muscleBreakdown.length > 0 && (
        <motion.div
          className={styles.summaryMuscleBlock}
          variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
        >
          <div className={styles.summarySectionTitle}>
            <Flame size={14} />
            <span>Distribución muscular</span>
          </div>

          <div className={styles.summaryMuscleLayout}>
            <div className={styles.summaryRingWrap}>
              <svg viewBox="0 0 100 100" className={styles.summaryRing}>
                <circle
                  cx="50"
                  cy="50"
                  r={RADIUS}
                  fill="none"
                  stroke="#13192b"
                  strokeWidth="10"
                />
                {segments.map((s, i) => (
                  <motion.circle
                    key={s.muscle}
                    cx="50"
                    cy="50"
                    r={RADIUS}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="10"
                    strokeLinecap={segments.length > 1 ? 'butt' : 'round'}
                    transform="rotate(-90 50 50)"
                    strokeDasharray={`${s.length} ${CIRC}`}
                    initial={{ strokeDashoffset: reduce ? -s.offset : -s.offset + s.length }}
                    animate={{ strokeDashoffset: -s.offset }}
                    style={{ opacity: 1 }}
                    transition={{
                      duration: reduce ? 0 : 0.7,
                      delay: reduce ? 0 : 0.25 + i * 0.12,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                ))}
              </svg>
              {top && (
                <div className={styles.summaryRingCenter}>
                  <strong>{top.pct}%</strong>
                  <span>{top.muscle}</span>
                </div>
              )}
            </div>

            <div className={styles.summaryMuscleList}>
              {segments.map((s, i) => (
                <div key={s.muscle} className={styles.summaryMuscleRow}>
                  <div className={styles.summaryMuscleRowTop}>
                    <span className={styles.summaryMuscleName}>
                      <i style={{ backgroundColor: s.color }} />
                      {s.muscle}
                    </span>
                    <span className={styles.summaryMuscleSets}>
                      {s.sets} <small>series</small>
                    </span>
                  </div>
                  <div className={styles.hevyMuscleTrack}>
                    <motion.div
                      className={styles.summaryMuscleFill}
                      style={{
                        background: `linear-gradient(90deg, ${s.color} 0%, rgba(59,130,246,0.85) 100%)`,
                      }}
                      initial={{ width: reduce ? `${Math.max(8, s.pct)}%` : '0%' }}
                      animate={{ width: `${Math.max(8, s.pct)}%` }}
                      transition={{
                        duration: reduce ? 0 : 0.7,
                        delay: reduce ? 0 : 0.3 + i * 0.1,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      <motion.div
        className={styles.summaryChipsRow}
        variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
      >
        {extra.avgRest > 0 && (
          <span className={styles.summaryChip}>
            <Timer size={13} /> Descanso medio {formatRestShort(extra.avgRest)}
          </span>
        )}
        {extra.setsPerExercise > 0 && (
          <span className={styles.summaryChip}>
            <Layers size={13} /> {String(extra.setsPerExercise).replace('.', ',')}{' '}
            series/ejercicio
          </span>
        )}
        {extra.types.calentamiento > 0 && (
          <span className={styles.summaryChip}>
            <Flame size={13} /> {extra.types.calentamiento} calentamiento
          </span>
        )}
        {extra.types.drop_set > 0 && (
          <span className={styles.summaryChip}>
            <Zap size={13} /> {extra.types.drop_set} drop set
          </span>
        )}
      </motion.div>
    </motion.div>
  );
}
