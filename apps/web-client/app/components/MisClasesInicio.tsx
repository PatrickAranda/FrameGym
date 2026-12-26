'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { auth } from '@/lib/firebase';
import { toLocalIso } from '@/lib/dates';
import Toast from './toast/Toast';
import Bone, { times } from './skeleton/Bone';
import styles from './MisClasesInicio.module.css';
import {
  CalendarCheck,
  CalendarPlus,
  Clock,
  MapPin,
  UserCheck,
  Hourglass,
  ArrowRight,
  Dumbbell,
  Radio,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const MAX_AVAILABLE = 6;

const formatDay = (iso: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  const today = toLocalIso();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (iso === today) return 'Hoy';
  if (iso === toLocalIso(tomorrow)) return 'Mañana';
  return date.toLocaleDateString('es-CL', { weekday: 'short', day: '2-digit', month: 'short' });
};

const byDateTime = (a: any, b: any) =>
  `${a.date || a.requestedDate} ${a.startTime || a.requestedTime}`.localeCompare(
    `${b.date || b.requestedDate} ${b.startTime || b.requestedTime}`,
  );

/**
 * Sección de Inicio con las clases/sesiones del socio y las que tiene disponibles
 * para sumarse. Usa el mismo endpoint que /clases (/user/classes-hub).
 */
export default function MisClasesInicio() {
  const [hub, setHub] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fetchHub = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await apiFetch(`${API_URL}/user/classes-hub`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setHub(await res.json());
    } catch (err) {
      console.error('Error cargando clases para Inicio:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHub();
  }, [fetchHub]);

  const { mine, pending, available } = useMemo(() => {
    const today = toLocalIso();
    const classes: any[] = hub?.classes || [];
    const upcoming = classes.filter(
      (c) => c.date >= today && c.status !== 'completed' && c.status !== 'cancelled',
    );

    const mineList = upcoming.filter((c) => c.isEnrolled).sort(byDateTime);

    // Solicitudes 1 a 1 pendientes y vigentes (las aprobadas ya aparecen como clase)
    const pendingList = (hub?.sessionRequests || [])
      .filter((r: any) => r.status === 'pending' && String(r.requestedDate) >= today)
      .sort(byDateTime);

    const availableList = upcoming
      .filter(
        (c) =>
          !c.isEnrolled &&
          !c.isOtherStudentPersonal &&
          !c.isPersonal &&
          c.status === 'scheduled' &&
          Number(c.enrolledCount || 0) < Number(c.maxSpots || 15),
      )
      .sort(byDateTime)
      .slice(0, MAX_AVAILABLE);

    return { mine: mineList, pending: pendingList, available: availableList };
  }, [hub]);

  const handleJoin = async (cls: any) => {
    const user = auth.currentUser;
    if (!user) return;
    setJoiningId(cls.id);
    try {
      const token = await user.getIdToken();
      const res = await apiFetch(`${API_URL}/user/classes/${cls.id}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        setToast({ message: msg || 'No pudimos reservar tu cupo.', type: 'error' });
        return;
      }
      setToast({ message: data.message || `¡Te sumaste a "${cls.title}"!`, type: 'success' });
      await fetchHub();
    } catch {
      setToast({ message: 'Error de conexión al reservar tu cupo.', type: 'error' });
    } finally {
      setJoiningId(null);
    }
  };

  if (loading) return <MisClasesInicioSkeleton />;
  if (!hub) return null;

  const branchName = hub?.branch?.nombre || 'tu sede';
  const coachName = hub?.coach?.nombreCompleto || 'Coach de sede';

  return (
    <section className={styles.wrapper} data-tour="inicio-clases">
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}

      {/* ====== MIS CLASES Y SESIONES ====== */}
      <div className={styles.column}>
        <header className={styles.header}>
          <span className={styles.iconBox}>
            <CalendarCheck size={18} />
          </span>
          <div>
            <h2 className={styles.title}>
              Mis clases y sesiones
              <span className={styles.counter}>{mine.length + pending.length}</span>
            </h2>
            <p className={styles.subtitle}>Tus próximos entrenamientos en {branchName}</p>
          </div>
        </header>

        {mine.length === 0 && pending.length === 0 ? (
          <div className={styles.empty}>
            <Dumbbell size={26} />
            <p>Aún no estás inscrito en ninguna clase. ¡Súmate a una de las disponibles!</p>
          </div>
        ) : (
          <div className={styles.list}>
            {mine.map((cls, i) => (
              <article
                key={cls.id}
                className={`${styles.item} ${styles.itemMine}`}
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <div className={styles.dateChip}>
                  <span>{formatDay(cls.date)}</span>
                  <strong>{cls.startTime}</strong>
                </div>
                <div className={styles.itemBody}>
                  <h3>{cls.title}</h3>
                  <p>
                    <Clock size={13} /> {cls.startTime} - {cls.endTime} · {cls.durationMinutes} min
                  </p>
                  <p>
                    <MapPin size={13} /> {cls.room || branchName}
                  </p>
                </div>
                {cls.status === 'in_progress' ? (
                  <span className={`${styles.pill} ${styles.pillLive}`}>
                    <Radio size={12} /> En curso
                  </span>
                ) : (
                  <span className={`${styles.pill} ${styles.pillMine}`}>
                    {cls.isPersonal ? '1 a 1' : 'Inscrito'}
                  </span>
                )}
              </article>
            ))}

            {pending.map((req: any, i: number) => (
              <article
                key={`req-${req.id}`}
                className={`${styles.item} ${styles.itemPending}`}
                style={{ animationDelay: `${(mine.length + i) * 70}ms` }}
              >
                <div className={styles.dateChip}>
                  <span>{formatDay(req.requestedDate)}</span>
                  <strong>{req.requestedTime}</strong>
                </div>
                <div className={styles.itemBody}>
                  <h3>Sesión privada 1 a 1</h3>
                  <p>
                    <UserCheck size={13} /> {coachName}
                  </p>
                  <p>
                    <Clock size={13} /> {req.durationMinutes || 60} min
                  </p>
                </div>
                <span className={`${styles.pill} ${styles.pillPending}`}>
                  <Hourglass size={12} /> Pendiente
                </span>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* ====== DISPONIBLES PARA UNIRSE ====== */}
      <div className={styles.column}>
        <header className={styles.header}>
          <span className={styles.iconBox}>
            <CalendarPlus size={18} />
          </span>
          <div>
            <h2 className={styles.title}>
              Disponibles para unirte
              <span className={styles.counter}>{available.length}</span>
            </h2>
            <p className={styles.subtitle}>Próximas clases con cupos libres</p>
          </div>
          <Link href="/clases" className={styles.seeAll}>
            Ver horario <ArrowRight size={14} />
          </Link>
        </header>

        {available.length === 0 ? (
          <div className={styles.empty}>
            <CalendarPlus size={26} />
            <p>No hay clases con cupos disponibles por ahora.</p>
          </div>
        ) : (
          <div className={styles.list}>
            {available.map((cls, i) => {
              const enrolled = Number(cls.enrolledCount || 0);
              const max = Number(cls.maxSpots || 15);
              const pct = Math.min(100, Math.round((enrolled / Math.max(1, max)) * 100));
              return (
                <article
                  key={cls.id}
                  className={styles.item}
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <div className={styles.dateChip}>
                    <span>{formatDay(cls.date)}</span>
                    <strong>{cls.startTime}</strong>
                  </div>
                  <div className={styles.itemBody}>
                    <h3>{cls.title}</h3>
                    <p>
                      <UserCheck size={13} /> {cls.coachName || coachName}
                    </p>
                    <div className={styles.quota}>
                      <div className={styles.quotaTrack}>
                        <div className={styles.quotaFill} style={{ width: `${pct}%` }} />
                      </div>
                      <small>
                        {Math.max(0, max - enrolled)} cupos libres
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.joinBtn}
                    disabled={joiningId === cls.id}
                    onClick={() => handleJoin(cls)}
                  >
                    {joiningId === cls.id ? 'Uniendo…' : '+ Unirme'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function MisClasesInicioSkeleton() {
  return (
    <section className={styles.wrapper} aria-busy="true" aria-label="Cargando tus clases">
      {times(2, (col) => (
        <div key={col} className={styles.column}>
          <header className={styles.header}>
            <Bone w={38} h={38} r={10} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Bone w={200} h={18} />
              <Bone w={240} h={10} />
            </div>
          </header>
          <div className={styles.list}>
            {times(3, (i) => (
              <div key={i} className={styles.item} style={{ animation: 'none' }}>
                <Bone w={64} h={52} r={10} />
                <div className={styles.itemBody}>
                  <Bone w="70%" h={14} />
                  <Bone w="50%" h={10} />
                </div>
                <Bone w={76} h={30} r={999} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
