'use client';

/**
 * KPIs interactivos + gráfico de barras del panel admin.
 * Misma interacción que en Progreso (socio):
 * - pasar el cursor por un KPI cambia la métrica del gráfico,
 * - clic fija la métrica (otro clic la suelta),
 * - el gráfico muestra tooltips por tramo y anima los cambios.
 * Lo usan el dashboard y la vista de usuarios.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, animate, motion } from 'framer-motion';
import { FiArrowUpRight, FiInfo, FiInbox, FiMinus, FiTrendingDown, FiTrendingUp } from 'react-icons/fi';
import { BsPinAngleFill } from 'react-icons/bs';
import FancySelect from '@/app/components/ui/FancySelect';
import Bone, { times } from '@/app/components/skeleton/Bone';
import MetricBarChart from '@/app/progreso/MetricBarChart';
import k from './AdminKpi.module.css';

export interface SeriesPoint {
  label: string;
  value: number;
}

export interface KpiDef<K extends string = string> {
  key: K;
  title: string;
  /** Nombre de la métrica en el gráfico ("Ingresos", "Nuevos registros"...). */
  chartTitle: string;
  sub: string;
  icon: React.ComponentType<{ size?: number }>;
  value: number;
  series: SeriesPoint[];
  format: (n: number) => string;
  tick?: (n: number) => string;
  /** Variación % vs. periodo anterior. Si no se entrega, se muestra `badge`. */
  growth?: number;
  badge?: string;
  /** Total que muestra el gráfico (por defecto, suma de la serie). */
  chartTotal?: number;
  link?: { label: string; onClick: () => void };
  /** Pie del KPI cuando no hay link. */
  foot?: string;
}

export const int = (n: number) => Math.round(n || 0).toLocaleString('es-CL');
export const clp = (n: number) => `$${Math.round(n || 0).toLocaleString('es-CL')}`;
export const compactClp = (n: number) => {
  const v = Math.abs(n);
  if (v >= 1_000_000) return `$${(n / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace('.', ',')}M`;
  if (v >= 1_000) return `$${Math.round(n / 1_000)}k`;
  return `$${Math.round(n)}`;
};

export const PERIOD_LABELS: Record<string, string> = {
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  '90d': 'Últimos 3 meses',
  '1y': 'Este año',
};

export const PERIOD_NOUN: Record<string, string> = { '7d': 'Día', '30d': 'Día', '90d': 'Semana', '1y': 'Mes' };

/** Tramos de tiempo (mismo criterio que el backend de /tienda/metrics). */
export function buildBuckets(period: string, now = new Date()) {
  const buckets: { start: Date; end: Date; label: string }[] = [];
  const dayLabel = (d: Date) => d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
  if (period === '1y') {
    for (let i = 11; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      buckets.push({ start, end, label: start.toLocaleDateString('es-CL', { month: 'short' }) });
    }
    return buckets;
  }
  if (period === '90d') {
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    for (let i = 12; i >= 0; i--) {
      const end = new Date(endOfToday);
      end.setDate(end.getDate() - i * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 7);
      buckets.push({ start, end, label: dayLabel(start) });
    }
    return buckets;
  }
  const days = period === '7d' ? 7 : 30;
  for (let i = days - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
    buckets.push({ start, end, label: dayLabel(start) });
  }
  return buckets;
}

/** Cuenta fechas por tramo. */
export function countByBucket(dates: (Date | null | undefined)[], buckets: { start: Date; end: Date; label: string }[]) {
  const counts = buckets.map(() => 0);
  dates.forEach((d) => {
    if (!d) return;
    const idx = buckets.findIndex((b) => d >= b.start && d < b.end);
    if (idx >= 0) counts[idx] += 1;
  });
  return buckets.map((b, i) => ({ label: b.label, value: counts[i] }));
}

/** Variación % entre dos totales (100% si antes era 0 y ahora no). */
export const growthPct = (current: number, previous: number) => {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
};

