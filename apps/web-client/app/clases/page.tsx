'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import styles from './Clases.module.css';

import {
  Calendar,
  MapPin,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  UserCheck,
  Dumbbell,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Plus,
  Target,
  Radio,
  MessageSquare,
} from 'lucide-react';
import ClasesSkeleton from './ClasesSkeleton';
import { toLocalIso, isPastIsoDate } from '@/lib/dates';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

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

function timeToMins(t: string): number {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function UserClasesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [hubData, setHubData] = useState<any>(null);
  const [selectedClassModal, setSelectedClassModal] = useState<any>(null);
  const [processingClassId, setProcessingClassId] = useState<string | null>(null);

  const [weekOffset, setWeekOffset] = useState<number>(0);
  // Dirección de la última navegación de semana (para animar el horario hacia ese lado)
  const [weekDir, setWeekDir] = useState<'prev' | 'next' | 'none'>('none');
  const goToWeek = (next: number) => {
    setWeekDir(next > weekOffset ? 'next' : next < weekOffset ? 'prev' : 'none');
    setWeekOffset(next);
  };

  // Estado del Módulo para Solicitar Sesión Privada 1 a 1 al Coach
  const [isRequestSessionOpen, setIsRequestSessionOpen] = useState(false);
  const [requestingSession, setRequestingSession] = useState(false);
  const [showExpired, setShowExpired] = useState(false);
  const [scheduleConflictError, setScheduleConflictError] = useState<string | null>(null);
  const [sessionRequestForm, setSessionRequestForm] = useState({
    requestedDate: toLocalIso(),
    requestedTime: '10:00',
    durationMinutes: 60,
    objective: 'Sesión de entrenamiento personalizado',
  });

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: 'success' | 'error';
  }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    // El propio Toast controla su duración y su animación de salida.
    setToast({ show: true, message, type });
  };


  const fetchClassesHub = async (silent = false) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/classes-hub`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setHubData(data);
      }
    } catch (error) {
      if (!silent) {
        console.error('Error cargando horario de sucursal:', error);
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
      await fetchClassesHub();
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden && auth.currentUser) {
        fetchClassesHub(true);
      }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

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
      const iso = toLocalIso(d);
      const label = d.toLocaleDateString('es-CL', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      });
      return { iso, label };
    });
  }, [weekOffset]);

  const classesList: any[] = hubData?.classes || [];
  const todayIso = toLocalIso();

  const activeWeekClassesList = useMemo(() => {
    const weekIsoSet = new Set(weekDays.map((d) => d.iso));
    return classesList.filter(
      (c) =>
        weekIsoSet.has(c.date) &&
        c.status !== 'completed' &&
        c.status !== 'cancelled' &&
        !c.isOtherStudentPersonal,
    );
  }, [classesList, weekDays]);

  const hoursGrid = useMemo(() => {
    const set = new Set<string>(BASE_HOURS);
    classesList.forEach((c) => {
      if (c.startTime) set.add(c.startTime);
    });
    return Array.from(set).sort();
  }, [classesList]);

  const checkScheduleConflict = (dateStr: string, timeStr: string, durationMins: number) => {
    const startA = timeToMins(timeStr);
    const endA = startA + Number(durationMins || 60);

    const conflict = classesList.find((c) => {
      if (c.date !== dateStr || c.status === 'cancelled') return false;
      const startB = timeToMins(c.startTime);
      const endB = startB + Number(c.durationMinutes || 60);
      return startA < endB && startB < endA;
    });

    if (conflict) {
      setScheduleConflictError(
        `El bloque ${conflict.startTime} - ${conflict.endTime} hrs del ${dateStr} ya está ocupado (${conflict.title}). Escoge otra fecha u hora.`,
      );
      return conflict;
    }
    setScheduleConflictError(null);
    return null;
  };

  useEffect(() => {
    if (isRequestSessionOpen) {
      checkScheduleConflict(
        sessionRequestForm.requestedDate,
        sessionRequestForm.requestedTime,
        sessionRequestForm.durationMinutes,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isRequestSessionOpen,
    sessionRequestForm.requestedDate,
    sessionRequestForm.requestedTime,
    sessionRequestForm.durationMinutes,
    classesList,
  ]);

  const handleEnrollClass = async (cls: any) => {
    if (!auth.currentUser) return;

    if (cls.isOtherStudentPersonal) {
      showToast(
        'Este bloque corresponde a una sesión privada 1 a 1 reservada por otro atleta.',
        'error',
      );
      return;
    }

    if (cls.status === 'in_progress') {
      showToast(
        'La clase ya comenzó y los cupos están cerrados. No puedes interactuar con una clase en curso.',
        'error',
      );
      return;
    }

    if (cls.status === 'completed') {
      showToast('Esta clase o sesión ya finalizó.', 'error');
      return;
    }

    const enrolledCount = Number(cls.enrolledCount || 0);
    const maxSpots = Number(cls.maxSpots || 15);

    if (!cls.isEnrolled) {
      if (enrolledCount >= maxSpots) {
        showToast(
          `¡Cupos llenos! No puedes unirte a "${cls.title}" (${maxSpots}/${maxSpots} cupos).`,
          'error',
        );
        return;
      }

      const myClassesSameDay = classesList.filter(
        (c) => c.date === cls.date && c.isEnrolled && c.status !== 'cancelled',
      );
      if (myClassesSameDay.length >= 2) {
        showToast(
          `Límite alcanzado: Solo puedes postular a un máximo de 2 clases por día (${cls.date}).`,
          'error',
        );
        return;
      }
    }

    setProcessingClassId(cls.id);
    try {
      const token = await auth.currentUser.getIdToken();
      const endpoint = cls.isEnrolled
        ? `${API_URL}/user/classes/${cls.id}/unenroll`
        : `${API_URL}/user/classes/${cls.id}/enroll`;

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        showToast(msg || 'No puedes unirte a esta clase', 'error');
        return;
      }

      showToast(data.message || '¡Cupo actualizado con éxito!', 'success');
      setSelectedClassModal(null);
      await fetchClassesHub();
    } catch {
      showToast('Error de conexión al procesar tu cupo', 'error');
    } finally {
      setProcessingClassId(null);
    }
  };

  const handleRequestSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    const conflict = checkScheduleConflict(
      sessionRequestForm.requestedDate,
      sessionRequestForm.requestedTime,
      sessionRequestForm.durationMinutes,
    );

    if (conflict) {
      showToast(
        `Ese horario ya está ocupado (${conflict.title}). Por favor escoge otra fecha u hora.`,
        'error',
      );
      return;
    }

    setRequestingSession(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/user/chat/request-session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(sessionRequestForm),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        showToast(msg || 'Horario ocupado, elige otra hora.', 'error');
        return;
      }

      showToast(
        '¡Solicitud enviada! Aparece en tu sección "Mis Solicitudes de Sesiones Privadas".',
        'success',
      );
      setIsRequestSessionOpen(false);
      await fetchClassesHub();
    } catch {
      showToast('Error al enviar la solicitud de sesión privada', 'error');
    } finally {
      setRequestingSession(false);
    }
  };

  if (loading) {
    return (
      <ClasesSkeleton />
    );
  }

  const branch = hubData?.branch || {
    id: '3',
    nombre: 'Frame Gym Batuco',
    ubicacionCompleta: 'Garibaldi 474, Lampa',
  };
  const coach = hubData?.coach || {
    nombreCompleto: 'Coach de Sede',
  };
  const userProfile = hubData?.user || {};
  // Una solicitud cuya fecha ya pasó está expirada aunque siga "Aprobada" o "Pendiente".
  const allRequests: any[] = hubData?.sessionRequests || [];
  const isRequestExpired = (r: any) => r.status === 'expired' || isPastIsoDate(r.requestedDate);
  const sessionRequests: any[] = allRequests.filter(
    (r: any) => (r.status === 'pending' || r.status === 'confirmed') && !isRequestExpired(r),
  );
  const expiredRequests: any[] = allRequests.filter(
    (r: any) =>
      isRequestExpired(r) &&
      ['pending', 'confirmed', 'expired'].includes(r.status),
  );
  const myEnrolledClasses = activeWeekClassesList.filter((c) => c.isEnrolled);

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={async () => auth.signOut()} />

      <div className={`${styles.mainContainer} fg-page-enter`}>
        {/* =================================================================
            1. CABECERA EDITORIAL CON BOTÓN PARA SOLICITAR SESIÓN PRIVADA
           ================================================================= */}
        <header className={styles.editorialTopHeader} data-tour="clases-header">
          <div>
            <div className={styles.branchTagPill}>
              <MapPin size={14} /> SEDE VINCULADA: {branch.nombre.toUpperCase()} (
              {branch.ubicacionCompleta})
            </div>
            <h1 className={styles.editorialTitle}>Horario de Clases y Sesiones.</h1>
            <p className={styles.editorialSubtitle}>
              Puedes inscribirte hasta en un <strong>máximo de 2 clases por día</strong>. Si cuentas
              con <strong>PLAN ADVANCE</strong>, solicita tus sesiones privadas 1 a 1 con tu Coach.
            </p>
          </div>

          <div className={styles.headerStatsRight} data-tour="clases-stats">
            <div className={styles.miniStatBox}>
              <span>Mis clases esta semana</span>
              <strong>{myEnrolledClasses.length}</strong>
            </div>
            <div className={styles.miniStatBox}>
              <span>Coach de Sede</span>
              <strong>{coach.nombreCompleto}</strong>
            </div>
            {userProfile.isAdvance && (
              <button
                type="button"
                className={styles.requestSessionMainBtn}
                onClick={() => setIsRequestSessionOpen(true)}
              >
                <Plus size={16} /> Solicitar Sesión Privada 1 a 1
              </button>
            )}
          </div>
        </header>

        {/* =================================================================
            2. TARJETAS DE MIS SOLICITUDES DE SESIONES 1 A 1 (CON ICONOS LIMPIOS)
           ================================================================= */}
        {userProfile.isAdvance && (
          <section className={styles.privateSessionsModule}>
            <div className={styles.sectionTitleRow}>
              <div>
                <h2>Mis Solicitudes de Sesiones Privadas 1 a 1</h2>
                <p className={styles.editorialSubtitle}>
                  Revisa tus solicitudes en estado <strong>Pendiente</strong> o{' '}
                  <strong>Aprobada</strong> con <strong>{coach.nombreCompleto}</strong>. (Si una
                  solicitud es rechazada, recibirás un correo con el motivo del Coach).
                </p>
              </div>
              <span className={styles.goldBadge}>{sessionRequests.length} activas</span>
            </div>

            {sessionRequests.length > 0 ? (
              <div className={styles.sessionRequestsGrid}>
                {sessionRequests.map((req: any) => (
                  <div
                    key={req.id}
                    className={`${styles.customSessionChatCard} ${
                      req.status === 'confirmed' ? styles.sessionCardConfirmed : ''
                    }`}
                  >
                    <div className={styles.sessionCardHeaderRow}>
                      <span className={styles.sessionCardTypeLabel}>
                        SESIÓN PRIVADA 1 A 1 · {branch.nombre.toUpperCase()}
                      </span>
                      <span
                        className={`${styles.sessionCardStatusBadge} ${
                          req.status === 'confirmed'
                            ? styles.badgeConfirmed
                            : styles.badgePending
                        }`}
                      >
                        {req.status === 'confirmed' ? (
                          <>
                            <CheckCircle2 size={13} /> Aprobada
                          </>
                        ) : (
                          <>
                            <Clock size={13} /> Pendiente
                          </>
                        )}
                      </span>
                    </div>

                    <div className={styles.sessionCardDetailsGrid}>
                      <div className={styles.sessionCardDetailItem}>
                        <Calendar size={14} color="var(--fg-gold-text)" />
                        <span>
                          Fecha solicitada: <strong>{req.requestedDate}</strong>
                        </span>
                      </div>
                      <div className={styles.sessionCardDetailItem}>
                        <Clock size={14} color="var(--fg-gold-text)" />
                        <span>
                          Horario: <strong>{req.requestedTime} hrs</strong> (
                          {req.durationMinutes || 60} min)
                        </span>
                      </div>
                      <div className={styles.sessionCardDetailItem}>
                        <Target size={14} color="var(--fg-gold-text)" />
                        <span>
                          Objetivo: <strong>{req.objective}</strong>
                        </span>
                      </div>
                      {req.coachComment && (
                        <div className={styles.coachCommentBox}>
                          <strong>Comentario de tu Coach ({coach.nombreCompleto}):</strong>
                          <p>{req.coachComment}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className={styles.emptyScheduleBox} style={{ padding: '1.8rem' }}>
                <Sparkles size={28} color="var(--fg-gold-text)" />
                <h3 style={{ margin: '4px 0', fontSize: '1.05rem' }}>
                  No tienes solicitudes de sesiones privadas activas
                </h3>
                <p style={{ margin: 0, color: 'var(--fg-text-muted)', fontSize: '0.86rem' }}>
                  Haz clic en el botón amarillo &ldquo;+ Solicitar Sesión Privada 1 a 1&rdquo; arriba
                  a la derecha para agendar con {coach.nombreCompleto}.
                </p>
              </div>
            )}

            {expiredRequests.length > 0 && (
              <div className={styles.expiredBlock}>
                <button
                  type="button"
                  className={styles.expiredToggleBtn}
                  onClick={() => setShowExpired((v) => !v)}
                  aria-expanded={showExpired}
                >
                  <ChevronRight
                    size={15}
                    className={`${styles.expiredChevron} ${showExpired ? styles.expiredChevronOpen : ''}`}
                  />
                  {showExpired ? 'Ocultar' : 'Ver'} solicitudes expiradas ({expiredRequests.length})
                </button>

                {showExpired && (
                  <div className={styles.sessionRequestsGrid}>
                    {expiredRequests.map((req: any) => (
                      <div
                        key={`exp-${req.id}`}
                        className={`${styles.customSessionChatCard} ${styles.sessionCardExpired}`}
                      >
                        <div className={styles.sessionCardHeaderRow}>
                          <span className={styles.sessionCardTypeLabel}>
                            SESIÓN PRIVADA 1 A 1 · {branch.nombre.toUpperCase()}
                          </span>
                          <span className={`${styles.sessionCardStatusBadge} ${styles.badgeExpired}`}>
                            <Clock size={13} /> Expirada
                          </span>
                        </div>
                        <div className={styles.sessionCardDetailsGrid}>
                          <div className={styles.sessionCardDetailItem}>
                            <Calendar size={14} />
                            <span>
                              Fecha: <strong>{req.requestedDate}</strong> · {req.requestedTime} hrs
                            </span>
                          </div>
                          <div className={styles.sessionCardDetailItem}>
                            <Target size={14} />
                            <span>{req.objective}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* =================================================================
            3. LISTADO DE CLASES ACTIVAS DE LA SEMANA (SOBRE EL HORARIO)
           ================================================================= */}
        <section className={styles.upcomingSection} data-tour="clases-activas">
          <div className={styles.sectionTitleRow}>
            <div>
              <h2>Clases y Sesiones Activas de la Semana · {branch.nombre}</h2>
              <p className={styles.editorialSubtitle}>
                Mostrando únicamente las sesiones activas de la semana ({weekDays[0]?.label} al{' '}
                {weekDays[weekDays.length - 1]?.label}).
              </p>
            </div>
            <span className={styles.goldBadge}>{activeWeekClassesList.length} activas</span>
          </div>

          <div className={styles.cardsGrid}>
            {activeWeekClassesList.map((cls) => {
              const isLive = cls.status === 'in_progress';
              const isFull = Number(cls.enrolledCount || 0) >= Number(cls.maxSpots || 15);
              const fillPct = Math.min(
                100,
                Math.round(
                  (Number(cls.enrolledCount || 0) / Math.max(1, Number(cls.maxSpots || 15))) * 100,
                ),
              );

              return (
                <div
                  key={cls.id}
                  className={`${styles.classCard} ${
                    cls.isEnrolled ? styles.classCardEnrolled : ''
                  }`}
                >
                  <div className={styles.classCardTop}>
                    <span className={styles.classDateBadge}>
                      <Calendar size={13} /> {cls.date}
                    </span>
                    {isLive ? (
                      <span className={styles.fullPill}>
                        <Radio size={13} /> En curso · Cupos cerrados
                      </span>
                    ) : cls.isEnrolled ? (
                      <span className={styles.enrolledPill}>
                        <CheckCircle2 size={13} /> Cupo reservado
                      </span>
                    ) : isFull ? (
                      <span className={styles.fullPill}>
                        <AlertCircle size={13} /> Cupos llenos
                      </span>
                    ) : (
                      <span className={styles.availablePill}>
                        {cls.availableSpots} cupos libres
                      </span>
                    )}
                  </div>

                  <div className={styles.classCardBody}>
                    <h3>{cls.title}</h3>
                    <p className={styles.classTimeText}>
                      <Clock size={14} color="var(--fg-gold-text)" /> {cls.startTime} - {cls.endTime} (
                      {cls.durationMinutes} min)
                    </p>
                    <p className={styles.classMetaText}>
                      <MapPin size={14} /> {branch.nombre} · {cls.room}
                    </p>
                    <p className={styles.classMetaText}>
                      <UserCheck size={14} /> Coach: {cls.coachName || coach.nombreCompleto}
                    </p>
                    {cls.coachComment && (
                      <p className={styles.classCoachNote}>
                        <MessageSquare size={13} color="var(--fg-gold-text)" /> Nota del Coach: &ldquo;
                        {cls.coachComment}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className={styles.quotaBarBox}>
                    <div className={styles.quotaBarLabels}>
                      <span>Ocupación de la clase</span>
                      <strong className={isFull ? styles.textDanger : styles.textGold}>
                        {cls.enrolledCount || 0}/{cls.maxSpots} cupos
                      </strong>
                    </div>
                    <div className={styles.quotaTrack}>
                      <div
                        className={isFull ? styles.quotaFillDanger : styles.quotaFillGold}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>

                  <div className={styles.classCardFooter}>
                    {isLive ? (
                      <button type="button" disabled className={styles.fullDisabledBtn}>
                        <Lock size={14} /> Clase en Curso (Cupos Cerrados)
                      </button>
                    ) : cls.isEnrolled ? (
                      <button
                        type="button"
                        disabled={processingClassId === cls.id}
                        className={styles.unenrollBtn}
                        onClick={() => handleEnrollClass(cls)}
                      >
                        {processingClassId === cls.id ? 'Procesando...' : 'Liberar mi cupo'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={processingClassId === cls.id}
                        className={isFull ? styles.fullDisabledBtn : styles.primaryGoldBtn}
                        onClick={() => handleEnrollClass(cls)}
                      >
                        {processingClassId === cls.id
                          ? 'Reservando...'
                          : isFull
                          ? 'Cupos Agotados'
                          : '+ Sumarme a la clase'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {activeWeekClassesList.length === 0 && (
              <div className={styles.emptyScheduleBox}>
                <Dumbbell size={36} color="var(--fg-gold-text)" />
                <h3>No hay clases activas pendientes en esta semana</h3>
                <p>
                  Puedes usar las flechas de abajo para consultar la semana siguiente o revisar el
                  historial en el calendario.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* =================================================================
            4. HORARIO SEMANAL INTERACTIVO (INSIGNIAS CON ICONOS VECTORIALES)
           ================================================================= */}
        <section className={styles.scheduleSection} data-tour="clases-horario">
          <div className={styles.sectionTitleRow}>
            <div>
              <h2>Horario Semanal Interactivo · {branch.nombre}</h2>
              <p className={styles.editorialSubtitle}>
                Usa las flechas para navegar entre semanas anteriores o venideras.
              </p>
            </div>

            <div className={styles.weekNavGroup}>
              <button
                type="button"
                className={styles.weekArrowBtn}
                onClick={() => goToWeek(weekOffset - 1)}
              >
                <ChevronLeft size={17} /> Semana anterior
              </button>
              <button
                type="button"
                className={styles.weekTodayBtn}
                onClick={() => goToWeek(0)}
              >
                Semana actual
              </button>
              <button
                type="button"
                className={styles.weekArrowBtn}
                onClick={() => goToWeek(weekOffset + 1)}
              >
                Semana siguiente <ChevronRight size={17} />
              </button>
            </div>
          </div>

          <div
            key={weekOffset}
            className={`${styles.scheduleTableCard} ${
              weekDir === 'next'
                ? styles.scheduleSlideNext
                : weekDir === 'prev'
                ? styles.scheduleSlidePrev
                : ''
            }`}
          >
            <div className={styles.scheduleGridHeader}>
              <div className={styles.timeCornerCell}>
                <Clock size={13} /> HORA
              </div>
              {weekDays.map((day, dayIdx) => (
                <div
                  key={day.iso}
                  className={`${styles.dayHeaderCell} ${
                    day.iso === todayIso ? styles.dayHeaderToday : ''
                  }`}
                  style={{ animationDelay: `${dayIdx * 45}ms` }}
                >
                  <strong>{day.label}</strong>
                  <span>
                    {day.iso === todayIso && <em className={styles.todayDot} />}
                    {day.iso === todayIso ? 'Hoy' : day.iso}
                  </span>
                </div>
              ))}
            </div>

            <div className={styles.scheduleGridBody}>
              {hoursGrid.map((hour, hourIdx) => (
                <div key={hour} className={styles.scheduleRow}>
                  <div className={styles.hourLabelCell}>{hour}</div>

                  {weekDays.map((day, dayIdx) => {
                    const classesInSlot = classesList.filter(
                      (c) =>
                        c.date === day.iso &&
                        c.startTime === hour &&
                        c.status !== 'cancelled',
                    );

                    return (
                      <div
                        key={`${day.iso}-${hour}`}
                        className={`${styles.scheduleCell} ${
                          day.iso === todayIso ? styles.scheduleCellToday : ''
                        }`}
                      >
                        {classesInSlot.map((cls) => {
                          const isLive = cls.status === 'in_progress';
                          const isCompleted = cls.status === 'completed';
                          const isOtherPersonal = Boolean(cls.isOtherStudentPersonal);
                          const isFull =
                            isOtherPersonal ||
                            Number(cls.enrolledCount || 0) >= Number(cls.maxSpots || 15);

                          return (
                            <div
                              key={cls.id}
                              style={{
                                animationDelay: `${Math.min(700, 120 + dayIdx * 50 + hourIdx * 30)}ms`,
                              }}
                              onClick={() => {
                                if (isOtherPersonal) {
                                  showToast(
                                    'Este horario ya está reservado para una sesión privada 1 a 1 de otro atleta.',
                                    'error',
                                  );
                                  return;
                                }
                                if (isLive) {
                                  showToast(
                                    'Esta clase ya está en curso y sus cupos están cerrados.',
                                    'error',
                                  );
                                  return;
                                }
                                if (isCompleted) {
                                  showToast('Esta clase o sesión ya finalizó.', 'error');
                                  return;
                                }
                                setSelectedClassModal(cls);
                              }}
                              className={`${styles.scheduledClassBlock} ${
                                isLive
                                  ? styles.blockInProgress
                                  : isCompleted
                                  ? styles.blockCompleted
                                  : cls.isEnrolled
                                  ? styles.blockEnrolled
                                  : isFull
                                  ? styles.blockFull
                                  : ''
                              }`}
                            >
                              <div className={styles.scheduledBlockTop}>
                                <strong title={cls.title}>{cls.title}</strong>
                                {isLive ? (
                                  <span className={styles.liveTagPill}>
                                    <Radio size={11} /> En curso
                                  </span>
                                ) : isCompleted ? (
                                  <span className={styles.completedTagPill}>
                                    <CheckCircle2 size={11} /> Completada
                                  </span>
                                ) : isOtherPersonal ? (
                                  <span className={styles.reservedTagPill}>
                                    <Lock size={11} /> Reservado
                                  </span>
                                ) : (
                                  cls.isEnrolled && (
                                    <span className={styles.miniEnrolledTag}>
                                      <CheckCircle2 size={11} /> Inscrito
                                    </span>
                                  )
                                )}
                              </div>

                              <span>
                                {cls.startTime} - {cls.endTime} ({cls.durationMinutes}m)
                              </span>

                              <div className={styles.scheduledBlockFoot}>
                                <small>{cls.room}</small>
                                {isLive ? (
                                  <strong className={styles.textDanger}>Cupos cerrados</strong>
                                ) : isCompleted ? (
                                  <strong className={styles.textMuted}>Finalizada</strong>
                                ) : (
                                  <strong className={isFull ? styles.textDanger : styles.textGold}>
                                    {cls.enrolledCount || 0}/{cls.maxSpots} cupos
                                  </strong>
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
          </div>
        </section>
      </div>

      {/* =================================================================
          5. MODAL PARA SOLICITAR SESIÓN PRIVADA 1 A 1 AL COACH
         ================================================================= */}
      {isRequestSessionOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsRequestSessionOpen(false)}>
          <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>
                <Sparkles size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Solicitar Sesión Privada 1 a 1
              </h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsRequestSessionOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRequestSessionSubmit} className={styles.modalBody}>
              <p className={styles.modalMetaRow}>
                Coach asignado en <strong>{branch.nombre}</strong>:{' '}
                <strong>{coach.nombreCompleto}</strong>
              </p>

              <div className={styles.popoverRow3}>
                <div>
                  <label className={styles.fieldLabel}>Fecha</label>
                  <input
                    type="date"
                    required
                    className={styles.modalInput}
                    value={sessionRequestForm.requestedDate}
                    onChange={(e) =>
                      setSessionRequestForm({
                        ...sessionRequestForm,
                        requestedDate: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Hora</label>
                  <input
                    type="time"
                    required
                    className={styles.modalInput}
                    value={sessionRequestForm.requestedTime}
                    onChange={(e) =>
                      setSessionRequestForm({
                        ...sessionRequestForm,
                        requestedTime: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Duración (Máx 1.5h)</label>
                  <select
                    className={styles.modalInput}
                    value={sessionRequestForm.durationMinutes}
                    onChange={(e) =>
                      setSessionRequestForm({
                        ...sessionRequestForm,
                        durationMinutes: Number(e.target.value),
                      })
                    }
                  >
                    <option value={45}>45 min</option>
                    <option value={60}>60 min (1h)</option>
                    <option value={90}>90 min (1.5h)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>Objetivo o enfoque de la sesión</label>
                <input
                  type="text"
                  required
                  className={styles.modalInput}
                  placeholder="Ej: Técnica de peso muerto / Evaluación de fuerza"
                  value={sessionRequestForm.objective}
                  onChange={(e) =>
                    setSessionRequestForm({
                      ...sessionRequestForm,
                      objective: e.target.value,
                    })
                  }
                />
              </div>

              {scheduleConflictError ? (
                <div className={styles.conflictAlertBox}>
                  <AlertCircle size={15} />
                  <span>{scheduleConflictError}</span>
                </div>
              ) : (
                <div className={styles.availableSlotOkBox}>
                  <CheckCircle2 size={15} />
                  <span>Bloque horario disponible en {branch.nombre}</span>
                </div>
              )}

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => setIsRequestSessionOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={requestingSession || !!scheduleConflictError}
                  className={styles.primaryGoldBtn}
                  style={{ width: 'auto' }}
                >
                  {requestingSession ? 'Enviando solicitud...' : 'Enviar Solicitud al Coach'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================
          6. MODAL DE INSCRIPCIÓN A CLASE DESDE EL HORARIO
         ================================================================= */}
      {selectedClassModal && (
        <div className={styles.modalOverlay} onClick={() => setSelectedClassModal(null)}>
          <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3>Inscripción a Clase · {branch.nombre}</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setSelectedClassModal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.modalBody}>
              <h4 className={styles.modalClassTitle}>{selectedClassModal.title}</h4>
              <p className={styles.modalMetaRow}>
                <Calendar size={15} color="var(--fg-gold-text)" /> Fecha:{' '}
                <strong>{selectedClassModal.date}</strong> · {selectedClassModal.startTime} a{' '}
                {selectedClassModal.endTime} hrs
              </p>
              <p className={styles.modalMetaRow}>
                <MapPin size={15} color="var(--fg-gold-text)" /> Sucursal: <strong>{branch.nombre}</strong> (
                {branch.ubicacionCompleta})
              </p>
              <p className={styles.modalMetaRow}>
                <Users size={15} color="var(--fg-gold-text)" /> Cupos ocupados:{' '}
                <strong>
                  {selectedClassModal.enrolledCount || 0} / {selectedClassModal.maxSpots}
                </strong>
              </p>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => setSelectedClassModal(null)}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  disabled={processingClassId === selectedClassModal.id}
                  className={
                    selectedClassModal.isEnrolled
                      ? styles.unenrollBtn
                      : Number(selectedClassModal.enrolledCount || 0) >=
                        Number(selectedClassModal.maxSpots || 15)
                      ? styles.fullDisabledBtn
                      : styles.primaryGoldBtn
                  }
                  onClick={() => handleEnrollClass(selectedClassModal)}
                >
                  {selectedClassModal.isEnrolled
                    ? 'Liberar mi cupo'
                    : Number(selectedClassModal.enrolledCount || 0) >=
                      Number(selectedClassModal.maxSpots || 15)
                    ? 'Cupos Llenos (No disponible)'
                    : 'Confirmar y Ocupar 1 Cupo'}
                </button>
              </div>
            </div>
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

      <Footer />
    </div>
  );
}