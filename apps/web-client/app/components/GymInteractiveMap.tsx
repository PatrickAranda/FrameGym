'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useEffect, useState } from 'react';
import styles from '../dashboard/Dashboard.module.css';
import PlanoBaseSvg from './PlanoBaseSvg';
import { auth } from '../../lib/firebase';
import { MapPinIcon, StarIcon, DumbbellIcon, AlertTriangleIcon } from './GymIcons';
import { apiFetch } from '@/lib/api-fetch';

interface MaquinaMapa {
  id: string;
  nombre: string;
  zona: string;
  piso: number;
  estado: 'operativa' | 'mantenimiento' | 'fuera_de_servicio';
  descripcion: string;
  imagenUrl?: string;
  x: number;
  y: number;
}

interface Sucursal {
  id: string;
  Nombre: string;
  Comuna: string;
  Dirección: string;
  Puntuación: string;
  mapaUrl: string;
  maquinas: MaquinaMapa[];
}

export default function GymInteractiveMap() {
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [pisoActual, setPisoActual] = useState<number>(1);
  const [filtroEstado, setFiltroEstado] = useState<string>('todos');
  const [maquinaActiva, setMaquinaActiva] = useState<MaquinaMapa | null>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reporteComentario, setReporteComentario] = useState('');
  const [enviandoReporte, setEnviandoReporte] = useState(false);
  const [mensajeReporte, setMensajeReporte] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSucursales = async () => {
      try {
        const res = await apiFetch(`${API_BASE_URL}/sucursales`);
        if (!res.ok) return;
        const data: Sucursal[] = await res.json();
        setSucursales(data);
        if (data.length > 0) setSelectedId(data[0].id);
      } catch (err) {
        console.error('Error cargando sucursales:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchSucursales();
  }, []);

  const sucursalActual = sucursales.find((s) => s.id === selectedId);
  const maquinasDelPiso = sucursalActual?.maquinas.filter((m) => (m.piso || 1) === pisoActual) || [];
  const maquinasFiltradas = maquinasDelPiso.filter((m) =>
    filtroEstado === 'todos' ? true : m.estado === filtroEstado
  );

  const handleEnviarReporte = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maquinaActiva || !sucursalActual) return;

    setEnviandoReporte(true);
    try {
      const user = auth.currentUser;
      const res = await apiFetch(`${API_BASE_URL}/sucursales/${sucursalActual.id}/maquinas/${maquinaActiva.id}/reportar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.uid || 'anonimo',
          comentario: reporteComentario || 'Avería reportada por usuario',
        }),
      });

      if (res.ok) {
        setMensajeReporte('Ticket generado con éxito. Equipo técnico notificado.');
        setReporteComentario('');
        setTimeout(() => {
          setShowReportModal(false);
          setMensajeReporte('');
        }, 2500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setEnviandoReporte(false);
    }
  };

  if (loading) return null;

  return (
    <section className={styles.mapSection}>
      <div className={styles.mapHeader}>
        <div>
          <h2 className={styles.mapTitle}>MAPA INTERACTIVO DE SEDES</h2>
          {sucursalActual && (
            <p className={styles.mapAddress}>
              <MapPinIcon /> {sucursalActual.Dirección}, {sucursalActual.Comuna} — <StarIcon /> {sucursalActual.Puntuación}
            </p>
          )}
        </div>

        <div className={styles.mapControls}>
          <select
            className={styles.branchSelect}
            value={selectedId}
            onChange={(e) => { setSelectedId(e.target.value); setMaquinaActiva(null); }}
          >
            {sucursales.map((suc) => (
              <option key={suc.id} value={suc.id}>{suc.Nombre}</option>
            ))}
          </select>

          <div className={styles.floorTabs}>
            <button
              type="button"
              className={`${styles.floorBtn} ${pisoActual === 1 ? styles.floorActive : ''}`}
              onClick={() => { setPisoActual(1); setMaquinaActiva(null); }}
            >
              Planta Baja
            </button>
            <button
              type="button"
              className={`${styles.floorBtn} ${pisoActual === 2 ? styles.floorActive : ''}`}
              onClick={() => { setPisoActual(2); setMaquinaActiva(null); }}
            >
              2° Piso
            </button>
          </div>

          <select
            className={styles.filterSelect}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
          >
            <option value="todos">Todas las máquinas</option>
            <option value="operativa">Operativas</option>
            <option value="mantenimiento">En Mantenimiento</option>
            <option value="fuera_de_servicio">Fuera de Servicio</option>
          </select>
        </div>
      </div>

      <div className={styles.mapGrid}>
        <div className={styles.mapViewport}>
          <div className={styles.mapInner}>
            {sucursalActual?.mapaUrl ? (
              <img src={sucursalActual.mapaUrl} alt="Plano" className={styles.floorplanImg} />
            ) : (
              <PlanoBaseSvg pisoActual={pisoActual} sucursalNombre={sucursalActual?.Nombre} />
            )}

            {maquinasFiltradas.map((maq) => (
              <button
                key={maq.id}
                type="button"
                onClick={() => { setMaquinaActiva(maq); setShowReportModal(false); setMensajeReporte(''); }}
                className={`${styles.imagePinContainer} ${styles[`border_${maq.estado}`]} ${
                  maquinaActiva?.id === maq.id ? styles.pinActive : ''
                }`}
                style={{ left: `${maq.x}%`, top: `${maq.y}%` }}
              >
                {maq.imagenUrl ? (
                  <img src={maq.imagenUrl} alt={maq.nombre} className={styles.pinThumb} />
                ) : (
                  <span className={styles.pinFallbackIcon}><DumbbellIcon /></span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.machineInfoCard}>
          {maquinaActiva ? (
            <div className={styles.machineDetail}>
              {maquinaActiva.imagenUrl && (
                <img src={maquinaActiva.imagenUrl} alt={maquinaActiva.nombre} className={styles.machinePhoto} />
              )}
              <span className={styles.zoneTag}>{maquinaActiva.zona} — Piso {maquinaActiva.piso || 1}</span>
              <h3 className={styles.machineName}>{maquinaActiva.nombre}</h3>

              <div className={`${styles.statusBadge} ${styles[`badge_${maquinaActiva.estado}`]}`}>
                {maquinaActiva.estado === 'operativa' && 'Operativa • Disponible'}
                {maquinaActiva.estado === 'mantenimiento' && 'En Mantenimiento'}
                {maquinaActiva.estado === 'fuera_de_servicio' && 'Fuera de Servicio'}
              </div>

              <p className={styles.machineDesc}>{maquinaActiva.descripcion || 'Sin observaciones adicionales.'}</p>

              {maquinaActiva.estado !== 'operativa' ? (
                <div style={{ background: 'rgba(239, 68, 68, 0.12)', border: '1px solid #ef4444', color: '#f87171', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                  Esta máquina se encuentra en mantenimiento y está siendo atendida por el servicio técnico.
                </div>
              ) : !showReportModal ? (
                <button
                  type="button"
                  onClick={() => setShowReportModal(true)}
                  className={styles.reportBtn}
                >
                  <AlertTriangleIcon /> Reportar máquina averiada
                </button>
              ) : (
                <form onSubmit={handleEnviarReporte} className={styles.reportForm}>
                  <h4 style={{ color: '#f87171', fontSize: '0.95rem', margin: 0 }}>Generar Ticket de Avería</h4>
                  {mensajeReporte ? (
                    <p style={{ color: '#34d399', fontWeight: 'bold', fontSize: '0.85rem' }}>{mensajeReporte}</p>
                  ) : (
                    <>
                      <textarea
                        className={styles.textarea}
                        placeholder="Describe el problema (ej: cable suelto, polea atascada...)"
                        value={reporteComentario}
                        onChange={e => setReporteComentario(e.target.value)}
                        rows={2}
                        required
                      />
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button type="submit" className={styles.submitReportBtn} disabled={enviandoReporte}>
                          {enviandoReporte ? 'Enviando...' : 'Enviar Ticket'}
                        </button>
                        <button type="button" onClick={() => setShowReportModal(false)} className={styles.cancelReportBtn}>
                          Cancelar
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </div>
          ) : (
            <div className={styles.emptySelection} style={{ textAlign: 'center', padding: '2.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ background: 'rgba(100, 116, 139, 0.1)', padding: '1rem', borderRadius: '50%', marginBottom: '0.75rem' }}>
                <DumbbellIcon />
              </div>
              <h4 style={{ color: '#ffffff', margin: '0.5rem 0', fontSize: '1.1rem' }}>Selecciona una máquina</h4>
              <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: '1.5', margin: 0 }}>
                Haz clic en cualquier miniatura sobre el plano para consultar su estado detallado o generar un ticket de reporte.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}