export function useKpiPin<K extends string>(initial: K) {
  const [selected, setSelected] = useState<K>(initial);
  const [pinned, setPinned] = useState<K | null>(null);

  const interaction = useCallback(
    (key: K) => {
      const togglePin = () => {
        if (pinned === key) {
          setPinned(null);
        } else {
          setPinned(key);
          setSelected(key);
        }
      };
      return {
        onMouseEnter: () => {
          if (!pinned) setSelected(key);
        },
        onClick: togglePin,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            togglePin();
          }
        },
        role: 'button' as const,
        tabIndex: 0,
        'aria-pressed': pinned === key,
        title:
          pinned === key
            ? 'Fijado en el gráfico. Haz clic para soltar.'
            : 'Haz clic para fijar esta métrica en el gráfico',
      };
    },
    [pinned],
  );

  const choose = (key: K) => {
    setSelected(key);
    if (pinned) setPinned(key);
  };

  return { selected, pinned, interaction, choose };
}

function AnimatedValue({ value, format }: { value: number; format: (n: number) => string }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{format(display)}</>;
}

function Sparkline({ points, active }: { points: number[]; active: boolean }) {
  const w = 96;
  const h = 34;
  if (points.length < 2) return <svg width={w} height={h} className={k.sparkline} aria-hidden="true" />;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);
  const coords = points.map((v, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / range) * (h - 8)]);
  const line = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)} ${h} L${coords[0][0].toFixed(1)} ${h} Z`;
  const [lx, ly] = coords[coords.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={`${k.sparkline} ${active ? k.sparklineActive : ''}`} aria-hidden="true">
      <path d={area} className={k.sparkArea} />
      <path d={line} className={k.sparkLine} />
      <circle cx={lx} cy={ly} r={3} className={k.sparkDot} />
    </svg>
  );
}

function GrowthBadge({ value }: { value: number }) {
  const dir = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const Icon = dir === 'up' ? FiTrendingUp : dir === 'down' ? FiTrendingDown : FiMinus;
  return (
    <span
      className={`${k.growthBadge} ${dir === 'up' ? k.growthUp : dir === 'down' ? k.growthDown : k.growthFlat}`}
      title="Variación respecto al periodo anterior"
    >
      <Icon size={12} />
      {value > 0 ? '+' : ''}
      {value.toFixed(1).replace('.', ',')}%
    </span>
  );
}

interface PinState<K extends string> {
  selected: K;
  pinned: K | null;
  interaction: (key: K) => Record<string, unknown>;
  choose: (key: K) => void;
}

export function KpiGrid<K extends string>({
  defs,
  pin,
  loading,
}: {
  defs: KpiDef<K>[];
  pin: PinState<K>;
  loading?: boolean;
}) {
  return (
    <section className={`${k.kpiGrid} adm-stagger`}>
      {loading
        ? times(defs.length || 4, (i) => (
            <div key={i} className={k.kpiCard} aria-hidden="true">
              <div className={k.kpiTopRow}>
                <Bone w={44} h={44} r={12} />
                <Bone w={64} h={22} r={999} />
              </div>
              <Bone w="55%" h={12} />
              <Bone w="70%" h={34} r={8} style={{ marginTop: 10 }} />
              <div className={k.kpiBottomRow}>
                <Bone w="50%" h={10} />
                <Bone w={96} h={34} r={8} />
              </div>
            </div>
          ))
        : defs.map((def) => {
            const Icon = def.icon;
            const isSelected = pin.selected === def.key;
            const isPinned = pin.pinned === def.key;
            return (
              <div
                key={def.key}
                className={`${k.kpiCard} ${isSelected ? k.kpiCardSelected : ''} ${isPinned ? k.kpiCardPinned : ''}`}
                {...pin.interaction(def.key)}
              >
                <div className={k.kpiTopRow}>
                  <div className={k.kpiIconBox}>
                    <Icon size={20} />
                  </div>
                  <div className={k.kpiTopRight}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={isPinned ? 'pin' : 'badge'}
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.2 }}
                      >
                        {isPinned ? (
                          <span className={k.kpiPinBadge}>
                            <BsPinAngleFill size={11} /> Fijado
                          </span>
                        ) : typeof def.growth === 'number' ? (
                          <GrowthBadge value={def.growth} />
                        ) : def.badge ? (
                          <span className={`${k.growthBadge} ${k.growthFlat}`}>{def.badge}</span>
                        ) : null}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>

                <div className={k.kpiLabel}>{def.title}</div>
                <div className={k.kpiValue}>
                  <AnimatedValue value={def.value} format={def.format} />
                </div>

                <div className={k.kpiBottomRow}>
                  <div className={k.kpiBottomText}>
                    <span className={k.kpiSubtext}>{def.sub}</span>
                    {def.link ? (
                      <button
                        type="button"
                        className={k.kpiLink}
                        onClick={(e) => {
                          e.stopPropagation();
                          def.link!.onClick();
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {def.link.label} <FiArrowUpRight size={13} />
                      </button>
                    ) : (
                      <span className={k.kpiVsLabel}>{def.foot ?? 'vs. periodo anterior'}</span>
                    )}
                  </div>
                  <Sparkline points={def.series.map((p) => p.value)} active={isSelected} />
                </div>
              </div>
            );
          })}
    </section>
  );
}

export function KpiChartPanel<K extends string>({
  defs,
  pin,
  period,
  loading,
  icon: TitleIcon,
  title,
  className = '',
  emptyText = 'Aún no hay datos para este periodo.',
}: {
  defs: KpiDef<K>[];
  pin: PinState<K>;
  period: string;
  loading?: boolean;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  /** Título del panel; por defecto "Evolución de <métrica>". */
  title?: string;
  className?: string;
  emptyText?: string;
}) {
  const def = defs.find((d) => d.key === pin.selected) ?? defs[0];
  const series = def?.series ?? [];
  const total = def?.chartTotal ?? series.reduce((a, p) => a + p.value, 0);
  const growth = def?.growth;

  return (
    <div className={`${k.panelCard} ${k.chartPanel} ${className}`}>
      <div className={k.cardHeader}>
        <div className={k.cardTitleGroup}>
          <h3>
            <TitleIcon size={17} className={k.cardTitleIcon} />
            {title ?? `Evolución de ${def?.chartTitle.toLowerCase() ?? ''}`}
          </h3>
          <span>
            {PERIOD_LABELS[period]} · {def?.chartTitle} · métrica {pin.pinned ? 'fijada' : 'seleccionada'}
          </span>
        </div>

        <FancySelect
          size="sm"
          align="right"
          menuMinWidth={220}
          className={k.metricSelect}
          ariaLabel="Métrica del gráfico"
          icon={<span className={k.metricDot} />}
          value={pin.selected}
          onChange={(v) => pin.choose(v as K)}
          options={defs.map((d) => ({ value: d.key, label: d.chartTitle, text: d.chartTitle }))}
        />
      </div>

      <div className={k.chartContainer}>
        {loading ? (
          <div className={k.chartSkeleton} aria-hidden="true">
            <Bone w={180} h={30} r={8} />
            <div className={k.chartSkeletonBars}>
              {times(12, (i) => (
                <Bone
                  key={i}
                  h={`${30 + ((i * 37) % 60)}%`}
                  r="8px 8px 3px 3px"
                  style={{ flex: '1 1 0', width: 'auto', minWidth: 0 }}
                />
              ))}
            </div>
          </div>
        ) : def && series.length > 0 ? (
          <MetricBarChart
            metricKey={`${def.key}-${period}`}
            metricTitle={`${def.chartTitle} · total del periodo`}
            unit=""
            zeroBased
            itemNoun={PERIOD_NOUN[period] ?? 'Tramo'}
            formatValue={def.format}
            formatTick={def.tick ?? def.format}
            summaryValue={total}
            {...(typeof growth === 'number'
              ? {
                  deltaDirection: growth > 0 ? ('up' as const) : growth < 0 ? ('down' as const) : ('flat' as const),
                  deltaText: `${growth > 0 ? '+' : ''}${growth.toFixed(1).replace('.', ',')}% vs. periodo anterior`,
                }
              : {})}
            data={series.map((p, i) => ({ id: `${p.label}-${i}`, fecha: p.label, value: Number(p.value || 0) }))}
          />
        ) : (
          <div className={k.emptyState}>
            <FiInbox size={26} />
            <p>{emptyText}</p>
          </div>
        )}
      </div>

      <div className={k.chartFooterHint}>
        <FiInfo size={13} />
        <span>
          {pin.pinned
            ? `${defs.find((d) => d.key === pin.pinned)?.title} está fijado. Haz clic de nuevo en su tarjeta para soltarlo.`
            : 'Pasa el cursor por los KPIs para cambiar el gráfico, haz clic en uno para fijarlo y pasa el cursor por las barras para ver cada tramo.'}
        </span>
      </div>
    </div>
  );
}
