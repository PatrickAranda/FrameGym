'use client';

import { API_BASE_URL } from '@/lib/api-config';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import NavbarAdmin from '../../components/NavbarAdmin';
import FancySelect from '../../components/ui/FancySelect';
import Bone, { times } from '../../components/skeleton/Bone';
import {
  KpiChartPanel,
  KpiGrid,
  PERIOD_LABELS,
  clp,
  compactClp,
  int,
  useKpiPin,
  type KpiDef,
  type SeriesPoint,
} from '../_components/AdminKpi';
import styles from './DashboardAdmin.module.css';
import {
  FiDollarSign,
  FiUsers,
  FiFileText,
  FiShoppingCart,
  FiActivity,
  FiChevronRight,
  FiMapPin,
  FiTruck,
  FiGrid,
  FiCalendar,
  FiArrowUpRight,
  FiTarget,
  FiClock,
  FiInbox,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

const API_TIENDA = `${API_BASE_URL}/tienda`;

type MetricKey = 'revenue' | 'members' | 'orders' | 'pickup';

interface DashboardMetrics {
  totalRevenue: number;
  activeMembers: number;
  totalOrders: number;
  pickupOrdersCount: number;
  newMembers?: number;
  growthPercentage: number;
  growth?: Partial<Record<MetricKey, number>>;
  series?: Partial<Record<MetricKey, SeriesPoint[]>>;
  chartData?: SeriesPoint[];
}

interface ActivityItem {
  id?: string;
  initials: string;
  name: string;
  action: string;
  time: string;
  bg?: string;
  color?: string;
}

const METRICS: Record<
  MetricKey,
  {
    title: string;
    chartTitle: string;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    format: (n: number) => string;
    tick: (n: number) => string;
    link?: { path: string; label: string };
  }
> = {
  revenue: {
    title: 'Ingresos totales',
    chartTitle: 'Ingresos',
    sub: 'Ventas de tienda en el periodo',
    icon: FiDollarSign,
    format: clp,
    tick: compactClp,
  },
  members: {
    title: 'Miembros con plan',
    chartTitle: 'Altas de membresía',
    sub: 'Suscripciones vigentes',
    icon: FiUsers,
    format: int,
    tick: int,
    link: { path: '/admin/usuarios', label: 'Ver usuarios' },
  },
  orders: {
    title: 'Pedidos totales',
    chartTitle: 'Pedidos',
    sub: 'Pedidos de tienda en el periodo',
    icon: FiFileText,
    format: int,
    tick: int,
    link: { path: '/admin/pedidos', label: 'Gestionar pedidos' },
  },
  pickup: {
    title: 'Pedidos por retiro',
    chartTitle: 'Retiros en sucursal',
    sub: 'Retiro en sucursal con QR',
    icon: FiMapPin,
    format: int,
    tick: int,
    link: { path: '/admin/punto-retiro', label: 'Ir a Punto de Retiro' },
  },
};

const METRIC_ORDER: MetricKey[] = ['revenue', 'members', 'orders', 'pickup'];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [period, setPeriod] = useState('30d');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

  // Interacción KPI <-> gráfico (igual que en Progreso)
  const pin = useKpiPin<MetricKey>('revenue');

  useEffect(() => {
    let cancelled = false;
    const fetchMetrics = async () => {
      setMetricsLoading(true);
      try {
        const res = await apiFetch(`${API_TIENDA}/metrics?period=${period}`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setMetrics(data);
        }
      } catch (err) {
        console.error('Error cargando métricas:', err);
      } finally {
        if (!cancelled) setMetricsLoading(false);
      }
    };
    fetchMetrics();
    return () => {
      cancelled = true;
    };
  }, [period]);

  useEffect(() => {
    const fetchActivity = async () => {
      try {
        const res = await apiFetch(`${API_TIENDA}/activity`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setRecentActivity(data);
        }
      } catch (e) {
        console.error('Error cargando actividad reciente:', e);
      } finally {
        setActivityLoading(false);
      }
    };
    fetchActivity();
  }, []);

  const values: Record<MetricKey, number> = {
    revenue: Number(metrics?.totalRevenue || 0),
    members: Number(metrics?.activeMembers || 0),
    orders: Number(metrics?.totalOrders || 0),
    pickup: Number(metrics?.pickupOrdersCount || 0),
  };

  const growth: Record<MetricKey, number> = {
    revenue: Number(metrics?.growth?.revenue ?? metrics?.growthPercentage ?? 0),
    members: Number(metrics?.growth?.members ?? 0),
    orders: Number(metrics?.growth?.orders ?? 0),
    pickup: Number(metrics?.growth?.pickup ?? 0),
  };

  const series = useMemo<Record<MetricKey, SeriesPoint[]>>(
    () => ({
      revenue: metrics?.series?.revenue ?? metrics?.chartData ?? [],
      members: metrics?.series?.members ?? [],
      orders: metrics?.series?.orders ?? [],
      pickup: metrics?.series?.pickup ?? [],
    }),
    [metrics],
  );

  const kpiDefs: KpiDef<MetricKey>[] = METRIC_ORDER.map((key) => {
    const meta = METRICS[key];
    return {
      key,
      title: meta.title,
      chartTitle: meta.chartTitle,
      sub: meta.sub,
      icon: meta.icon,
      value: values[key],
      series: series[key],
      format: meta.format,
      tick: meta.tick,
      growth: growth[key],
      chartTotal: key === 'members' ? Number(metrics?.newMembers ?? 0) : undefined,
      link: meta.link ? { label: meta.link.label, onClick: () => router.push(meta.link!.path) } : undefined,
    };
  });

  const goalTarget = 15000000;
  const goalPercentage = Math.min(100, Math.round((values.revenue / goalTarget) * 100));
  const circleRadius = 40;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circleCircumference - (goalPercentage / 100) * circleCircumference;

  const showSkeleton = metricsLoading && !metrics;

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin adminName="Administrador" onLogout={() => router.push('/login')} />

      <div className={styles.mainViewport}>
        <main className={`${styles.dashboardContent} fg-page-enter`} aria-busy={showSkeleton}>
          {/* ---------- CABECERA ---------- */}
          <div className={styles.sectionHeaderRow}>
            <div className="adm-title-row">
              <span className="adm-title-icon" aria-hidden="true">
                <FiGrid size={22} />
              </span>
              <div className={styles.sectionHeading}>
                <span className={styles.headingKicker}>Panel de control</span>
                <h2>Resumen general</h2>
                <p>Monitorea el rendimiento financiero y operativo en tiempo real.</p>
              </div>
            </div>

            <div className={styles.periodWrap}>
              <FancySelect
                size="sm"
                align="right"
                menuMinWidth={200}
                className={styles.periodSelect}
                ariaLabel="Periodo del resumen"
                icon={<FiCalendar size={14} />}
                value={period}
                onChange={setPeriod}
                options={Object.entries(PERIOD_LABELS).map(([value, label]) => ({
                  value,
                  label,
                  text: label,
                }))}
              />
            </div>
          </div>

          {/* ---------- KPIs ---------- */}
          <KpiGrid defs={kpiDefs} pin={pin} loading={showSkeleton} />

          {/* ---------- GRÁFICO + ACTIVIDAD ---------- */}
          <section className={styles.middleGrid}>
            <KpiChartPanel
              defs={kpiDefs}
              pin={pin}
              period={period}
              icon={FiActivity}
              loading={showSkeleton || (metricsLoading && !metrics)}
            />

            {/* ACTIVIDAD RECIENTE -> /admin/pedidos */}
            <div className={`${styles.panelCard} ${styles.activityPanel}`}>
              <div className={styles.cardHeader}>
                <div className={styles.cardTitleGroup}>
                  <h3>
                    <FiClock size={17} className={styles.cardTitleIcon} />
                    Actividad reciente
                  </h3>
                  <span>Haz clic en un pedido para abrir el historial de ventas</span>
                </div>
                <button
                  type="button"
                  className={styles.viewAllLink}
                  onClick={() => router.push('/admin/pedidos')}
                >
                  Ver todo <FiChevronRight size={14} />
                </button>
              </div>

              <div className={`${styles.activityList} adm-scroll`}>
                {activityLoading ? (
                  times(6, (i) => (
                    <div key={i} className={styles.activityItem} aria-hidden="true">
                      <div className={styles.activityLeft}>
                        <Bone w={40} h={40} circle />
                        <div className={styles.activityText}>
                          <Bone w={130} h={12} />
                          <Bone w={190} h={10} style={{ marginTop: 6 }} />
                        </div>
                      </div>
                      <Bone w={56} h={10} />
                    </div>
                  ))
                ) : recentActivity.length > 0 ? (
                  recentActivity.map((item, idx) => {
                    const isPickup = /retiro/i.test(item.action);
                    return (
                      <motion.button
                        type="button"
                        key={item.id ?? idx}
                        className={styles.activityItem}
                        onClick={() => router.push('/admin/pedidos')}
                        title="Ir al historial de pedidos y ventas"
                        initial={{ opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.15 + idx * 0.05, duration: 0.35 }}
                      >
                        <div className={styles.activityLeft}>
                          <div
                            className={`${styles.activityAvatar} ${
                              isPickup ? styles.avatarPickup : styles.avatarDelivery
                            }`}
                          >
                            {item.initials}
                            <span className={styles.activityTypeIcon}>
                              {isPickup ? <FiMapPin size={10} /> : <FiTruck size={10} />}
                            </span>
                          </div>
                          <div className={styles.activityText}>
                            <strong>{item.name}</strong>
                            <span>{item.action}</span>
                          </div>
                        </div>
                        <span className={styles.activityTime}>{item.time}</span>
                      </motion.button>
                    );
                  })
                ) : (
                  <div className={styles.emptyState}>
                    <FiInbox size={26} />
                    <p>No hay actividad reciente registrada.</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ---------- ACCESOS RÁPIDOS + OBJETIVO ---------- */}
          <section className={styles.bottomGrid}>
            <div className={styles.panelCard}>
              <div className={styles.cardHeader}>
                <div className={styles.cardTitleGroup}>
                  <h3>
                    <FiArrowUpRight size={17} className={styles.cardTitleIcon} />
                    Accesos rápidos
                  </h3>
                  <span>Gestiona las áreas principales</span>
                </div>
              </div>

              <div className={`${styles.quickAccessGrid} adm-stagger`}>
                {[
                  { label: 'Productos', sub: 'Inventario y promos', path: '/admin/tienda', icon: FiShoppingCart },
                  { label: 'Pedidos', sub: 'Envíos BlueExpress', path: '/admin/pedidos', icon: FiFileText },
                  { label: 'Punto de Retiro', sub: 'Validar QR', path: '/admin/punto-retiro', icon: FiMapPin },
                  { label: 'Rutinas', sub: 'Gestionar', path: '/admin/rutinas', icon: FiActivity },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      className={styles.quickCardBtn}
                      onClick={() => router.push(item.path)}
                    >
                      <div className={styles.quickCardLeft}>
                        <div className={styles.quickIconWrap}>
                          <Icon size={17} />
                        </div>
                        <div className={styles.quickCardInfo}>
                          <strong>{item.label}</strong>
                          <span>{item.sub}</span>
                        </div>
                      </div>
                      <FiChevronRight size={16} className={styles.quickChevron} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.goalCard}>
              <div>
                <span className={styles.goalTag}>
                  <FiTarget size={13} /> Objetivo mensual
                </span>
                <div className={styles.goalPercentBig}>
                  {showSkeleton ? <Bone w={110} h={40} r={8} /> : `${goalPercentage}%`}
                </div>
                <div className={styles.goalSub}>
                  {clp(values.revenue)} de {clp(goalTarget)}
                </div>
                <div className={styles.goalBar}>
                  <motion.span
                    className={styles.goalBarFill}
                    initial={{ width: 0 }}
                    animate={{ width: `${goalPercentage}%` }}
                    transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>

              <div className={styles.goalRingWrapper}>
                <svg width="100" height="100" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r={circleRadius} className={styles.goalRingTrack} strokeWidth="8" />
                  <motion.circle
                    cx="50"
                    cy="50"
                    r={circleRadius}
                    className={styles.goalRingFill}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circleCircumference}
                    initial={{ strokeDashoffset: circleCircumference }}
                    animate={{ strokeDashoffset }}
                    transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
                    transform="rotate(-90 50 50)"
                  />
                </svg>
                <div className={styles.goalRingLabel}>{goalPercentage}%</div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
