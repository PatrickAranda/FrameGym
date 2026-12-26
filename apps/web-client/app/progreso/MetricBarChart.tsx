'use client';

/**
 * MetricBarChart — gráfico de barras animado para la evolución corporal.
 * - Las barras crecen desde la base con un resorte escalonado.
 * - Al cambiar de métrica las barras se transforman a la nueva altura.
 * - Al pasar el cursor por una barra aparece un tooltip con fecha, valor y
 *   variación respecto al registro anterior.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, animate, motion } from 'framer-motion';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import styles from './MetricBarChart.module.css';

export interface BarDatum {
  id: string;
  fecha: string;
  value: number;
}

interface MetricBarChartProps {
  data: BarDatum[];
  unit: string;
  metricKey: string;
  metricTitle: string;
  /** Formato de los valores (por defecto 1 decimal con coma). */
  formatValue?: (n: number) => string;
  /** Formato de las etiquetas del eje Y. */
  formatTick?: (n: number) => string;
  /** Eje Y desde 0 (montos y conteos). */
  zeroBased?: boolean;
  /** Valor del resumen superior (por defecto, el último registro). */
  summaryValue?: number;
  /** Texto de la píldora de variación (por defecto, variación en el periodo). */
  deltaText?: string;
  /** Dirección de la variación cuando se usa deltaText. */
  deltaDirection?: 'up' | 'down' | 'flat';
  /** Sustantivo de cada barra en el tooltip ("Registro", "Día", ...). */
  itemNoun?: string;
}

const fmt = (n: number, digits = 1) =>
  Number.isFinite(n) ? n.toFixed(digits).replace('.', ',') : '—';

/** Redondea hacia arriba a un valor "limpio" (1, 2, 2.5, 5 x 10^n) para el eje. */
const niceCeil = (n: number) => {
  if (n <= 0) return 0;
  const mag = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * mag >= n) ?? 10;
  return step * mag;
};

function AnimatedNumber({ value, format = fmt }: { value: number; format?: (n: number) => string }) {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{format(display)}</>;
}

