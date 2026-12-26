'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import NavbarStaff, { StaffTab } from '@/app/components/NavbarStaff';
import Toast from '@/app/components/toast/Toast';
import FancySelect from '@/app/components/ui/FancySelect';
import {
  KpiChartPanel,
  KpiGrid,
  PERIOD_LABELS,
  type KpiDef,
  useKpiPin,
} from '@/app/admin/_components/AdminKpi';
import StaffSkeleton from '../_components/StaffSkeleton';
import { AnimatedNumber, buildStaffKpis, type StaffMetricKey } from '../_components/staffMetrics';
import styles from './StaffDashboard.module.css';
import {
  FiCalendar,
  FiUsers,
  FiMapPin,
  FiBell,
  FiArrowUpRight,
  FiPlus,
  FiTrash2,
  FiX,
  FiAlertTriangle,
  FiActivity,
  FiCheck,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiPlay,
  FiClock,
  FiCheckSquare,
  FiFileText,
  FiRadio,
  FiStar,
  FiGrid,
  FiTrendingUp,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const DRAGGABLE_CLASS_TYPES = [
  { id: 'GAP', label: 'Clases de GAP', defaultDuration: 50, defaultSpots: 15, color: '#f5b921' },
  { id: 'Aeróbico', label: 'Clases de Aeróbico', defaultDuration: 60, defaultSpots: 20, color: '#38bdf8' },
  { id: 'Zumba', label: 'Clases de Zumba', defaultDuration: 60, defaultSpots: 25, color: '#f472b6' },
  { id: 'Pilates', label: 'Clases de Pilates', defaultDuration: 50, defaultSpots: 12, color: '#a78bfa' },
  { id: 'Boxeo', label: 'Clases de Boxeo', defaultDuration: 60, defaultSpots: 16, color: '#fb923c' },
  { id: 'Kick Boxing', label: 'Clases de Kick Boxing', defaultDuration: 60, defaultSpots: 16, color: '#34d399' },
];

const BASE_HOURS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '16:00',
  '17:00',
  '18:00',
  '18:30',
  '19:00',
  '20:00',
];

