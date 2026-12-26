'use client';

/**
 * Métricas del Espacio del Coach para los KPIs interactivos (KpiGrid +
 * KpiChartPanel del panel admin). Se calculan en el cliente a partir de
 * `allClasses` del endpoint /user/staff/dashboard, sin tocar el backend.
 */

import { useEffect, useState } from 'react';
import { animate } from 'framer-motion';
import { FiCalendar, FiCheckCircle, FiUser, FiUsers } from 'react-icons/fi';
import { buildBuckets, growthPct, int, type KpiDef } from '@/app/admin/_components/AdminKpi';

export type StaffMetricKey = 'classes' | 'enrolled' | 'attendance' | 'personal';

type Bucket = { start: Date; end: Date; label: string };

interface StaffClass {
  date?: string;
  status?: string;
  isPersonal?: boolean;
  type?: string;
  enrolledCount?: number;
  attendedCount?: number;
}

/** "2026-11-25" -> Date local (sin desfase por zona horaria). */
const parseIsoDay = (iso?: string) => {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

/** Fecha de referencia del periodo anterior (mismo largo que el actual). */
function previousNow(period: string, now: Date) {
  const prev = new Date(now);
  if (period === '1y') prev.setFullYear(prev.getFullYear() - 1);
  else if (period === '90d') prev.setDate(prev.getDate() - 13 * 7);
  else prev.setDate(prev.getDate() - (period === '7d' ? 7 : 30));
  return prev;
}

const isPersonal = (c: StaffClass) => Boolean(c.isPersonal || c.type === 'Personal');

function aggregate(classes: StaffClass[], buckets: Bucket[]) {
  const rows = buckets.map((b) => ({
    label: b.label,
    classes: 0,
    enrolled: 0,
    personal: 0,
    attended: 0,
    rolled: 0,
  }));
  classes.forEach((c) => {
    const d = parseIsoDay(c.date);
    if (!d || c.status === 'cancelled') return;
    const idx = buckets.findIndex((b) => d >= b.start && d < b.end);
    if (idx < 0) return;
    const r = rows[idx];
    const enrolled = Number(c.enrolledCount || 0);
    r.classes += 1;
    r.enrolled += enrolled;
    if (isPersonal(c)) r.personal += 1;
    if (c.status === 'completed' && c.attendedCount !== undefined && enrolled > 0) {
      r.attended += Number(c.attendedCount || 0);
      r.rolled += enrolled;
    }
  });
  const sum = (k: 'classes' | 'enrolled' | 'personal' | 'attended' | 'rolled') =>
    rows.reduce((a, r) => a + r[k], 0);
  const attendancePct = (att: number, rolled: number) => (rolled > 0 ? Math.round((att / rolled) * 100) : 0);
  return {
    rows,
    totals: {
      classes: sum('classes'),
      enrolled: sum('enrolled'),
      personal: sum('personal'),
      attendance: attendancePct(sum('attended'), sum('rolled')),
    },
    attendanceSeries: rows.map((r) => ({ label: r.label, value: attendancePct(r.attended, r.rolled) })),
  };
}

const pct = (n: number) => `${Math.round(n || 0)}%`;

export function buildStaffKpis(classes: StaffClass[], period: string): KpiDef<StaffMetricKey>[] {
  const now = new Date();
  const cur = aggregate(classes, buildBuckets(period, now));
  const prev = aggregate(classes, buildBuckets(period, previousNow(period, now)));

  return [
    {
      key: 'classes',
      title: 'Clases dictadas',
      chartTitle: 'Clases',
      sub: 'Grupales y sesiones 1 a 1',
      icon: FiCalendar,
      value: cur.totals.classes,
      series: cur.rows.map((r) => ({ label: r.label, value: r.classes })),
      format: int,
      growth: growthPct(cur.totals.classes, prev.totals.classes),
    },
    {
      key: 'enrolled',
      title: 'Alumnos inscritos',
      chartTitle: 'Inscritos',
      sub: 'Cupos tomados en tus clases',
      icon: FiUsers,
      value: cur.totals.enrolled,
      series: cur.rows.map((r) => ({ label: r.label, value: r.enrolled })),
      format: int,
      growth: growthPct(cur.totals.enrolled, prev.totals.enrolled),
    },
    {
      key: 'attendance',
      title: 'Asistencia promedio',
      chartTitle: 'Asistencia',
      sub: 'Presentes / inscritos al pasar lista',
      icon: FiCheckCircle,
      value: cur.totals.attendance,
      series: cur.attendanceSeries,
      format: pct,
      chartTotal: cur.totals.attendance,
      growth: growthPct(cur.totals.attendance, prev.totals.attendance),
    },
    {
      key: 'personal',
      title: 'Sesiones 1 a 1',
      chartTitle: 'Sesiones 1 a 1',
      sub: 'Sesiones privadas Plan Advance',
      icon: FiUser,
      value: cur.totals.personal,
      series: cur.rows.map((r) => ({ label: r.label, value: r.personal })),
      format: int,
      growth: growthPct(cur.totals.personal, prev.totals.personal),
    },
  ];
}

/** Número que sube animado desde 0 (mismo easing que los KPIs del admin). */
export function AnimatedNumber({
  value,
  format = (n: number) => String(Math.round(n)),
}: {
  value: number;
  format?: (n: number) => string;
}) {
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