export default function MetricBarChart({
  data,
  unit,
  metricKey,
  metricTitle,
  formatValue = fmt,
  formatTick = (n: number) => fmt(n, 0),
  zeroBased = false,
  summaryValue,
  deltaText,
  deltaDirection,
  itemNoun = 'Registro',
}: MetricBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const scale = useMemo(() => {
    const values = data.map((d) => d.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min;
    // Margen para que las diferencias pequeñas se aprecien sin exagerar.
    const pad = Math.max(spread * 0.35, Math.abs(max) * 0.04, 1);
    const floor = zeroBased ? 0 : Math.max(0, Math.floor(min - pad));
    const ceil = zeroBased ? Math.max(niceCeil(max * 1.12), 1) : Math.ceil(max + pad * 0.6);
    const range = Math.max(ceil - floor, 1);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ceil - t * range);
    const avg = values.reduce((a, b) => a + b, 0) / (values.length || 1);
    return { floor, ceil, range, ticks, avg };
  }, [data, zeroBased]);

  const pct = (v: number) =>
    Math.max(zeroBased ? 2 : 4, Math.min(100, ((v - scale.floor) / scale.range) * 100));

  const last = data[data.length - 1];
  const first = data[0];
  const totalDelta = last && first ? last.value - first.value : 0;
  const direction =
    deltaDirection ?? (totalDelta > 0 ? 'up' : totalDelta < 0 ? 'down' : 'flat');
  const activeIdx = hoverIdx ?? data.length - 1;
  // En celular caben menos fechas bajo las barras sin que se monten
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  const labelEvery = Math.max(1, Math.ceil(data.length / (isNarrow ? 4 : 10)));
  // Una fecha regular se oculta si queda pegada a la última, que siempre se ve
  const showXLabel = (idx: number) =>
    idx === data.length - 1 ||
    (idx % labelEvery === 0 && data.length - 1 - idx > labelEvery / 2);

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;
  const hoveredPrev = hoverIdx !== null && hoverIdx > 0 ? data[hoverIdx - 1] : null;
  const hoveredDelta = hovered && hoveredPrev ? hovered.value - hoveredPrev.value : null;

  return (
    <div className={styles.chartRoot}>
      {/* Resumen animado de la métrica activa */}
      <div className={styles.summaryRow}>
        <AnimatePresence mode="wait">
          <motion.div
            key={metricKey}
            className={styles.summaryMain}
            initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
            transition={{ duration: 0.28 }}
          >
            <span className={styles.summaryLabel}>{metricTitle}</span>
            <span className={styles.summaryValue}>
              <AnimatedNumber value={summaryValue ?? last?.value ?? 0} format={formatValue} />
              <small>{unit}</small>
            </span>
          </motion.div>
        </AnimatePresence>

        <div className={styles.summaryPills}>
          <span
            className={`${styles.deltaPill} ${
              direction === 'up'
                ? styles.deltaUp
                : direction === 'down'
                  ? styles.deltaDown
                  : styles.deltaFlat
            }`}
          >
            {direction === 'up' ? (
              <TrendingUp size={13} />
            ) : direction === 'down' ? (
              <TrendingDown size={13} />
            ) : (
              <Minus size={13} />
            )}
            {deltaText ?? (
              <>
                {totalDelta > 0 ? '+' : ''}
                {formatValue(totalDelta)} {unit} en el periodo
              </>
            )}
          </span>
          <span className={styles.avgPill}>
            Promedio {formatValue(scale.avg)} {unit}
          </span>
        </div>
      </div>

      <div className={styles.plot} onMouseLeave={() => setHoverIdx(null)}>
        {/* Líneas guía + eje Y */}
        {scale.ticks.map((t, i) => (
          <motion.div
            key={`${metricKey}-tick-${i}`}
            className={styles.gridLine}
            style={{ top: `${(i / 4) * 100}%` }}
            initial={{ opacity: 0, scaleX: 0.6 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ delay: i * 0.05, duration: 0.4 }}
          >
            <span className={styles.tickLabel}>{formatTick(t)}</span>
          </motion.div>
        ))}

        {/* Línea de promedio */}
        <motion.div
          className={styles.avgLine}
          initial={false}
          animate={{ bottom: `${pct(scale.avg)}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        >
          <span>prom.</span>
        </motion.div>

        <div className={styles.barsRow}>
          {data.map((d, idx) => {
            const isActive = idx === activeIdx;
            const isHovered = idx === hoverIdx;
            const dim = hoverIdx !== null && !isHovered;
            return (
              <div
                key={d.id}
                className={styles.barSlot}
                onMouseEnter={() => setHoverIdx(idx)}
                onFocus={() => setHoverIdx(idx)}
                onBlur={() => setHoverIdx(null)}
                tabIndex={0}
                role="img"
                aria-label={`${d.fecha}: ${formatValue(d.value)} ${unit}`}
              >
                <motion.div
                  className={`${styles.bar} ${isActive ? styles.barActive : ''}`}
                  initial={{ height: '0%', opacity: 0 }}
                  animate={{
                    height: `${pct(d.value)}%`,
                    opacity: dim ? 0.4 : 1,
                  }}
                  transition={{
                    height: {
                      type: 'spring',
                      stiffness: 140,
                      damping: 18,
                      delay: idx * 0.045,
                    },
                    opacity: { duration: 0.2 },
                  }}
                  whileHover={{ scaleX: 1.08 }}
                >
                  <AnimatePresence>
                    {isActive && (
                      <motion.span
                        className={`${styles.barValue} ${
                          data.length > 8 && idx >= data.length - 2 ? styles.barValueEnd : ''
                        }`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.18 }}
                      >
                        {formatValue(d.value)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>

                <span
                  className={`${styles.xLabel} ${isActive ? styles.xLabelActive : ''}`}
                  style={{
                    visibility:
                      showXLabel(idx) || isHovered
                        ? 'visible'
                        : 'hidden',
                  }}
                >
                  {d.fecha}
                </span>

                <AnimatePresence>
                  {isHovered && (
                    <motion.div
                      className={`${styles.tooltip} ${
                        idx < data.length / 3
                          ? styles.tooltipLeft
                          : idx > (data.length * 2) / 3
                            ? styles.tooltipRight
                            : ''
                      }`}
                      style={{
                        top: `max(-6px, calc(${100 - pct(d.value)}% - 112px))`,
                      }}
                      initial={{ opacity: 0, y: 8, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                    >
                      <span className={styles.ttDate}>{d.fecha}</span>
                      <strong className={styles.ttValue}>
                        {formatValue(d.value)} <small>{unit}</small>
                      </strong>
                      {hoveredDelta !== null ? (
                        <span
                          className={`${styles.ttDelta} ${
                            hoveredDelta > 0
                              ? styles.deltaUp
                              : hoveredDelta < 0
                                ? styles.deltaDown
                                : styles.deltaFlat
                          }`}
                        >
                          {hoveredDelta > 0 ? '▲ +' : hoveredDelta < 0 ? '▼ ' : '● '}
                          {formatValue(hoveredDelta)} {unit} vs. anterior
                        </span>
                      ) : (
                        <span className={`${styles.ttDelta} ${styles.deltaFlat}`}>
                          Primer {itemNoun.toLowerCase()} del periodo
                        </span>
                      )}
                      <span className={styles.ttIndex}>
                        {itemNoun} {idx + 1} de {data.length}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