function formatSecondsToMMSS(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function StaffDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<StaffTab>('dashboard');
  const [coachUid, setCoachUid] = useState<string>('');
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [scheduleClasses, setScheduleClasses] = useState<any[]>([]);

  const [weekOffset, setWeekOffset] = useState<number>(0);

  // Periodo y métrica fijada del gráfico interactivo (misma interacción que el admin)
  const [period, setPeriod] = useState<string>('30d');
  const pin = useKpiPin<StaffMetricKey>('classes');

  // Estado del Monitor de Clases en Vivo
  const [monitorDate, setMonitorDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [activeMonitorClassId, setActiveMonitorClassId] = useState<string>('');
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>({});
  const [remainingSecondsMap, setRemainingSecondsMap] = useState<Record<string, number>>({});
  const [emergencyModalClass, setEmergencyModalClass] = useState<any>(null);
  const [emergencyReason, setEmergencyReason] = useState('');

  // Drag & Drop y Modal de Creación de Clase
  const [draggedType, setDraggedType] = useState<any>(null);
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [submittingClass, setSubmittingClass] = useState(false);
  const [newClassForm, setNewClassForm] = useState({
    type: 'Boxeo',
    title: 'Clases de Boxeo',
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    durationMinutes: 60,
    maxSpots: 16,
    room: 'Sala Funcional',
  });

  // Modal Cancelar Clase por Fuerza Mayor
  const [classToCancel, setClassToCancel] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Modal para Aprobar / Rechazar Solicitud de Sesión Privada con Comentario
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [selectedRequestStudent, setSelectedRequestStudent] = useState<any>(null);
  const [respondingSession, setRespondingSession] = useState(false);
  const [sessionDecisionForm, setSessionDecisionForm] = useState({
    requestId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    durationMinutes: 60,
    objective: 'Sesión de entrenamiento personalizado',
    coachComment: '',
  });

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    // El propio Toast controla su duración y su animación de salida.
    setToast({ show: true, message, type });
  };


  const fetchAllCoachData = async (silent = false) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const dData = await res.json();
        setDashboardData(dData);
        setScheduleClasses(dData.allClasses || []);
      }
    } catch (error) {
      if (!silent) {
        console.error('Error conectando con el backend:', error);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }
      setCoachUid(user.uid);
      await fetchAllCoachData();
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    if (!coachUid) return;
    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchAllCoachData(true);
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [coachUid]);

  useEffect(() => {
    const inProgressClasses = scheduleClasses.filter((c) => c.status === 'in_progress');
    if (inProgressClasses.length === 0) return;

    const timer = setInterval(() => {
      const nowMs = Date.now();
      const nextRemaining: Record<string, number> = {};

      inProgressClasses.forEach((cls) => {
        const startMs = cls.startedAt ? new Date(cls.startedAt).getTime() : nowMs;
        const durationSec = Number(cls.durationMinutes || 60) * 60;
        const elapsedSec = Math.floor((nowMs - startMs) / 1000);
        const leftSec = Math.max(0, durationSec - elapsedSec);
        nextRemaining[cls.id] = leftSec;

        if (leftSec === 0) {
          handleFinishMonitorClass(cls, false);
        }
      });

      setRemainingSecondsMap(nextRemaining);
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleClasses, attendanceMap]);

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/login');
  };

  const weekDays = useMemo(() => {
    const base = new Date();
    base.setDate(base.getDate() + weekOffset * 7);
    const dayOfWeek = base.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(base);
    monday.setDate(base.getDate() + diffToMonday);

    return Array.from({ length: 6 }).map((_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('es-CL', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      });
      return { iso, label };
    });
  }, [weekOffset]);

  const hoursGrid = useMemo(() => {
    const set = new Set<string>(BASE_HOURS);
    scheduleClasses.forEach((c) => {
      if (c.startTime) set.add(c.startTime);
    });
    return Array.from(set).sort();
  }, [scheduleClasses]);

  const monitorDayClasses = useMemo(() => {
    return scheduleClasses.filter((c) => c.date === monitorDate && c.status !== 'cancelled');
  }, [scheduleClasses, monitorDate]);

  const todayUpcomingClasses = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    return scheduleClasses
      .filter((c) => c.date === todayIso && c.status !== 'cancelled' && c.status !== 'completed')
      .map((c) => ({
        ...c,
        sessionKind: c.isPersonal ? 'Sesión personal 1 a 1' : 'Clase grupal',
        availableSpots: Math.max(0, Number(c.maxSpots ?? 15) - Number(c.enrolledCount ?? 0)),
      }));
  }, [scheduleClasses]);

  const initializeAttendanceForClass = (cls: any) => {
    setActiveMonitorClassId(cls.id);
    const nextMap = { ...attendanceMap };
    const enrolledList = cls.enrolledStudentsDetails || [];
    enrolledList.forEach((stu: any) => {
      const key = `${cls.id}_${stu.uid}`;
      if (nextMap[key] === undefined) {
        nextMap[key] = true;
      }
    });
    setAttendanceMap(nextMap);
  };

  const handleStartMonitorClass = async (cls: any) => {
    if (!auth.currentUser) return;
    initializeAttendanceForClass(cls);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/classes/${cls.id}/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        showToast(
          `¡Clase "${cls.title}" iniciada! Cronómetro activo, cupos cerrados y correo enviado a la sede.`,
          'success',
        );
        await fetchAllCoachData();
      }
    } catch {
      showToast('No se pudo iniciar la clase', 'error');
    }
  };

  const handleFinishMonitorClass = async (
    cls: any,
    isEmergency = false,
    customReason = '',
  ) => {
    if (!auth.currentUser) return;
    const enrolledList = cls.enrolledStudentsDetails || [];
    const presentStudentUids: string[] = [];
    const absentStudentUids: string[] = [];

    enrolledList.forEach((stu: any) => {
      const key = `${cls.id}_${stu.uid}`;
      const isPresent = attendanceMap[key] !== false;
      if (isPresent) presentStudentUids.push(stu.uid);
      else absentStudentUids.push(stu.uid);
    });

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/classes/${cls.id}/finish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          presentStudentUids,
          absentStudentUids,
          isEmergency,
          emergencyReason: customReason,
        }),
      });

      if (res.ok) {
        showToast(
          isEmergency
            ? `Clase terminada por fuerza mayor. Asistencia guardada en el KPI del Dashboard.`
            : `Clase "${cls.title}" completada. Asistencia reflejada en tu Dashboard.`,
          'success',
        );
        setEmergencyModalClass(null);
        setEmergencyReason('');
        await fetchAllCoachData();
      }
    } catch {
      showToast('Error al finalizar y guardar asistencia', 'error');
    }
  };

  const handleDropOnSlot = (dateIso: string, hourStr: string) => {
    if (!draggedType) return;
    setNewClassForm({
      type: draggedType.id,
      title: draggedType.label,
      date: dateIso,
      startTime: hourStr,
      durationMinutes: draggedType.defaultDuration,
      maxSpots: draggedType.defaultSpots,
      room: `Sala ${draggedType.id}`,
    });
    setIsClassModalOpen(true);
    setDraggedType(null);
  };

  const handleCreateClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setSubmittingClass(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/classes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newClassForm),
      });

      if (!res.ok) throw new Error('Error al crear la clase');
      const created = await res.json();

      showToast(
        `¡${created.title} agendada en ${branchName}! Se notificó por correo a la sede.`,
        'success',
      );
      setIsClassModalOpen(false);
      await fetchAllCoachData();
    } catch {
      showToast('Error al crear la clase', 'error');
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleCancelClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classToCancel || !auth.currentUser) return;
    setCancelling(true);

    const targetId = classToCancel.id;

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/classes/${targetId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: cancelReason || 'Motivo de fuerza mayor',
        }),
      });

      if (!res.ok) throw new Error('Error al cancelar clase');

      setScheduleClasses((prev) => prev.filter((c) => c.id !== targetId));
      setClassToCancel(null);
      setCancelReason('');

      showToast(
        `Clase eliminada del horario. Se notificó por correo a los usuarios de ${branchName}.`,
        'success',
      );
      await fetchAllCoachData();
    } catch {
      showToast('No se pudo cancelar la clase', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const openReviewSessionModal = (student: any, req?: any) => {
    setSelectedRequestStudent(student);
    setSessionDecisionForm({
      requestId: req?.id || '',
      date: req?.requestedDate || new Date().toISOString().split('T')[0],
      startTime: req?.requestedTime || '10:00',
      durationMinutes: Number(req?.durationMinutes || 60),
      objective: req?.objective || 'Sesión de entrenamiento personalizado',
      coachComment: req?.coachComment || '',
    });
    setSessionModalOpen(true);
  };

  const handleRespondSessionRequest = async (status: 'confirmed' | 'rejected') => {
    if (!selectedRequestStudent || !auth.currentUser || respondingSession) return;
    setRespondingSession(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/staff/sessions/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestId: sessionDecisionForm.requestId,
          studentUid: selectedRequestStudent.uid,
          studentName: selectedRequestStudent.nombre,
          status,
          date: sessionDecisionForm.date,
          startTime: sessionDecisionForm.startTime,
          durationMinutes: sessionDecisionForm.durationMinutes,
          notes: sessionDecisionForm.objective,
          coachComment: sessionDecisionForm.coachComment,
        }),
      });

      if (!res.ok) throw new Error('Error al responder solicitud');

      showToast(
        status === 'confirmed'
          ? `¡Sesión con ${selectedRequestStudent.nombre} aprobada y agregada al horario!`
          : `Solicitud rechazada. Se envió un correo automático a ${selectedRequestStudent.nombre}.`,
        'success',
      );
      setSessionModalOpen(false);
      await fetchAllCoachData();
    } catch {
      showToast('Error al procesar la solicitud de sesión privada', 'error');
    } finally {
      setRespondingSession(false);
    }
  };

  const staffKpiDefs: KpiDef<StaffMetricKey>[] = useMemo(
    () => buildStaffKpis(scheduleClasses, period),
    [scheduleClasses, period],
  );

  if (loading) {
    return <StaffSkeleton />;
  }

  const coach = dashboardData?.coach || {};
  const staffFullName = coach.nombreCompleto || 'Coach FrameGym';
  const staffFirstName = coach.nombre || 'Coach';
  const staffRole = coach.cargo || 'Entrenador Staff';
  const branchName = coach.branchName || 'Frame Gym Batuco';
  const branchLocation = coach.branchLocation || 'Garibaldi 474, Lampa';

  const kpis = dashboardData?.kpis || {};
  const prevClass = kpis?.previousClass || {
    percentage: 80,
    attended: 12,
    enrolled: 15,
    title: 'Entrenamiento funcional',
    dateLabel: 'Sesión anterior · 18:00',
    absentCount: 3,
  };
  const students = dashboardData?.students || [];
  const allSessionRequests = dashboardData?.sessionRequests || [];
  const pendingSessionRequests = allSessionRequests.filter((r: any) => r.status === 'pending');
  const approvedSessionRequests = allSessionRequests.filter((r: any) => r.status === 'confirmed');
  const inProgressCount = scheduleClasses.filter((c) => c.status === 'in_progress').length;

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, prevClass.percentage || 0) / 100) * circumference;

  return (
    <div className={styles.adminLayout}>
      <NavbarStaff
        activeTab={activeView}
        onSelectTab={setActiveView}
        staffName={staffFullName}
        staffRole={staffRole}
        branchName={branchName}
        branchLocation={branchLocation}
        unreadChats={pendingSessionRequests.length}
        activeMonitorCount={inProgressCount}
        onLogout={handleLogout}
      />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
          <span className="adm-title-icon" aria-hidden="true" key={activeView}>
            {activeView === 'dashboard' ? (
              <FiGrid size={22} />
            ) : activeView === 'clases' ? (
              <FiCalendar size={22} />
            ) : activeView === 'monitor' ? (
              <FiPlay size={22} />
            ) : (
              <FiUsers size={22} />
            )}
          </span>
          <div className={styles.greetingBlock}>
            <span className={styles.greetingSub}>
              Mi espacio ›{' '}
              {activeView === 'dashboard'
                ? 'Dashboard'
                : activeView === 'clases'
                ? 'Clases y sesiones'
                : activeView === 'monitor'
                ? 'Monitor de clases en vivo'
                : 'Alumnos y Sesiones Privadas'}
            </span>
            <h1 className={styles.greetingTitle}>
              {branchName} — <span className={styles.goldAccentText}>{branchLocation}</span>
            </h1>
          </div>
          </div>

          <div className={styles.topActions}>
            <div className={styles.dateBadge}>
              <FiCalendar size={14} className={styles.goldIcon} />
              <span>
                {new Date().toLocaleDateString('es-CL', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>

            <button
              type="button"
              className={styles.notifBtn}
              onClick={() => setActiveView('alumnos')}
              title="Ver solicitudes de sesiones privadas"
            >
              <FiBell size={18} />
              {pendingSessionRequests.length > 0 && <span className={styles.notifDot} />}
            </button>
          </div>
        </header>

        {/* ===============================================================
            VISTA 1: DASHBOARD DEL COACH (SOLO CLASES DE HOY)
           =============================================================== */}
        {activeView === 'dashboard' && (
          <main className={`${styles.dashboardContent} fg-page-enter`}>
            <div className={styles.sectionHeaderRow}>
              <div className={styles.sectionHeading}>
                <h2>Todo listo para entrenar, {staffFirstName}.</h2>
                <p>
                  Sede activa: <strong>{branchName}</strong> ({branchLocation}) · Tienes{' '}
                  {todayUpcomingClasses.length} clases hoy y {students.length} alumnos con{' '}
                  <strong>PLAN ADVANCE</strong> en tu sucursal.
                </p>
              </div>

              <div className={styles.headerActionsRow}>
                <FancySelect
                  size="sm"
                  align="right"
                  menuMinWidth={200}
                  className={styles.periodSelect}
                  ariaLabel="Periodo de las métricas"
                  icon={<FiCalendar size={14} />}
                  value={period}
                  onChange={setPeriod}
                  options={Object.entries(PERIOD_LABELS).map(([value, label]) => ({
                    value,
                    label,
                    text: label,
                  }))}
                />
                <button
                  type="button"
                  className={styles.secondaryOutlineBtn}
                  onClick={() => setActiveView('monitor')}
                >
                  <FiPlay size={15} />
                  <span>Ir al Monitor de Clases</span>
                </button>
                <button
                  type="button"
                  className={styles.goldPrimaryBtn}
                  onClick={() => setActiveView('clases')}
                >
                  <FiCalendar size={16} />
                  <span>Ver mi agenda</span>
                </button>
              </div>
            </div>

            <KpiGrid defs={staffKpiDefs} pin={pin} />

            <section className={styles.chartRow}>
              <KpiChartPanel
                defs={staffKpiDefs}
                pin={pin}
                period={period}
                icon={FiTrendingUp}
                emptyText="Aún no tienes clases registradas en este periodo."
              />

              <div className={styles.sideStack}>
                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Asistencia de la clase anterior</span>
                    <span className={styles.kpiTrendBadge}>
                      <FiCheckCircle size={12} /> Clase finalizada
                    </span>
                  </div>

                  <div className={styles.attendanceBodyRow}>
                    <div className={styles.donutChartBox}>
                      <svg width="88" height="88" viewBox="0 0 88 88">
                        <circle
                          cx="44"
                          cy="44"
                          r={radius}
                          fill="transparent"
                          className={styles.donutTrack}
                          strokeWidth="7"
                        />
                        <circle
                          cx="44"
                          cy="44"
                          r={radius}
                          fill="transparent"
                          className={styles.donutValue}
                          strokeWidth="7"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          strokeLinecap="round"
                          transform="rotate(-90 44 44)"
                          style={{ ['--donut-from' as string]: circumference }}
                        />
                      </svg>
                      <span className={styles.donutPercentText}>
                        <AnimatedNumber value={Number(prevClass.percentage || 0)} format={(n) => `${Math.round(n)}%`} />
                      </span>
                    </div>

                    <div className={styles.attendanceMetricsInfo}>
                      <div className={styles.attendanceBigRatio}>
                        <strong>
                          {prevClass.attended}/{prevClass.enrolled}
                        </strong>{' '}
                        <span>asistentes / inscritos</span>
                      </div>
                      <div className={styles.attendanceClassTitle}>{prevClass.title}</div>
                      <div className={styles.attendanceSubMeta}>
                        {prevClass.dateLabel} · {prevClass.absentCount} ausentes
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Tu agenda de hoy</span>
                    <div className={styles.kpiIconBox}>
                      <FiCalendar size={18} />
                    </div>
                  </div>
                  <div>
                    <div className={styles.kpiValue}>
                      <AnimatedNumber value={todayUpcomingClasses.length} />{' '}
                      <small className={styles.kpiUnitSmall}>clases</small>
                    </div>
                    <div className={styles.kpiSubtext}>
                      {kpis?.todayAgenda?.totalEnrolled || 0} inscritos hoy en {branchName} ·{' '}
                      {pendingSessionRequests.length} solicitudes pendientes
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className={styles.middleGrid}>
              <div className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <h3>Próximas clases y sesiones de hoy ({todayUpcomingClasses.length})</h3>
                    <span>
                      Programación exclusiva para hoy en {branchName} ({branchLocation})
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.viewAllLink}
                    onClick={() => setActiveView('clases')}
                  >
                    Ver agenda semanal <FiArrowUpRight size={14} />
                  </button>
                </div>

                <div className={`${styles.classesStackList} adm-scroll adm-stagger`}>
                  {todayUpcomingClasses.length > 0 ? (
                    todayUpcomingClasses.map((cls: any, index: number) => {
                      const isFirst = index === 0;
                      const isPersonalSession = Boolean(cls.isPersonal || cls.type === 'Personal');
                      const fillPct = Math.min(
                        100,
                        Math.round((cls.enrolledCount / Math.max(1, cls.maxSpots)) * 100),
                      );
                      return (
                        <div
                          key={cls.id}
                          className={`${styles.classReminderCard} ${
                            isPersonalSession
                              ? styles.classReminderSilver
                              : isFirst
                              ? styles.classReminderFeatured
                              : ''
                          }`}
                        >
                          <div className={styles.classCardTopMeta}>
                            <span
                              className={
                                isPersonalSession
                                  ? styles.silverDateLabel
                                  : isFirst
                                  ? styles.goldDateLabel
                                  : styles.mutedDateLabel
                              }
                            >
                              Hoy · {cls.date}
                            </span>
                            <span
                              className={
                                isPersonalSession
                                  ? styles.silverSessionBadge
                                  : styles.sessionKindLabel
                              }
                            >
                              {cls.status === 'in_progress' ? (
                                <span className={styles.inlineIconText}>
                                  <FiRadio size={12} className={styles.liveIcon} /> En curso (Cupos cerrados)
                                </span>
                              ) : (
                                cls.sessionKind
                              )}
                            </span>
                          </div>

                          <div className={styles.classCardMainRow}>
                            <div className={styles.classTimeBlock}>
                              <strong>{cls.startTime}</strong>
                              <span>{cls.endTime}</span>
                            </div>

                            <div className={styles.classInfoBlock}>
                              <h4>{cls.title}</h4>
                              <p>
                                <FiMapPin
                                  size={13}
                                  className={isPersonalSession ? styles.silverIcon : styles.goldIcon}
                                />{' '}
                                {branchName} · {branchLocation}
                              </p>
                            </div>

                            <div className={styles.classQuotaBlock}>
                              <strong
                                className={
                                  isPersonalSession
                                    ? styles.silverQuotaNum
                                    : isFirst
                                    ? styles.goldQuotaNum
                                    : styles.whiteQuotaNum
                                }
                              >
                                {cls.enrolledCount}/{cls.maxSpots}
                              </strong>
                              <div className={styles.quotaProgressBar}>
                                <div
                                  className={
                                    isPersonalSession
                                      ? styles.quotaProgressFillSilver
                                      : isFirst
                                      ? styles.quotaProgressFillGold
                                      : styles.quotaProgressFillWhite
                                  }
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                              <small>cupos ocupados</small>
                            </div>
                          </div>

                          <div className={styles.classCardBottomBar}>
                            <span>
                              {cls.availableSpots} cupos disponibles · {cls.room}
                            </span>
                            <button
                              type="button"
                              className={styles.goldPrimaryBtnSmall}
                              onClick={() => {
                                setMonitorDate(cls.date);
                                initializeAttendanceForClass(cls);
                                setActiveView('monitor');
                              }}
                            >
                              <FiPlay size={13} /> Abrir en Monitor
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className={styles.emptyListText}>
                      No tienes más clases ni sesiones programadas por el resto del día de hoy.
                    </p>
                  )}
                </div>
              </div>

              <div className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <h3>Mis alumnos ({students.length})</h3>
                    <span>Miembros con PLAN ADVANCE en {branchName}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.viewAllLink}
                    onClick={() => setActiveView('alumnos')}
                  >
                    Gestionar sesiones <FiArrowUpRight size={14} />
                  </button>
                </div>

                <div className={`${styles.studentsListItems} adm-scroll adm-stagger`}>
                  {students.length > 0 ? (
                    students.map((stu: any) => (
                      <div
                        key={stu.uid}
                        className={styles.studentChatRow}
                        onClick={() => setActiveView('alumnos')}
                      >
                        <div className={styles.studentRowTop}>
                          {stu.photoUrl ? (
                            <img
                              src={stu.photoUrl}
                              alt={stu.nombre}
                              className={styles.studentAvatarImg}
                            />
                          ) : (
                            <div className={styles.studentInitialsCircle}>{stu.initials}</div>
                          )}
                          <div className={styles.studentIdentityBox}>
                            <strong>{stu.nombre}</strong>
                            <span>
                              {stu.planName} · Objetivo: {stu.objetivo}
                            </span>
                          </div>
                          {stu.pendingSessions?.length > 0 && (
                            <span className={styles.unreadCircleBadge}>
                              {stu.pendingSessions.length}
                            </span>
                          )}
                        </div>

                        {stu.pendingSessions?.length > 0 && (
                          <div className={styles.pendingMiniAlert}>
                            <FiClock size={12} /> Solicitud pendiente:{' '}
                            {stu.pendingSessions[0].requestedDate} ·{' '}
                            {stu.pendingSessions[0].requestedTime} hrs
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className={styles.emptyListText}>
                      No se encontraron alumnos con PLAN ADVANCE en {branchName}.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </main>
        )}

        {/* ===============================================================
            VISTA 2: CLASES Y SESIONES (SESIONES 1 A 1 EN PLATEADO METÁLICO)
           =============================================================== */}
        {activeView === 'clases' && (
          <main className={`${styles.dashboardContent} fg-page-enter`}>
            <div className={styles.sectionHeaderRow}>
              <div className={styles.sectionHeading}>
                <h2>Horario Interactivo de Clases y Sesiones</h2>
                <p>
                  Las <strong>Clases Grupales</strong> se destacan en dorado y las{' '}
                  <strong>Sesiones 1 a 1</strong> en acabado plateado platino. Sede:{' '}
                  <strong>{branchName}</strong> ({branchLocation}).
                </p>
              </div>

              <div className={styles.weekNavigationControls}>
                <button
                  type="button"
                  className={styles.weekNavArrowBtn}
                  onClick={() => setWeekOffset((prev) => prev - 1)}
                  title="Semana anterior"
                >
                  <FiChevronLeft size={18} /> Semana anterior
                </button>
                <button
                  type="button"
                  className={styles.weekNavTodayBtn}
                  onClick={() => setWeekOffset(0)}
                >
                  Semana actual
                </button>
                <button
                  type="button"
                  className={styles.weekNavArrowBtn}
                  onClick={() => setWeekOffset((prev) => prev + 1)}
                  title="Semana siguiente"
                >
                  Semana siguiente <FiChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className={styles.goldPrimaryBtn}
                  onClick={() => setIsClassModalOpen(true)}
                >
                  <FiPlus size={16} />
                  <span>Programar clase manual</span>
                </button>
              </div>
            </div>

            <section className={styles.draggablePaletteCard}>
              <div className={styles.paletteHeader}>
                <FiActivity size={16} className={styles.goldIcon} />
                <span>
                  <strong>Tipos de clases disponibles:</strong> Arrastra cualquiera de estos botones
                  hacia un casillero del horario o haz clic sobre él:
                </span>
              </div>
              <div className={`${styles.draggableButtonsRow} adm-stagger`}>
                {DRAGGABLE_CLASS_TYPES.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggedType(item)}
                    onClick={() => {
                      setNewClassForm((prev) => ({
                        ...prev,
                        type: item.id,
                        title: item.label,
                        durationMinutes: item.defaultDuration,
                        maxSpots: item.defaultSpots,
                      }));
                      setIsClassModalOpen(true);
                    }}
                    className={styles.draggableClassPill}
                    style={{ borderColor: item.color }}
                  >
                    <span className={styles.pillColorDot} style={{ background: item.color }} />
                    <strong>{item.label}</strong>
                    <small>{item.defaultDuration} min</small>
                  </div>
                ))}
              </div>
            </section>

            <section className={`${styles.scheduleTableCard} adm-scroll`}>
              <div className={styles.scheduleGridHeader}>
                <div className={styles.timeCornerCell}>HORA</div>
                {weekDays.map((day) => (
                  <div key={day.iso} className={styles.dayHeaderCell}>
                    <strong>{day.label}</strong>
                    <span>{day.iso}</span>
                  </div>
                ))}
              </div>

              <div className={styles.scheduleGridBody}>
                {hoursGrid.map((hour) => (
                  <div key={hour} className={styles.scheduleRow}>
                    <div className={styles.hourLabelCell}>{hour}</div>

                    {weekDays.map((day) => {
                      const classesInSlot = scheduleClasses.filter(
                        (c) =>
                          c.date === day.iso &&
                          c.startTime === hour &&
                          c.status !== 'cancelled',
                      );

                      return (
                        <div
                          key={`${day.iso}-${hour}`}
                          className={styles.scheduleDropCell}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnSlot(day.iso, hour)}
                        >
                          {classesInSlot.map((cls) => {
                            const isCompleted = cls.status === 'completed';
                            const isInProgress = cls.status === 'in_progress';
                            const isPersonalSession = Boolean(
                              cls.isPersonal || cls.type === 'Personal',
                            );

                            return (
                              <div
                                key={cls.id}
                                className={`${styles.scheduledClassBlock} ${
                                  isCompleted
                                    ? styles.scheduledBlockCompleted
                                    : isInProgress
                                    ? styles.scheduledBlockLive
                                    : isPersonalSession
                                    ? styles.scheduledBlockPersonalSilver
                                    : ''
                                }`}
                              >
                                <div className={styles.scheduledBlockTop}>
                                  <strong>{cls.title}</strong>
                                  {!isInProgress && (
                                    <button
                                      type="button"
                                      className={styles.cancelClassTinyBtn}
                                      onClick={() => setClassToCancel(cls)}
                                      title="Cancelar clase o sesión"
                                    >
                                      <FiTrash2 size={12} />
                                    </button>
                                  )}
                                </div>

                                <span>
                                  {cls.startTime} - {cls.endTime} ({cls.durationMinutes}m)
                                </span>

                                <div className={styles.scheduledBlockStatusRow}>
                                  {isInProgress && (
                                    <span className={styles.liveStatusPill}>
                                      <FiRadio size={11} /> EN CURSO
                                    </span>
                                  )}
                                  {isCompleted && (
                                    <span className={styles.completedStatusPill}>
                                      <FiCheckCircle size={11} /> COMPLETADA (
                                      {cls.attendedCount ?? cls.enrolledCount}/{cls.maxSpots})
                                    </span>
                                  )}
                                  {!isInProgress && !isCompleted && (
                                    <span
                                      className={
                                        isPersonalSession
                                          ? styles.silverQuotaStatusPill
                                          : styles.scheduledStatusPill
                                      }
                                    >
                                      {isPersonalSession
                                        ? `1 a 1 · ${cls.enrolledCount || 1}/${cls.maxSpots} cupo`
                                        : `${cls.enrolledCount || 0}/${cls.maxSpots} cupos`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          </main>
        )}

        {/* ===============================================================
            VISTA 3: MONITOR DE CLASES EN VIVO
           =============================================================== */}
        {activeView === 'monitor' && (
          <main className={`${styles.dashboardContent} fg-page-enter`}>
            <div className={styles.sectionHeaderRow}>
              <div className={styles.sectionHeading}>
                <h2>Monitor de Clases y Control de Asistencia</h2>
                <p>
                  Inicia tus clases del día para activar el cronómetro, cerrar los cupos y enviar
                  el aviso por correo a <strong>{branchName}</strong>. Pasa la lista en tiempo real.
                </p>
              </div>

              <div className={styles.monitorDatePickerBox}>
                <label>Fecha del Monitor:</label>
                <input
                  type="date"
                  value={monitorDate}
                  onChange={(e) => setMonitorDate(e.target.value)}
                />
              </div>
            </div>

            <div className={`${styles.monitorGrid} adm-stagger`}>
              {monitorDayClasses.length > 0 ? (
                monitorDayClasses.map((cls) => {
                  const isLive = cls.status === 'in_progress';
                  const isDone = cls.status === 'completed';
                  const isPersonalSession = Boolean(cls.isPersonal || cls.type === 'Personal');
                  const leftSec =
                    remainingSecondsMap[cls.id] ?? Number(cls.durationMinutes || 60) * 60;
                  const enrolledStudents = cls.enrolledStudentsDetails || [];

                  return (
                    <div
                      key={cls.id}
                      className={`${styles.monitorCard} ${
                        isLive
                          ? styles.monitorCardLive
                          : isDone
                          ? styles.monitorCardDone
                          : isPersonalSession
                          ? styles.monitorCardSilver
                          : ''
                      }`}
                    >
                      <div className={styles.monitorCardHeader}>
                        <div>
                          <span
                            className={
                              isPersonalSession
                                ? styles.monitorTypeTagSilver
                                : styles.monitorTypeTag
                            }
                          >
                            {isPersonalSession ? 'SESIÓN PERSONAL 1 A 1' : 'CLASE GRUPAL'}
                          </span>
                          <h3>{cls.title}</h3>
                          <p>
                            <FiClock size={13} /> Horario: {cls.startTime} - {cls.endTime} hrs (
                            {cls.durationMinutes} min) · {cls.room}
                          </p>
                        </div>

                        <div className={styles.monitorTimerBox}>
                          {isLive ? (
                            <>
                              <span className={styles.livePulseBadge}>
                                <FiRadio size={12} /> EN CURSO · CUPOS CERRADOS
                              </span>
                              <div className={styles.digitalCountdown}>
                                {formatSecondsToMMSS(leftSec)}
                              </div>
                            </>
                          ) : isDone ? (
                            <span className={styles.doneBadgePill}>
                              <FiCheckCircle size={13} /> SESIÓN COMPLETADA (
                              {cls.attendedCount ?? 0}/{cls.enrolledCount ?? 0})
                            </span>
                          ) : (
                            <span className={styles.waitingBadgePill}>
                              <FiClock size={13} /> LISTA PARA INICIAR
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={styles.attendanceRollSection}>
                        <div className={styles.attendanceRollHeader}>
                          <strong>
                            <FiCheckSquare size={15} className={styles.goldIcon} /> Lista de Alumnos Inscritos (
                            {enrolledStudents.length}/{cls.maxSpots} cupos)
                          </strong>
                          <span>Marca Presente o Ausente</span>
                        </div>

                        {enrolledStudents.length > 0 ? (
                          <div className={styles.attendanceStudentsList}>
                            {enrolledStudents.map((stu: any) => {
                              const key = `${cls.id}_${stu.uid}`;
                              const isPresent = attendanceMap[key] !== false;
                              return (
                                <div key={stu.uid} className={styles.attendanceStudentRow}>
                                  <div className={styles.attendanceStudentLeft}>
                                    <div className={styles.studentInitialsCircle}>
                                      {stu.nombre
                                        .split(' ')
                                        .map((w: string) => w[0])
                                        .join('')
                                        .slice(0, 2)
                                        .toUpperCase()}
                                    </div>
                                    <div>
                                      <strong>{stu.nombre}</strong>
                                      <span>{stu.email || 'Atleta inscrito'}</span>
                                    </div>
                                  </div>

                                  <div className={styles.attendanceToggleGroup}>
                                    <button
                                      type="button"
                                      disabled={isDone}
                                      className={
                                        isPresent
                                          ? styles.presentBtnActive
                                          : styles.attendanceBtnInactive
                                      }
                                      onClick={() =>
                                        setAttendanceMap((prev) => ({ ...prev, [key]: true }))
                                      }
                                    >
                                      <FiCheck size={13} /> Presente
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDone}
                                      className={
                                        !isPresent
                                          ? styles.absentBtnActive
                                          : styles.attendanceBtnInactive
                                      }
                                      onClick={() =>
                                        setAttendanceMap((prev) => ({ ...prev, [key]: false }))
                                      }
                                    >
                                      <FiX size={13} /> Ausente
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className={styles.emptyRollText}>
                            Aún no hay alumnos inscritos en esta sesión.
                          </p>
                        )}
                      </div>

                      <div className={styles.monitorCardActions}>
                        {cls.status === 'scheduled' && (
                          <button
                            type="button"
                            className={styles.goldPrimaryBtn}
                            onClick={() => handleStartMonitorClass(cls)}
                          >
                            <FiPlay size={16} /> Iniciar Clase / Sesión y Notificar Sede
                          </button>
                        )}

                        {isLive && (
                          <>
                            <button
                              type="button"
                              className={styles.acceptSessionBtn}
                              onClick={() => handleFinishMonitorClass(cls, false)}
                            >
                              <FiCheck size={16} /> Finalizar y Guardar Asistencia
                            </button>
                            <button
                              type="button"
                              className={styles.dangerCancelBtn}
                              onClick={() => setEmergencyModalClass(cls)}
                            >
                              <FiAlertTriangle size={15} /> Terminar por Emergencia / Fuerza Mayor
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div
                  className={styles.panelCard}
                  style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '44px' }}
                >
                  <h3>No hay clases programadas para la fecha seleccionada ({monitorDate})</h3>
                </div>
              )}
            </div>
          </main>
        )}

        {/* ===============================================================
            VISTA 4: ALUMNOS ARRIBA (FIJOS) + SESIONES ABAJO CON SCROLL INTERNO
           =============================================================== */}
        {activeView === 'alumnos' && (
          <main className={`${styles.dashboardContent} fg-page-enter`}>
            <div className={styles.sectionHeaderRow}>
              <div className={styles.sectionHeading}>
                <h2>Directorio de Alumnos Plan Advance ({students.length})</h2>
                <p>
                  Atletas correspondientes a <strong>{branchName}</strong> ({branchLocation})
                  habilitados para sesiones privadas 1 a 1.
                </p>
              </div>
            </div>

            <section className={`${styles.advanceStudentsGrid} adm-stagger`}>
              {students.length > 0 ? (
                students.map((stu: any) => (
                  <div key={stu.uid} className={styles.advanceStudentCard}>
                    <div className={styles.advanceCardHeader}>
                      {stu.photoUrl ? (
                        <img
                          src={stu.photoUrl}
                          alt={stu.nombre}
                          className={styles.studentAvatarImgBig}
                        />
                      ) : (
                        <div className={styles.studentInitialsCircleBig}>{stu.initials}</div>
                      )}
                      <div>
                        <h3>{stu.nombre}</h3>
                        <span className={styles.advanceBadgePill}>
                          <FiStar size={11} /> {stu.planName}
                        </span>
                      </div>
                    </div>

                    <div className={styles.advanceCardBody}>
                      <p>
                        <strong>Sucursal:</strong> {branchName} ({branchLocation})
                      </p>
                      <p>
                        <strong>Objetivo:</strong> {stu.objetivo}
                      </p>
                      {stu.peso && (
                        <p>
                          <strong>Peso actual:</strong> {stu.peso} kg
                        </p>
                      )}
                      <p>
                        <strong>Sesiones pendientes:</strong> {stu.pendingSessions?.length || 0} ·{' '}
                        <strong>Aprobadas:</strong> {stu.approvedSessions?.length || 0}
                      </p>
                    </div>

                    <div className={styles.advanceCardActions}>
                      <button
                        type="button"
                        className={styles.goldPrimaryBtnSmall}
                        onClick={() =>
                          openReviewSessionModal(
                            stu,
                            stu.pendingSessions?.[0] || stu.pendingSessionRequest,
                          )
                        }
                      >
                        <FiFileText size={14} />{' '}
                        {stu.pendingSessions?.length > 0
                          ? 'Responder Solicitud Pendiente'
                          : 'Programar / Gestionar Sesión 1 a 1'}
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div
                  className={styles.panelCard}
                  style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px' }}
                >
                  <h3 style={{ margin: '0 0 8px 0', color: 'var(--fg-text)' }}>
                    No hay alumnos con PLAN ADVANCE registrados en {branchName}
                  </h3>
                </div>
              )}
            </section>

            <section className={styles.middleGrid}>
              <div className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <h3>Solicitudes Pendientes ({pendingSessionRequests.length})</h3>
                    <span>Sesiones solicitadas por alumnos de {branchName}</span>
                  </div>
                </div>

                <div className={styles.scrollableSessionsList}>
                  {pendingSessionRequests.length > 0 ? (
                    pendingSessionRequests.map((req: any) => {
                      const stuObj =
                        students.find((s: any) => s.uid === req.studentUid) || {
                          uid: req.studentUid,
                          nombre: req.studentName || 'Alumno Advance',
                          initials: 'AT',
                          planName: 'PLAN ADVANCE',
                          objetivo: req.objective,
                        };

                      return (
                        <div key={req.id} className={styles.coachSessionChatCard}>
                          <div className={styles.coachSessionCardTop}>
                            <span className={styles.coachSessionCardType}>
                              <FiCalendar size={12} /> SOLICITUD DE: {stuObj.nombre.toUpperCase()}
                            </span>
                            <span
                              className={`${styles.coachSessionStatusPill} ${styles.pillPending}`}
                            >
                              <FiClock size={12} /> Pendiente
                            </span>
                          </div>

                          <div className={styles.coachSessionCardDetails}>
                            <div>
                              <span>Fecha solicitada:</span> <strong>{req.requestedDate}</strong>
                            </div>
                            <div>
                              <span>Horario:</span>{' '}
                              <strong>
                                {req.requestedTime} hrs ({req.durationMinutes || 60} min)
                              </strong>
                            </div>
                            <div style={{ gridColumn: '1 / -1' }}>
                              <span>Objetivo de la sesión:</span> <strong>{req.objective}</strong>
                            </div>
                          </div>

                          <div className={styles.coachSessionCardButtons}>
                            <button
                              type="button"
                              className={styles.acceptSessionBtn}
                              onClick={() => openReviewSessionModal(stuObj, req)}
                            >
                              <FiCheck size={15} />
                              <span>Aprobar / Rechazar con Comentario</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p
                      style={{
                        color: 'var(--fg-text-dim)',
                        fontSize: '0.86rem',
                        textAlign: 'center',
                        padding: '20px 0',
                      }}
                    >
                      No tienes solicitudes de sesiones privadas pendientes en este momento.
                    </p>
                  )}
                </div>
              </div>

              <div className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardTitleGroup}>
                    <h3>Sesiones Privadas Aprobadas ({approvedSessionRequests.length})</h3>
                    <span>Confirmadas y agendadas en el horario de la sucursal</span>
                  </div>
                </div>

                <div className={styles.scrollableSessionsList}>
                  {approvedSessionRequests.length > 0 ? (
                    approvedSessionRequests.map((req: any) => (
                      <div
                        key={req.id}
                        className={`${styles.coachSessionChatCard} ${styles.coachCardConfirmed}`}
                      >
                        <div className={styles.coachSessionCardTop}>
                          <span className={styles.coachSessionCardType}>
                            ATLETA: {(req.studentName || 'Alumno Advance').toUpperCase()}
                          </span>
                          <span
                            className={`${styles.coachSessionStatusPill} ${styles.pillConfirmed}`}
                          >
                            <FiCheckCircle size={12} /> Aprobada
                          </span>
                        </div>

                        <div className={styles.coachSessionCardDetails}>
                          <div>
                            <span>Fecha agendada:</span> <strong>{req.requestedDate}</strong>
                          </div>
                          <div>
                            <span>Bloque:</span>{' '}
                            <strong>
                              {req.requestedTime} - {req.endTime || ''} hrs (
                              {req.durationMinutes || 60}m)
                            </strong>
                          </div>
                          <div style={{ gridColumn: '1 / -1' }}>
                            <span>Objetivo:</span> <strong>{req.objective}</strong>
                          </div>
                          {req.coachComment && (
                            <div style={{ gridColumn: '1 / -1' }}>
                              <span>Tu comentario:</span>{' '}
                              <strong style={{ color: 'var(--fg-gold-text)' }}>{req.coachComment}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p
                      style={{
                        color: 'var(--fg-text-dim)',
                        fontSize: '0.86rem',
                        textAlign: 'center',
                        padding: '20px 0',
                      }}
                    >
                      Aún no hay sesiones privadas aprobadas registradas.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </main>
        )}
      </div>

      {/* MODAL 1: CONFIGURAR CLASE EN EL HORARIO */}
      {isClassModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsClassModalOpen(false)}>
          <div className={styles.modalWindow} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>Configurar Clase en el Horario</h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setIsClassModalOpen(false)}
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClassSubmit} className={styles.modalForm}>
              <div className={styles.formField}>
                <label>Sucursal Asignada Automáticamente</label>
                <input
                  type="text"
                  value={`${branchName} — ${branchLocation}`}
                  disabled
                  className={styles.disabledInput}
                />
              </div>

              <div className={styles.formRow2}>
                <div className={styles.formField}>
                  <label>Tipo de Clase</label>
                  <FancySelect
                    ariaLabel="Tipo de clase"
                    value={newClassForm.type}
                    onChange={(v) =>
                      setNewClassForm({
                        ...newClassForm,
                        type: v,
                        title: `Clases de ${v}`,
                      })
                    }
                    options={DRAGGABLE_CLASS_TYPES.map((t) => ({
                      value: t.id,
                      text: t.label,
                      label: (
                        <span className={styles.selectOptionRow}>
                          <span className={styles.pillColorDot} style={{ background: t.color }} />
                          {t.label}
                        </span>
                      ),
                    }))}
                  />
                </div>

                <div className={styles.formField}>
                  <label>Fecha</label>
                  <input
                    type="date"
                    required
                    value={newClassForm.date}
                    onChange={(e) => setNewClassForm({ ...newClassForm, date: e.target.value })}
                  />
                </div>
              </div>

              <div className={styles.formRow3}>
                <div className={styles.formField}>
                  <label>Hora de Inicio</label>
                  <input
                    type="time"
                    required
                    value={newClassForm.startTime}
                    onChange={(e) => setNewClassForm({ ...newClassForm, startTime: e.target.value })}
                  />
                </div>

                <div className={styles.formField}>
                  <label>Duración (minutos)</label>
                  <FancySelect
                    ariaLabel="Duración de la clase"
                    value={String(newClassForm.durationMinutes)}
                    onChange={(v) => setNewClassForm({ ...newClassForm, durationMinutes: Number(v) })}
                    options={[
                      { value: '45', label: '45 min' },
                      { value: '50', label: '50 min' },
                      { value: '60', label: '60 min (1 hora)' },
                      { value: '90', label: '90 min (1.5 horas)' },
                    ]}
                  />
                </div>

                <div className={styles.formField}>
                  <label>Límite de Cupos</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={newClassForm.maxSpots}
                    onChange={(e) =>
                      setNewClassForm({ ...newClassForm, maxSpots: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.secondaryOutlineBtn}
                  onClick={() => setIsClassModalOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={submittingClass} className={styles.goldPrimaryBtn}>
                  {submittingClass ? 'Programando...' : 'Confirmar y Notificar Sede'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: APROBAR O RECHAZAR SESIÓN PRIVADA CON COMENTARIO DEL COACH */}
      {sessionModalOpen && selectedRequestStudent && (
        <div className={styles.modalOverlay} onClick={() => setSessionModalOpen(false)}>
          <div className={styles.modalWindowLarge} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <span className={styles.modalMiniBadge}>GESTIÓN DE SESIÓN PRIVADA 1 A 1</span>
                <h3>Responder Solicitud · {selectedRequestStudent.nombre}</h3>
              </div>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setSessionModalOpen(false)}
              >
                <FiX size={18} />
              </button>
            </div>

            <div className={styles.studentModalSummaryCard}>
              <div className={styles.studentModalLeft}>
                {selectedRequestStudent.photoUrl ? (
                  <img
                    src={selectedRequestStudent.photoUrl}
                    alt={selectedRequestStudent.nombre}
                    className={styles.studentAvatarImgBig}
                  />
                ) : (
                  <div className={styles.studentInitialsCircleBig}>
                    {selectedRequestStudent.initials}
                  </div>
                )}
                <div>
                  <strong>{selectedRequestStudent.nombre}</strong>
                  <span>{selectedRequestStudent.planName}</span>
                  <small>
                    Sede: {branchName} ({branchLocation})
                  </small>
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRespondSessionRequest('confirmed');
              }}
              className={styles.modalForm}
            >
              <div className={styles.formRow3}>
                <div className={styles.formField}>
                  <label>Fecha de la Sesión</label>
                  <input
                    type="date"
                    required
                    value={sessionDecisionForm.date}
                    onChange={(e) =>
                      setSessionDecisionForm({ ...sessionDecisionForm, date: e.target.value })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Hora de Inicio</label>
                  <input
                    type="time"
                    required
                    value={sessionDecisionForm.startTime}
                    onChange={(e) =>
                      setSessionDecisionForm({
                        ...sessionDecisionForm,
                        startTime: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Duración (Máx. 90m)</label>
                  <FancySelect
                    ariaLabel="Duración de la sesión"
                    value={String(sessionDecisionForm.durationMinutes)}
                    onChange={(v) =>
                      setSessionDecisionForm({
                        ...sessionDecisionForm,
                        durationMinutes: Number(v),
                      })
                    }
                    options={[
                      { value: '45', label: '45 minutos' },
                      { value: '60', label: '60 minutos (1 hora)' },
                      { value: '90', label: '90 minutos (1.5 horas máx)' },
                    ]}
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <label>Objetivo Solicitado por el Alumno</label>
                <input
                  type="text"
                  required
                  value={sessionDecisionForm.objective}
                  onChange={(e) =>
                    setSessionDecisionForm({ ...sessionDecisionForm, objective: e.target.value })
                  }
                />
              </div>

              <div className={styles.formField}>
                <label>Breve Comentario del Coach para el Alumno</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ej: ¡Hola! Sesión confirmada en la Zona Funcional / Si rechazas, escribe el motivo y le llegará por correo al alumno..."
                  value={sessionDecisionForm.coachComment}
                  onChange={(e) =>
                    setSessionDecisionForm({
                      ...sessionDecisionForm,
                      coachComment: e.target.value,
                    })
                  }
                />
              </div>

              <div className={styles.emailNoticeHint}>
                Si <strong>apruebas</strong>, la sesión pasará a estado <strong>Aprobada</strong> en
                la tarjeta del alumno y en tu horario. En ambos casos el alumno recibe un correo
                con tu decisión y tu comentario.
              </div>

              <div className={styles.modalActionsSplit}>
                <button
                  type="button"
                  disabled={respondingSession}
                  className={styles.rejectSessionBtn}
                  onClick={() => handleRespondSessionRequest('rejected')}
                >
                  <FiX size={15} />
                  <span>Rechazar y Notificar por Correo</span>
                </button>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className={styles.secondaryOutlineBtn}
                    onClick={() => setSessionModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={respondingSession}
                    className={styles.acceptSessionBtn}
                  >
                    <FiCheck size={15} />
                    <span>Aprobar y Agendar en Horario</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: EMERGENCIA */}
      {emergencyModalClass && (
        <div className={styles.modalOverlay} onClick={() => setEmergencyModalClass(null)}>
          <div className={styles.modalWindow} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.dangerModalTitle}>
                <FiAlertTriangle size={18} /> Terminar Clase por Emergencia
              </h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setEmergencyModalClass(null)}
              >
                <FiX size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleFinishMonitorClass(emergencyModalClass, true, emergencyReason);
              }}
              className={styles.modalForm}
            >
              <div className={styles.formField}>
                <label>Motivo de emergencia o fuerza mayor</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ej: Corte de suministro eléctrico..."
                  value={emergencyReason}
                  onChange={(e) => setEmergencyReason(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.secondaryOutlineBtn}
                  onClick={() => setEmergencyModalClass(null)}
                >
                  Volver
                </button>
                <button type="submit" className={styles.dangerCancelBtn}>
                  Terminar Clase y Guardar Asistencia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CANCELAR CLASE */}
      {classToCancel && (
        <div className={styles.modalOverlay} onClick={() => setClassToCancel(null)}>
          <div className={styles.modalWindow} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.dangerModalTitle}>
                <FiAlertTriangle size={18} /> Cancelar y Eliminar Clase
              </h3>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setClassToCancel(null)}
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCancelClassSubmit} className={styles.modalForm}>
              <div className={styles.formField}>
                <label>Motivo de fuerza mayor</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ej: Imprevisto médico..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.secondaryOutlineBtn}
                  onClick={() => setClassToCancel(null)}
                >
                  Volver
                </button>
                <button type="submit" disabled={cancelling} className={styles.dangerCancelBtn}>
                  {cancelling ? 'Eliminando...' : 'Eliminar Clase y Avisar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}
    </div>
  );
}