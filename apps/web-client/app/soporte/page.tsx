'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Gavel,
  HelpCircle,
  Inbox,
  ListFilter,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Snowflake,
  Star,
  UserMinus,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import SoporteSkeleton from './SoporteSkeleton';
import styles from './Soporte.module.css';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/* =========================================================================
   MODELO
   Los tickets viven en la colección `soporte`. Los creados desde este
   formulario son de soporte general; los creados desde /membresia traen
   categoriaModulo = 'MEMBRESIA' y un subtipo (CAMBIO_SEDE, BAJA_MEMBRESIA...).
   ========================================================================= */
interface Ticket {
  id: string;
  tipo: string;
  titulo: string;
  descripcion: string;
  respuesta: string | null;
  fechaCreacion: string;
  fechaRespuesta?: string | null;
  categoriaModulo?: string;
  subtipo?: string;
  estadoTicket?: string;
  sedeActual?: string;
  sedeDestino?: string;
  planActual?: string;
  folioMedico?: string;
  diasReposo?: number;
  archivoUrl?: string;
  archivoNombre?: string;
}

type Seccion = 'TODAS' | 'GENERAL' | 'MEMBRESIA';
type Estado = 'PENDIENTE' | 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO';
type Orden = 'RECIENTES' | 'ANTIGUOS';

const ESTADOS: Record<Estado, { label: string; className: string; icon: LucideIcon }> = {
  PENDIENTE: { label: 'Pendiente', className: 'statusPendiente', icon: Clock },
  EN_TRAMITE: { label: 'En trámite', className: 'statusTramite', icon: RefreshCw },
  CITADO_SEDE: { label: 'Citado a sede', className: 'statusCitado', icon: MapPin },
  RESUELTO: { label: 'Resuelto', className: 'statusResuelto', icon: CheckCircle2 },
};

/** Tipos que el socio puede crear desde el formulario. */
const TIPOS_FORMULARIO = ['Consulta', 'Reclamo', 'Apelación', 'Reseña'] as const;

/** Icono por tipo/subtipo de ticket. */
const ICONOS_TIPO: Record<string, LucideIcon> = {
  CONSULTA: HelpCircle,
  RECLAMO: AlertTriangle,
  APELACION: Gavel,
  RESENA: Star,
  CAMBIO_SEDE: ArrowRightLeft,
  CONGELAMIENTO_MEDICO: Snowflake,
  BAJA_MEMBRESIA: UserMinus,
  ARREGLO_MEMBRESIA: Wrench,
};

const SECCIONES: { id: Seccion; label: string; icon: LucideIcon }[] = [
  { id: 'TODAS', label: 'Todas', icon: Inbox },
  { id: 'GENERAL', label: 'Consultas y reclamos', icon: MessageSquare },
  { id: 'MEMBRESIA', label: 'Trámites de membresía', icon: CreditCard },
];

/* ---------- helpers ---------- */
const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

const esMembresia = (t: Ticket) =>
  t.categoriaModulo === 'MEMBRESIA' ||
  ['CAMBIO_SEDE', 'CONGELAMIENTO_MEDICO', 'BAJA_MEMBRESIA', 'ARREGLO_MEMBRESIA'].includes(
    String(t.subtipo || '').toUpperCase(),
  );

/** Unifica el estado: los tickets antiguos solo tienen `respuesta`. */
const estadoDe = (t: Ticket): Estado => {
  const e = String(t.estadoTicket || '').toUpperCase();
  if (e === 'EN_TRAMITE') return 'EN_TRAMITE';
  if (e === 'CITADO_SEDE') return 'CITADO_SEDE';
  if (e.startsWith('RESUELTO')) return 'RESUELTO';
  if (e === 'PENDIENTE') return 'PENDIENTE';
  return t.respuesta ? 'RESUELTO' : 'PENDIENTE';
};

/** Clave estable del tipo, para filtrar e iconos. */
const claveTipo = (t: Ticket) => {
  const sub = String(t.subtipo || '').toUpperCase();
  if (esMembresia(t) && sub) return sub;
  return normalizar(t.tipo || 'Consulta').replace(/\s+/g, '_');
};

const formatearFecha = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function SoportePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success',
  });

  const [formData, setFormData] = useState({
    tipo: 'Consulta',
    titulo: '',
    descripcion: '',
  });

  // Filtros
  const [seccion, setSeccion] = useState<Seccion>('TODAS');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<Estado | 'TODOS'>('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<Orden>('RECIENTES');
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  const cargarMisTickets = useCallback(async (currentUser: User) => {
    setLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/soporte/mis-tickets?uid=${currentUser.uid}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (res.ok) {
        const data = await res.json();
        setTickets(Array.isArray(data) ? data : []);
      } else {
        console.error('Error al cargar tickets:', res.statusText);
        showToast('No se pudieron cargar tus solicitudes anteriores.', 'error');
      }
    } catch (error) {
      console.error('Error de conexión:', error);
      showToast('Error de conexión al cargar tickets.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push('/login');
      } else {
        setUser(currentUser);
        cargarMisTickets(currentUser);
      }
    });
    return () => unsubscribe();
  }, [router, cargarMisTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setEnviando(true);

    try {
      const token = await user.getIdToken();

      const res = await apiFetch(`${API_URL}/soporte`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid: user.uid,
          userEmail: user.email,
          ...formData,
        }),
      });

      if (res.ok) {
        setFormData({ tipo: 'Consulta', titulo: '', descripcion: '' });
        showToast('Solicitud enviada correctamente. Te responderemos pronto.', 'success');
        await cargarMisTickets(user);
      } else {
        const errorData = await res.json().catch(() => ({}));
        showToast(`Error: ${errorData.message || res.statusText}`, 'error');
      }
    } catch {
      showToast('Error de conexión con el servidor.', 'error');
    } finally {
      setEnviando(false);
    }
  };

  /* ---------- derivados ---------- */
  const ticketsSeccion = useMemo(
    () =>
      tickets.filter((t) =>
        seccion === 'TODAS' ? true : seccion === 'MEMBRESIA' ? esMembresia(t) : !esMembresia(t),
      ),
    [tickets, seccion],
  );

  const conteoSecciones = useMemo(() => {
    const membresia = tickets.filter(esMembresia).length;
    return { TODAS: tickets.length, GENERAL: tickets.length - membresia, MEMBRESIA: membresia };
  }, [tickets]);

  const conteoEstados = useMemo(() => {
    const c: Record<Estado, number> = { PENDIENTE: 0, EN_TRAMITE: 0, CITADO_SEDE: 0, RESUELTO: 0 };
    ticketsSeccion.forEach((t) => { c[estadoDe(t)] += 1; });
    return c;
  }, [ticketsSeccion]);

  /** Tipos presentes en la sección actual (con su etiqueta legible). */
  const tiposDisponibles = useMemo(() => {
    const mapa = new Map<string, { label: string; count: number }>();
    ticketsSeccion.forEach((t) => {
      const key = claveTipo(t);
      const prev = mapa.get(key);
      mapa.set(key, { label: t.tipo || 'Consulta', count: (prev?.count || 0) + 1 });
    });
    return Array.from(mapa.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [ticketsSeccion]);

  const ticketsFiltrados = useMemo(() => {
    const q = normalizar(busqueda);
    const lista = ticketsSeccion.filter((t) => {
      if (filtroTipo !== 'TODOS' && claveTipo(t) !== filtroTipo) return false;
      if (filtroEstado !== 'TODOS' && estadoDe(t) !== filtroEstado) return false;
      if (q) {
        const texto = normalizar(`${t.titulo} ${t.descripcion} ${t.tipo} ${t.respuesta || ''}`);
        if (!texto.includes(q)) return false;
      }
      return true;
    });
    return lista.sort((a, b) => {
      const diff = new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime();
      return orden === 'RECIENTES' ? diff : -diff;
    });
  }, [ticketsSeccion, filtroTipo, filtroEstado, busqueda, orden]);

  const hayFiltros = filtroTipo !== 'TODOS' || filtroEstado !== 'TODOS' || busqueda.trim() !== '';

  const limpiarFiltros = () => {
    setFiltroTipo('TODOS');
    setFiltroEstado('TODOS');
    setBusqueda('');
  };

  const cambiarSeccion = (s: Seccion) => {
    setSeccion(s);
    setFiltroTipo('TODOS'); // los tipos cambian según la sección
  };

  const toggleExpandido = (id: string) => {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading && !user) {
    return (
      <SoporteSkeleton />
    );
  }

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={() => auth.signOut()} />

      <main className={`${styles.contentWrapper} fg-page-enter`}>
        {/* ---------- CABECERA ---------- */}
        <header className={styles.pageHeader}>
          <div>
            <span className={styles.kicker}>Espacio atleta</span>
            <h1 className={styles.title}>Centro de Soporte</h1>
            <p className={styles.subtitle}>
              Envía consultas, reclamos o apelaciones y revisa el estado de tus trámites de membresía.
            </p>
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => user && cargarMisTickets(user)}
            disabled={loading}
            title="Actualizar solicitudes"
            aria-label="Actualizar solicitudes"
          >
            <RefreshCw size={16} className={loading ? styles.spin : undefined} />
          </button>
        </header>

        {/* ---------- RESUMEN POR ESTADO (clic = filtro) ---------- */}
        <section className={styles.statsRow} aria-label="Resumen por estado">
          {(Object.keys(ESTADOS) as Estado[]).map((estado) => {
            const cfg = ESTADOS[estado];
            const Icon = cfg.icon;
            const activo = filtroEstado === estado;
            return (
              <button
                key={estado}
                type="button"
                className={`fg-gradient-card ${styles.statCard} ${activo ? styles.statCardActive : ''}`}
                onClick={() => setFiltroEstado(activo ? 'TODOS' : estado)}
                aria-pressed={activo}
              >
                <span className={`fg-icon-badge ${styles[cfg.className]}`}>
                  <Icon size={18} />
                </span>
                <span className={styles.statText}>
                  <strong>{conteoEstados[estado]}</strong>
                  <small>{cfg.label}</small>
                </span>
              </button>
            );
          })}
        </section>

        <div className={styles.layoutGrid}>
          {/* ---------- FORMULARIO ---------- */}
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <span className="fg-icon-badge"><Send size={18} /></span>
              <div>
                <span className={styles.kicker}>Nueva solicitud</span>
                <h2 className={styles.panelTitle}>¿En qué te ayudamos?</h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} className={styles.form}>
              <div className={styles.formGroup}>
                <label>Tipo</label>
                <div className={styles.tipoGrid} role="radiogroup" aria-label="Tipo de solicitud">
                  {TIPOS_FORMULARIO.map((tipo) => {
                    const Icon = ICONOS_TIPO[normalizar(tipo)] || HelpCircle;
                    const activo = formData.tipo === tipo;
                    return (
                      <button
                        key={tipo}
                        type="button"
                        role="radio"
                        aria-checked={activo}
                        className={`${styles.tipoOption} ${activo ? styles.tipoOptionActive : ''}`}
                        onClick={() => setFormData({ ...formData, tipo })}
                      >
                        <Icon size={16} />
                        {tipo}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="soporte-titulo">Título</label>
                <input
                  id="soporte-titulo"
                  type="text"
                  required
                  maxLength={120}
                  value={formData.titulo}
                  onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                  className={styles.input}
                  placeholder="Ej: Problema con..."
                />
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="soporte-descripcion">Descripción</label>
                <textarea
                  id="soporte-descripcion"
                  required
                  rows={5}
                  value={formData.descripcion}
                  onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                  className={styles.textarea}
                  placeholder="Escribe aquí los detalles..."
                />
              </div>

              <button type="submit" disabled={enviando} className={`fg-btn-gold ${styles.submitBtn}`}>
                <Send size={16} />
                {enviando ? 'Enviando...' : 'Enviar solicitud'}
              </button>
            </form>

            <p className={styles.formHint}>
              ¿Cambio de sede, congelamiento o baja? Esos trámites se inician desde{' '}
              <Link href="/membresia">Membresía</Link> y aparecen aquí para que sigas su estado.
            </p>
          </section>

          {/* ---------- LISTADO ---------- */}
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <span className="fg-icon-badge"><Inbox size={18} /></span>
              <div>
                <span className={styles.kicker}>Historial</span>
                <h2 className={styles.panelTitle}>Mis solicitudes</h2>
              </div>
            </div>

            {/* Secciones */}
            <div className={styles.tabs} role="tablist">
              {SECCIONES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={seccion === id}
                  className={`${styles.tab} ${seccion === id ? styles.tabActive : ''}`}
                  onClick={() => cambiarSeccion(id)}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                  <span className={styles.tabCount}>{conteoSecciones[id]}</span>
                </button>
              ))}
            </div>

            {/* Filtros */}
            <div className={styles.filtersBar}>
              <div className={styles.searchBox}>
                <Search size={15} />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por título, descripción o respuesta"
                  aria-label="Buscar solicitudes"
                />
              </div>
              <div className={styles.selectWrap}>
                <ListFilter size={14} />
                <select
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value as Estado | 'TODOS')}
                  aria-label="Filtrar por estado"
                >
                  <option value="TODOS">Todos los estados</option>
                  {(Object.keys(ESTADOS) as Estado[]).map((e) => (
                    <option key={e} value={e}>{ESTADOS[e].label}</option>
                  ))}
                </select>
              </div>
              <div className={styles.selectWrap}>
                <CalendarDays size={14} />
                <select
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as Orden)}
                  aria-label="Ordenar"
                >
                  <option value="RECIENTES">Más recientes</option>
                  <option value="ANTIGUOS">Más antiguas</option>
                </select>
              </div>
            </div>

            {tiposDisponibles.length > 1 && (
              <div className={styles.chipsRow} aria-label="Filtrar por tipo">
                <button
                  type="button"
                  className={`${styles.chip} ${filtroTipo === 'TODOS' ? styles.chipActive : ''}`}
                  onClick={() => setFiltroTipo('TODOS')}
                >
                  Todos los tipos
                </button>
                {tiposDisponibles.map(([key, { label, count }]) => {
                  const Icon = ICONOS_TIPO[key] || HelpCircle;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.chip} ${filtroTipo === key ? styles.chipActive : ''}`}
                      onClick={() => setFiltroTipo(filtroTipo === key ? 'TODOS' : key)}
                    >
                      <Icon size={13} />
                      {label}
                      <span className={styles.chipCount}>{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {hayFiltros && (
              <div className={styles.resultsInfo}>
                <span>
                  {ticketsFiltrados.length} de {ticketsSeccion.length} solicitudes
                </span>
                <button type="button" className={styles.clearBtn} onClick={limpiarFiltros}>
                  <X size={13} /> Limpiar filtros
                </button>
              </div>
            )}

            {loading ? (
              <div className={styles.ticketsGrid}>
                {[0, 1, 2].map((i) => <div key={i} className={`fg-skeleton ${styles.skeleton}`} />)}
              </div>
            ) : ticketsFiltrados.length === 0 ? (
              <div className={styles.emptyState}>
                <Inbox size={34} />
                {tickets.length === 0 ? (
                  <p>No has creado ninguna solicitud aún.</p>
                ) : ticketsSeccion.length === 0 ? (
                  <p>No tienes solicitudes en esta sección.</p>
                ) : (
                  <>
                    <p>Ninguna solicitud coincide con los filtros.</p>
                    <button type="button" className={styles.clearBtn} onClick={limpiarFiltros}>
                      <X size={13} /> Limpiar filtros
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className={styles.ticketsGrid}>
                {ticketsFiltrados.map((ticket) => {
                  const estado = estadoDe(ticket);
                  const cfg = ESTADOS[estado];
                  const TipoIcon = ICONOS_TIPO[claveTipo(ticket)] || HelpCircle;
                  const abierto = expandidos.has(ticket.id);
                  const membresia = esMembresia(ticket);
                  return (
                    <article
                      key={ticket.id}
                      className={`fg-gradient-card ${styles.card} ${styles[`accent_${estado}`]}`}
                    >
                      <div className={styles.cardHeader}>
                        <span className={`fg-icon-badge ${styles.cardIcon}`}>
                          <TipoIcon size={17} />
                        </span>
                        <div className={styles.cardMeta}>
                          <span className={styles.badge}>
                            {membresia && <CreditCard size={11} />}
                            {ticket.tipo}
                          </span>
                          <span className={styles.cardDate}>{formatearFecha(ticket.fechaCreacion)}</span>
                        </div>
                        <span className={`${styles.statusPill} ${styles[cfg.className]}`}>
                          <cfg.icon size={12} />
                          {cfg.label}
                        </span>
                      </div>

                      <h3 className={styles.cardTitle}>{ticket.titulo}</h3>
                      <p className={`${styles.cardDesc} ${abierto ? '' : styles.clamp}`}>
                        {ticket.descripcion}
                      </p>

                      {membresia && (ticket.sedeActual || ticket.sedeDestino || ticket.planActual) && (
                        <div className={styles.detailsRow}>
                          {ticket.planActual && <span><CreditCard size={12} /> {ticket.planActual}</span>}
                          {ticket.sedeActual && <span><MapPin size={12} /> {ticket.sedeActual}</span>}
                          {ticket.sedeDestino && (
                            <span><ArrowRightLeft size={12} /> {ticket.sedeDestino}</span>
                          )}
                        </div>
                      )}

                      {ticket.archivoUrl && (
                        <a
                          href={ticket.archivoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.attachment}
                        >
                          Ver adjunto{ticket.archivoNombre ? `: ${ticket.archivoNombre}` : ''}
                        </a>
                      )}

                      {(ticket.descripcion?.length || 0) > 140 && (
                        <button
                          type="button"
                          className={styles.moreBtn}
                          onClick={() => toggleExpandido(ticket.id)}
                          aria-expanded={abierto}
                        >
                          {abierto ? 'Ver menos' : 'Ver más'}
                          <ChevronDown size={14} className={abierto ? styles.rotated : undefined} />
                        </button>
                      )}

                      <div className={styles.responseArea}>
                        {ticket.respuesta ? (
                          <div className={styles.adminResponse}>
                            <strong>
                              Respuesta del equipo
                              {ticket.fechaRespuesta ? ` · ${formatearFecha(ticket.fechaRespuesta)}` : ''}
                            </strong>
                            <p>{ticket.respuesta}</p>
                          </div>
                        ) : (
                          <p className={styles.waitingText}>
                            <Clock size={13} /> Esperando respuesta del equipo...
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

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
