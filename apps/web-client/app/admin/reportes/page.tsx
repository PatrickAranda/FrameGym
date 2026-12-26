'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { FiLifeBuoy as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '@/app/components/toast/Toast';
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './Reportes.module.css';
import {
  FiHelpCircle,
  FiCpu,
  FiCheckCircle,
  FiClock,
  FiSearch,
  FiMapPin,
  FiHash,
  FiUser,
  FiAlertTriangle,
  FiImage,
  FiTool,
  FiX,
  FiFileText,
  FiExternalLink,
  FiSend,
  FiMessageSquare,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

interface TicketSoporte {
  id: string;
  uid?: string;
  userName?: string;
  userEmail: string;
  tipo: string;
  subtipo?: string;
  categoriaModulo?: string;
  titulo: string;
  descripcion: string;
  respuesta: string | null;
  estadoTicket?:
    | 'PENDIENTE'
    | 'EN_TRAMITE'
    | 'CITADO_SEDE'
    | 'RESUELTO_ONLINE'
    | string;
  sedeActual?: string;
  sedeDestino?: string;
  sedeDestinoId?: string;
  planActual?: string;
  folioMedico?: string;
  diasReposo?: number;
  justificativo?: string;
  archivoUrl?: string;
  archivoNombre?: string;
  motivoBaja?: string;
  fechaCreacion: string;
  fechaRespuesta?: string | null;
}

interface ReporteMaquina {
  docId: string;
  id: string;
  createdAt: string;
  fecha: string;
  descripcion: string;
  estadoTicket: 'PENDIENTE' | 'EN_REVISION' | 'RESUELTO' | string;
  fotoUrl?: string;
  maquina: string;
  maquinaId: string;
  qrcode: string;
  sede: string;
  sucursalId: string;
  tipoProblema: string;
  userEmail: string;
  userId: string;
  userName: string;
  respuestaAdmin?: string | null;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function AdminSoportePage() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState('soporte' as 'soporte' | 'atlas' | 'maquinas');
  const [atlasFilter, setAtlasFilter] = useState(
    'ALL' as 'ALL' | 'CONGELAMIENTO_MEDICO' | 'CAMBIO_SEDE' | 'ARREGLO_MEMBRESIA' | 'BAJA_MEMBRESIA',
  );
  const [soporteSubFilter, setSoporteSubFilter] = useState(
    'ALL' as
      | 'ALL'
      | 'GENERAL'
      | 'CONGELAMIENTO_MEDICO'
      | 'CAMBIO_SEDE'
      | 'ARREGLO_MEMBRESIA'
      | 'BAJA_MEMBRESIA',
  );

  const [tickets, setTickets] = useState([] as TicketSoporte[]);
  const [machineReports, setMachineReports] = useState([] as ReporteMaquina[]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Estados Modal Ticket Soporte y Trámites de Membresía (Colección soporte)
  const [ticketSeleccionado, setTicketSeleccionado] = useState(
    null as TicketSoporte | null,
  );
  const [textoRespuesta, setTextoRespuesta] = useState('');
  const [applySystemChanges, setApplySystemChanges] = useState(true);
  const [plantillaKey, setPlantillaKey] = useState('custom');
  const [submittingSoporte, setSubmittingSoporte] = useState(false);

  // Estados Modal Reporte de Máquina (Colección reportmachines)
  const [reporteMaqSeleccionado, setReporteMaqSeleccionado] = useState(
    null as ReporteMaquina | null,
  );
  const [nuevoEstadoTicketMaq, setNuevoEstadoTicketMaq] = useState('RESUELTO');
  const [nuevoEstadoMaquinaFisica, setNuevoEstadoMaquinaFisica] =
    useState('no_cambiar');
  const [respuestaMaquinaTexto, setRespuestaMaquinaTexto] = useState('');
  const [submittingMaquina, setSubmittingMaquina] = useState(false);

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success' as 'success' | 'error',
  });

  const PLANTILLAS: { [key: string]: string } = {
    reseña:
      '¡Gracias por tu reseña! Valoramos mucho tu opinión para seguir mejorando FrameGym.',
    apelacion:
      'Hemos recibido tu apelación. El equipo administrativo revisó tu caso y regularizó tu acceso en el sistema.',
    consulta:
      'Gracias por contactarnos. Hemos derivado tu consulta al área encargada de tu sede y ya fue solucionada.',
    en_tramite:
      'Hemos recibido tu solicitud y tus antecedentes. Nuestro equipo administrativo ya la puso en trámite y te confirmaremos a la brevedad.',
    asistencia_sede:
      'Para finalizar este trámite, por favor acércate a la recepción de tu sede FrameGym presentando tu cédula de identidad.',
    congelamiento_ok:
      'Hemos validado tu certificado médico y concretado el congelamiento de tu membresía vía online, sumando los días de reposo a tu fecha de vencimiento.',
    cambio_sede_ok:
      'Hemos aprobado y concretado tu cambio de sede vía online. Ya puedes entrenar normalmente en tu nueva sucursal FrameGym.',
  };

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  const cargarTodo = async () => {
    try {
      const [resSoporte, resMembresiaTickets, resMaquinas] = await Promise.all([
        apiFetch(`${API_URL}/soporte/admin/todos`).catch(() => null),
        apiFetch(`${API_URL}/membership/admin/tickets`).catch(() => null),
        apiFetch(`${API_URL}/soporte/admin/maquinas`).catch(() => null),
      ]);

      const baseTickets: TicketSoporte[] =
        resSoporte && resSoporte.ok ? await resSoporte.json() : [];
      const memTickets: TicketSoporte[] =
        resMembresiaTickets && resMembresiaTickets.ok
          ? await resMembresiaTickets.json()
          : [];

      // Unificar por ID para que todos los tickets de la colección "soporte" conserven sus metadatos médicos y de sede
      const mergedMap: { [id: string]: TicketSoporte } = {};
      if (Array.isArray(baseTickets)) {
        baseTickets.forEach((t) => {
          if (t && t.id) mergedMap[t.id] = { ...t };
        });
      }
      if (Array.isArray(memTickets)) {
        memTickets.forEach((mt) => {
          if (mt && mt.id) {
            mergedMap[mt.id] = {
              ...(mergedMap[mt.id] || {}),
              ...mt,
            };
          }
        });
      }

      const unifiedList = Object.values(mergedMap).sort((a, b) =>
        String(b.fechaCreacion || '').localeCompare(
          String(a.fechaCreacion || ''),
        ),
      );
      setTickets(unifiedList);

      if (resMaquinas && resMaquinas.ok) {
        const dataMaquinas = await resMaquinas.json();
        setMachineReports(Array.isArray(dataMaquinas) ? dataMaquinas : []);
      }
    } catch (error) {
      console.error('Error cargando bandejas de soporte:', error);
      showToast('Error al cargar los reportes del servidor', 'error');
    } finally {
      setTimeout(() => setLoading(false), 300);
    }
  };

  useEffect(() => {
    cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSeleccionarPlantilla = (key: string) => {
    setPlantillaKey(key);
    if (key !== 'custom') {
      setTextoRespuesta(PLANTILLAS[key] || '');
    } else {
      setTextoRespuesta('');
    }
  };

  const esTicketMembresia = (t: TicketSoporte | null): boolean => {
    if (!t) return false;
    const sub = String(t.subtipo || '').toUpperCase();
    const tipoLow = String(t.tipo || '').toLowerCase();
    return (
      t.categoriaModulo === 'MEMBRESIA' ||
      sub === 'CONGELAMIENTO_MEDICO' ||
      sub === 'CAMBIO_SEDE' ||
      sub === 'ARREGLO_MEMBRESIA' ||
      sub === 'BAJA_MEMBRESIA' ||
      tipoLow.includes('médic') ||
      tipoLow.includes('sede') ||
      tipoLow.includes('arreglo') ||
      tipoLow.includes('baja')
    );
  };

  const obtenerEstadoTicketSoporte = (
    t: TicketSoporte,
  ): 'PENDIENTE' | 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO_ONLINE' => {
    const raw = String(t.estadoTicket || '').toUpperCase();
    if (raw === 'EN_TRAMITE') return 'EN_TRAMITE';
    if (raw === 'CITADO_SEDE') return 'CITADO_SEDE';
    if (raw === 'RESUELTO_ONLINE' || raw === 'RESUELTO')
      return 'RESUELTO_ONLINE';
    if (t.respuesta && !raw) return 'RESUELTO_ONLINE';
    return 'PENDIENTE';
  };

  // Solicitudes que Atlas gestiona con el socio (congelamiento, sede, arreglos, bajas)
  const ATLAS_SUBTIPOS = ['CONGELAMIENTO_MEDICO', 'CAMBIO_SEDE', 'ARREGLO_MEMBRESIA', 'BAJA_MEMBRESIA'];
  const atlasTickets = tickets.filter((t) => ATLAS_SUBTIPOS.includes(String(t.subtipo || '')));
  const atlasFiltered =
    atlasFilter === 'ALL' ? atlasTickets : atlasTickets.filter((t) => t.subtipo === atlasFilter);
  const atlasPendientes = atlasTickets.filter((t) => {
    const st = obtenerEstadoTicketSoporte(t);
    return st === 'PENDIENTE' || st === 'EN_TRAMITE';
  }).length;

  const abrirDetalleSoporte = (ticket: TicketSoporte) => {
    setTicketSeleccionado(ticket);
    setPlantillaKey('custom');
    setTextoRespuesta(ticket.respuesta || '');
    setApplySystemChanges(true);
  };

  const abrirDetalleMaquina = (rep: ReporteMaquina) => {
    setReporteMaqSeleccionado(rep);
    setNuevoEstadoTicketMaq(rep.estadoTicket || 'PENDIENTE');
    setNuevoEstadoMaquinaFisica('no_cambiar');
    setRespuestaMaquinaTexto(rep.respuestaAdmin || '');
  };

  // Tramitar ticket de soporte o membresía (En Trámite, Citado a Sede o Concretado Online)
  const tramitarTicketSoporte = async (
    estadoDestino: 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO_ONLINE',
  ) => {
    if (!ticketSeleccionado) return;

    const cleanReply =
      textoRespuesta.trim() ||
      (estadoDestino === 'EN_TRAMITE'
        ? PLANTILLAS.en_tramite
        : estadoDestino === 'CITADO_SEDE'
        ? PLANTILLAS.asistencia_sede
        : 'Tu solicitud ha sido resuelta y concretada vía online por el equipo de FrameGym.');

    setSubmittingSoporte(true);
    try {
      // Usamos el endpoint de tramitación avanzada de soporte/membresía que actualiza la colección "soporte", envía correo y aplica cambios si corresponde
      const res = await apiFetch(
        `${API_URL}/membership/admin/tickets/${ticketSeleccionado.id}/respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            estadoTicket: estadoDestino,
            respuesta: cleanReply,
            applySystemChanges,
          }),
        },
      );

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(
          data.actionAppliedMessage
            ? `${data.message} (${data.actionAppliedMessage})`
            : estadoDestino === 'EN_TRAMITE'
            ? 'Ticket marcado En Trámite y notificado al usuario'
            : estadoDestino === 'CITADO_SEDE'
            ? 'Se solicitó asistencia presencial en sede al usuario'
            : 'Ticket concretado vía online correctamente',
          'success',
        );
        setTicketSeleccionado(null);
        setTextoRespuesta('');
        await cargarTodo();
        return;
      }

      // Fallback al endpoint clásico de soporte si es una consulta simple
      const fallbackRes = await apiFetch(
        `${API_URL}/soporte/${ticketSeleccionado.id}/responder`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ respuesta: cleanReply }),
        },
      );

      if (fallbackRes.ok) {
        showToast('Respuesta enviada correctamente al usuario', 'success');
        setTicketSeleccionado(null);
        setTextoRespuesta('');
        await cargarTodo();
      } else {
        throw new Error('Falló la petición');
      }
    } catch (error) {
      console.error(error);
      showToast('Error al procesar el ticket de soporte', 'error');
    } finally {
      setSubmittingSoporte(false);
    }
  };

  const actualizarReporteMaquina = async () => {
    if (!reporteMaqSeleccionado) return;

    setSubmittingMaquina(true);
    try {
      const targetDocId =
        reporteMaqSeleccionado.docId || reporteMaqSeleccionado.id;
      const res = await apiFetch(
        `${API_URL}/soporte/admin/maquinas/${targetDocId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            estadoTicket: nuevoEstadoTicketMaq,
            respuestaAdmin: respuestaMaquinaTexto.trim() || null,
            maquinaId: reporteMaqSeleccionado.maquinaId,
            nuevoEstadoMaquina:
              nuevoEstadoMaquinaFisica !== 'no_cambiar'
                ? nuevoEstadoMaquinaFisica
                : undefined,
          }),
        },
      );

      if (res.ok) {
        showToast(
          `Reporte de "${reporteMaqSeleccionado.maquina}" actualizado a ${nuevoEstadoTicketMaq}`,
          'success',
        );
        setReporteMaqSeleccionado(null);
        await cargarTodo();
      } else {
        throw new Error('No se pudo actualizar el reporte de máquina');
      }
    } catch (error) {
      console.error(error);
      showToast('Error al actualizar el reporte de máquina', 'error');
    } finally {
      setSubmittingMaquina(false);
    }
  };

  const formatearFecha = (fechaISO?: string) => {
    if (!fechaISO) return '-';
    const d = new Date(fechaISO);
    if (isNaN(d.getTime())) return fechaISO;
    return d.toLocaleDateString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Filtros por categoría y buscador
  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (soporteSubFilter === 'GENERAL' && esTicketMembresia(t)) return false;
      if (
        soporteSubFilter !== 'ALL' &&
        soporteSubFilter !== 'GENERAL' &&
        t.subtipo !== soporteSubFilter
      ) {
        return false;
      }

      if (!q) return true;
      return (
        (t.titulo || '').toLowerCase().includes(q) ||
        (t.tipo || '').toLowerCase().includes(q) ||
        (t.userEmail || '').toLowerCase().includes(q) ||
        (t.userName || '').toLowerCase().includes(q) ||
        (t.folioMedico || '').toLowerCase().includes(q) ||
        (t.sedeActual || '').toLowerCase().includes(q) ||
        (t.sedeDestino || '').toLowerCase().includes(q) ||
        (t.descripcion || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, soporteSubFilter]);

  const filteredMachineReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return machineReports;
    return machineReports.filter(
      (r) =>
        (r.maquina || '').toLowerCase().includes(q) ||
        (r.qrcode || '').toLowerCase().includes(q) ||
        (r.sede || '').toLowerCase().includes(q) ||
        (r.tipoProblema || '').toLowerCase().includes(q) ||
        (r.userName || '').toLowerCase().includes(q) ||
        (r.userEmail || '').toLowerCase().includes(q),
    );
  }, [machineReports, searchQuery]);

  // Contadores KPI
  const soportePendientes = tickets.filter(
    (t) => obtenerEstadoTicketSoporte(t) !== 'RESUELTO_ONLINE',
  ).length;
  const soporteResueltos = tickets.filter(
    (t) => obtenerEstadoTicketSoporte(t) === 'RESUELTO_ONLINE',
  ).length;
  const maquinasPendientes = machineReports.filter(
    (r) => String(r.estadoTicket || '').toUpperCase() !== 'RESUELTO',
  ).length;
  const maquinasResueltas = machineReports.filter(
    (r) => String(r.estadoTicket || '').toUpperCase() === 'RESUELTO',
  ).length;

  const countMedicos = tickets.filter(
    (t) => t.subtipo === 'CONGELAMIENTO_MEDICO',
  ).length;
  const countCambioSede = tickets.filter(
    (t) => t.subtipo === 'CAMBIO_SEDE',
  ).length;
  const countArreglos = tickets.filter(
    (t) => t.subtipo === 'ARREGLO_MEMBRESIA',
  ).length;
  const countBajas = tickets.filter(
    (t) => t.subtipo === 'BAJA_MEMBRESIA',
  ).length;

  if (loading) {
    return (
      <AdminSkeleton
        label="Cargando centro de soporte"
        sub="Módulo de Atención al Cliente, Membresías Atlas e Infraestructura"
        title="Centro de Soporte y Reportes de Máquinas"
        icon={AdmTitleIcon}
        kpis={4}
        layout="tickets"
      />
    );
  }

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={() => router.push('/login')} />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>
                Módulo de Atención al Cliente, Membresías Atlas e Infraestructura
              </span>
              <h1 className={styles.greetingTitle}>
                Centro de Soporte y Reportes de Máquinas
              </h1>
            </div>
          </div>

          <div className={styles.searchBar}>
            <FiSearch size={16} color="var(--fg-text-dim)" />
            <input
              type="text"
              placeholder={
                activeTab === 'soporte'
                  ? 'Buscar por título, folio médico, sede o correo...'
                  : 'Buscar por máquina, QR, sede o alumno...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* 4 TARJETAS KPI RESUMEN */}
          <section className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxAmber}>
                  <FiHelpCircle size={18} />
                </div>
                <span className={styles.kpiBadgeAmber}>Soporte</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>
                  Tickets Pendientes / En Trámite
                </div>
                <div className={styles.kpiValue}>{soportePendientes}</div>
                <div className={styles.kpiSubtext}>
                  Consultas, licencias médicas y cambios de sede
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxGreen}>
                  <FiCheckCircle size={18} />
                </div>
                <span className={styles.kpiBadgeGreen}>Respondidos</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>Tickets Resueltos</div>
                <div className={styles.kpiValue}>{soporteResueltos}</div>
                <div className={styles.kpiSubtext}>
                  Historial en colección soporte
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxRed}>
                  <FiCpu size={18} />
                </div>
                <span className={styles.kpiBadgeRed}>Máquinas</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>
                  Fallas de Máquinas Activas
                </div>
                <div className={styles.kpiValue}>{maquinasPendientes}</div>
                <div className={styles.kpiSubtext}>
                  Reportes pendientes en reportmachines
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBox}>
                  <FiTool size={18} />
                </div>
                <span className={styles.kpiBadgeGreen}>Mantenimiento</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>Máquinas Reparadas</div>
                <div className={styles.kpiValue}>{maquinasResueltas}</div>
                <div className={styles.kpiSubtext}>
                  Incidencias cerradas con éxito
                </div>
              </div>
            </div>
          </section>

          {/* BARRA DE PESTAÑAS PARA SEPARAR AMBAS SECCIONES */}
          <div className={styles.tabsHeaderBar}>
            <button
              type="button"
              className={`${styles.tabButton} ${
                activeTab === 'soporte' ? styles.tabButtonActive : ''
              }`}
              onClick={() => setActiveTab('soporte')}
            >
              <FiHelpCircle size={17} />
              <span>Reportes de Soporte ({tickets.length})</span>
              {soportePendientes > 0 && (
                <span className={styles.tabCounterBadge}>
                  {soportePendientes} pendientes
                </span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.tabButton} ${
                activeTab === 'atlas' ? styles.tabButtonActive : ''
              }`}
              onClick={() => setActiveTab('atlas')}
            >
              <FiMessageSquare size={17} />
              <span>Solicitudes Atlas ({atlasTickets.length})</span>
              {atlasPendientes > 0 && (
                <span className={styles.tabCounterBadge}>
                  {atlasPendientes} por atender
                </span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.tabButton} ${
                activeTab === 'maquinas' ? styles.tabButtonActive : ''
              }`}
              onClick={() => setActiveTab('maquinas')}
            >
              <FiCpu size={17} />
              <span>Reportes de Máquinas ({machineReports.length})</span>
              {maquinasPendientes > 0 && (
                <span className={styles.tabCounterBadgeDanger}>
                  {maquinasPendientes} pendientes
                </span>
              )}
            </button>
          </div>

          {/* =================================================================
              SECCIÓN 1: BANDEJA DE SOPORTE Y TRÁMITES DE MEMBRESÍA (`soporte`)
             ================================================================= */}
          {activeTab === 'soporte' && (
            <div className={styles.panelCard}>
              <div className={styles.panelHeaderRow}>
                <div>
                  <h2 className={styles.sectionTitle}>
                    Bandeja de Consultas, Trámites Atlas y Soporte al Usuario
                  </h2>
                  <p className={styles.sectionSubtitle}>
                    Gestiona apelaciones, reseñas, congelamientos por lesión
                    médica, cambios de sede y arreglos de membresía.
                  </p>
                </div>
                <span className={styles.collectionTag}>
                  Colección: soporte
                </span>
              </div>

              {/* SUB-FILTROS DE CATEGORÍA DE TICKETS EN SOPORTE */}
              <div className={styles.subFiltersRow}>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('ALL')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'ALL' ? styles.subFilterChipActive : ''
                  }`}
                >
                  Todos ({tickets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('GENERAL')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'GENERAL'
                      ? styles.subFilterChipActive
                      : ''
                  }`}
                >
                  Consultas / Apelaciones / Reseñas
                </button>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('CONGELAMIENTO_MEDICO')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'CONGELAMIENTO_MEDICO'
                      ? styles.subFilterChipActive
                      : ''
                  }`}
                >
                  🩺 Congelamiento Médico ({countMedicos})
                </button>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('CAMBIO_SEDE')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'CAMBIO_SEDE'
                      ? styles.subFilterChipActive
                      : ''
                  }`}
                >
                  📍 Cambio de Sede ({countCambioSede})
                </button>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('ARREGLO_MEMBRESIA')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'ARREGLO_MEMBRESIA'
                      ? styles.subFilterChipActive
                      : ''
                  }`}
                >
                  🤝 Arreglos en Sede ({countArreglos})
                </button>
                <button
                  type="button"
                  onClick={() => setSoporteSubFilter('BAJA_MEMBRESIA')}
                  className={`${styles.subFilterChip} ${
                    soporteSubFilter === 'BAJA_MEMBRESIA'
                      ? styles.subFilterChipActive
                      : ''
                  }`}
                >
                  🗑️ Feedback Bajas ({countBajas})
                </button>
              </div>

              <div className={styles.tableContainer}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th style={{ width: '145px' }}>Estado</th>
                      <th style={{ width: '145px' }}>Fecha</th>
                      <th style={{ width: '160px' }}>Tipo</th>
                      <th>Título del Ticket</th>
                      <th style={{ width: '220px' }}>Usuario</th>
                      <th style={{ width: '135px', textAlign: 'center' }}>
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.map((t) => {
                      const status = obtenerEstadoTicketSoporte(t);
                      const isResolved = status === 'RESUELTO_ONLINE';
                      const isInProcess = status === 'EN_TRAMITE';
                      const isCited = status === 'CITADO_SEDE';

                      return (
                        <tr
                          key={t.id}
                          className={isResolved ? styles.rowResolved : ''}
                        >
                          <td>
                            <span
                              className={
                                isResolved
                                  ? styles.statusGreen
                                  : isCited
                                  ? styles.statusBlue
                                  : isInProcess
                                  ? styles.statusAmber
                                  : styles.statusOrange
                              }
                            >
                              <span
                                className={
                                  isResolved
                                    ? styles.dotGreen
                                    : isCited
                                    ? styles.dotBlue
                                    : isInProcess
                                    ? styles.dotAmber
                                    : styles.dotOrange
                                }
                              />
                              {isResolved
                                ? 'Resuelto'
                                : isCited
                                ? 'Citado Sede'
                                : isInProcess
                                ? 'En Trámite'
                                : 'Pendiente'}
                            </span>
                          </td>
                          <td className={styles.dateCell}>
                            {formatearFecha(t.fechaCreacion)}
                          </td>
                          <td>
                            <span
                              className={
                                t.subtipo === 'CONGELAMIENTO_MEDICO'
                                  ? styles.typeBadgeMedical
                                  : t.subtipo === 'CAMBIO_SEDE'
                                  ? styles.typeBadgeBranch
                                  : t.subtipo === 'ARREGLO_MEMBRESIA'
                                  ? styles.typeBadgeArrangement
                                  : styles.typeBadge
                              }
                            >
                              {t.tipo}
                            </span>
                          </td>
                          <td className={styles.titleCell}>
                            <div>{t.titulo}</div>
                            {t.subtipo === 'CONGELAMIENTO_MEDICO' &&
                              t.folioMedico && (
                                <div className={styles.inlineTicketMeta}>
                                  <span>
                                    Folio Médico: #{t.folioMedico} •{' '}
                                    {t.diasReposo || 0} días de reposo
                                  </span>
                                  {t.archivoUrl && (
                                    <span className={styles.attachmentMiniTag}>
                                      <FiFileText size={11} /> Adjunto
                                    </span>
                                  )}
                                </div>
                              )}
                            {t.subtipo === 'CAMBIO_SEDE' && t.sedeDestino && (
                              <div className={styles.inlineTicketMeta}>
                                <FiMapPin size={11} /> {t.sedeActual || 'Sede'}{' '}
                                → <strong>{t.sedeDestino}</strong>
                              </div>
                            )}
                          </td>
                          <td className={styles.emailCell}>
                            {t.userName && (
                              <strong
                                style={{
                                  display: 'block',
                                  color: 'var(--fg-text-3)',
                                  fontSize: '0.82rem',
                                }}
                              >
                                {t.userName}
                              </strong>
                            )}
                            <span>{t.userEmail}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className={styles.viewBtn}
                              onClick={() => abrirDetalleSoporte(t)}
                            >
                              Ver Detalles
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredTickets.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          style={{
                            textAlign: 'center',
                            padding: '32px',
                            color: 'var(--fg-text-muted)',
                          }}
                        >
                          No hay tickets registrados con este filtro en la
                          colección soporte.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
              SECCIÓN 3: SOLICITUDES GESTIONADAS CON ATLAS (antes en Membresías)
             ================================================================= */}
          {activeTab === 'atlas' && (
            <section className={`${styles.ticketsSectionCard} ${styles.panelCard}`}>
              <div className={styles.ticketsHeaderRow}>
                <div>
                  <span className={styles.ticketsKicker}>
                    SOLICITUDES GESTIONADAS CON ATLAS (COLECCIÓN SOPORTE)
                  </span>
                  <h2 className={styles.ticketsSectionTitle}>
                    Tickets de Membresía: Congelamiento Médico, Cambio de Sede y
                    Arreglos
                    {atlasPendientes > 0 && (
                      <span className={styles.pendingTicketsBadge}>
                        {atlasPendientes} por atender
                      </span>
                    )}
                  </h2>
                </div>

                <div className={styles.ticketFilterPills}>
                  <button
                    type="button"
                    onClick={() => setAtlasFilter('ALL')}
                    className={`${styles.ticketFilterBtn} ${
                      atlasFilter === 'ALL' ? styles.ticketFilterBtnActive : ''
                    }`}
                  >
                    Todos ({atlasTickets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtlasFilter('CONGELAMIENTO_MEDICO')}
                    className={`${styles.ticketFilterBtn} ${
                      atlasFilter === 'CONGELAMIENTO_MEDICO'
                        ? styles.ticketFilterBtnActive
                        : ''
                    }`}
                  >
                    🩺 Lesión Médica (
                    {
                      atlasTickets.filter((t) => t.subtipo === 'CONGELAMIENTO_MEDICO')
                        .length
                    }
                    )
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtlasFilter('CAMBIO_SEDE')}
                    className={`${styles.ticketFilterBtn} ${
                      atlasFilter === 'CAMBIO_SEDE'
                        ? styles.ticketFilterBtnActive
                        : ''
                    }`}
                  >
                    📍 Cambio de Sede (
                    {atlasTickets.filter((t) => t.subtipo === 'CAMBIO_SEDE').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtlasFilter('ARREGLO_MEMBRESIA')}
                    className={`${styles.ticketFilterBtn} ${
                      atlasFilter === 'ARREGLO_MEMBRESIA'
                        ? styles.ticketFilterBtnActive
                        : ''
                    }`}
                  >
                    🤝 Arreglos en Sede (
                    {
                      atlasTickets.filter((t) => t.subtipo === 'ARREGLO_MEMBRESIA')
                        .length
                    }
                    )
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtlasFilter('BAJA_MEMBRESIA')}
                    className={`${styles.ticketFilterBtn} ${
                      atlasFilter === 'BAJA_MEMBRESIA'
                        ? styles.ticketFilterBtnActive
                        : ''
                    }`}
                  >
                    🗑️ Feedback Bajas (
                    {
                      atlasTickets.filter((t) => t.subtipo === 'BAJA_MEMBRESIA')
                        .length
                    }
                    )
                  </button>
                </div>
              </div>

              {atlasFiltered.length === 0 ? (
                <div className={styles.emptyTicketsBox}>
                  No hay atlasTickets registrados en esta categoría dentro de la
                  colección soporte.
                </div>
              ) : (
                <div className={`${styles.ticketsGrid} adm-stagger`}>
                  {atlasFiltered.map((tk) => {
                    const isMedical = tk.subtipo === 'CONGELAMIENTO_MEDICO';
                    const isBranch = tk.subtipo === 'CAMBIO_SEDE';

                    return (
                      <div key={tk.id} className={styles.ticketItemCard}>
                        <div className={styles.ticketItemTop}>
                          <span
                            className={
                              obtenerEstadoTicketSoporte(tk) === 'RESUELTO_ONLINE'
                                ? styles.statusResolvedBadge
                                : obtenerEstadoTicketSoporte(tk) === 'CITADO_SEDE'
                                ? styles.statusCitedBadge
                                : obtenerEstadoTicketSoporte(tk) === 'EN_TRAMITE'
                                ? styles.statusInProgressBadge
                                : styles.statusPendingBadge
                            }
                          >
                            {obtenerEstadoTicketSoporte(tk) === 'RESUELTO_ONLINE'
                              ? '✓ CONCRETADO ONLINE'
                              : obtenerEstadoTicketSoporte(tk) === 'CITADO_SEDE'
                              ? '📍 CITADO A SEDE'
                              : obtenerEstadoTicketSoporte(tk) === 'EN_TRAMITE'
                              ? '⏳ EN TRÁMITE'
                              : '● PENDIENTE'}
                          </span>
                          <span className={styles.ticketTypeTag}>{tk.tipo}</span>
                        </div>

                        <h4 className={styles.ticketTitleText}>{tk.titulo}</h4>

                        <div className={styles.ticketUserMeta}>
                          <strong>{tk.userName}</strong> ({tk.userEmail})
                          {tk.sedeActual && (
                            <span> • Sede actual: {tk.sedeActual}</span>
                          )}
                        </div>

                        <p className={styles.ticketDescText}>{tk.descripcion}</p>

                        {isMedical && (
                          <div className={styles.medicalHighlightBox}>
                            <div>
                              <span>Folio Médico:</span>{' '}
                              <strong>#{tk.folioMedico || '---'}</strong>
                            </div>
                            <div>
                              <span>Reposo Solicitado:</span>{' '}
                              <strong>{tk.diasReposo || 0} días</strong>
                            </div>
                            {tk.archivoUrl && (
                              <a
                                href={tk.archivoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className={styles.viewMedicalDocLink}
                              >
                                <FiFileText size={13} /> Ver Examen / Certificado
                                Adjunto ({tk.archivoNombre || 'Documento'})
                                <FiExternalLink size={12} />
                              </a>
                            )}
                          </div>
                        )}

                        {isBranch && tk.sedeDestino && (
                          <div className={styles.branchHighlightBox}>
                            <FiMapPin size={14} color="var(--fg-gold-text)" />
                            <span>
                              Traslado solicitado hacia:{' '}
                              <strong>{tk.sedeDestino}</strong>
                            </span>
                          </div>
                        )}

                        {tk.respuesta && (
                          <div className={styles.adminReplyPreview}>
                            <strong>Respuesta enviada:</strong> {tk.respuesta}
                          </div>
                        )}

                        <button
                          type="button"
                          className={styles.manageTicketBtn}
                          onClick={() => abrirDetalleSoporte(tk)}
                        >
                          <FiMessageSquare size={14} /> Gestionar / Responder
                          Ticket
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* =================================================================
              SECCIÓN 2: REPORTES DE MÁQUINAS (COLECCIÓN `reportmachines`)
             ================================================================= */}
          {activeTab === 'maquinas' && (
            <div className={styles.panelCard}>
              <div className={styles.panelHeaderRow}>
                <div>
                  <h2 className={styles.sectionTitle}>
                    Bandeja de Reportes de Máquinas e Infraestructura
                  </h2>
                  <p className={styles.sectionSubtitle}>
                    Incidencias reportadas mediante código QR en las máquinas de
                    cada sucursal FrameGym.
                  </p>
                </div>
                <span className={styles.collectionTag}>
                  Colección: reportmachines
                </span>
              </div>

              <div className={styles.tableContainer}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th style={{ width: '135px' }}>Estado</th>
                      <th style={{ width: '135px' }}>Fecha</th>
                      <th>Máquina / QR Code</th>
                      <th>Sede / Sucursal</th>
                      <th>Tipo de Problema</th>
                      <th>Reportado por</th>
                      <th style={{ width: '135px', textAlign: 'center' }}>
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMachineReports.map((rep) => {
                      const upperStatus = String(
                        rep.estadoTicket || 'PENDIENTE',
                      ).toUpperCase();
                      const isResolved = upperStatus === 'RESUELTO';
                      const isInReview = upperStatus === 'EN_REVISION';

                      return (
                        <tr
                          key={rep.docId || rep.id}
                          className={isResolved ? styles.rowResolved : ''}
                        >
                          <td>
                            <span
                              className={
                                isResolved
                                  ? styles.statusGreen
                                  : isInReview
                                  ? styles.statusBlue
                                  : styles.statusOrange
                              }
                            >
                              <span
                                className={
                                  isResolved
                                    ? styles.dotGreen
                                    : isInReview
                                    ? styles.dotBlue
                                    : styles.dotOrange
                                }
                              />
                              {upperStatus === 'EN_REVISION'
                                ? 'En Revisión'
                                : upperStatus}
                            </span>
                          </td>
                          <td className={styles.dateCell}>
                            {rep.fecha || formatearFecha(rep.createdAt)}
                          </td>
                          <td>
                            <div className={styles.machineCellGroup}>
                              <strong>{rep.maquina}</strong>
                              <span className={styles.qrMiniPill}>
                                <FiHash size={11} /> {rep.qrcode || 'SIN-QR'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={styles.branchBadge}>
                              <FiMapPin size={12} />{' '}
                              {rep.sede || `Sede #${rep.sucursalId}`}
                            </span>
                          </td>
                          <td>
                            <span className={styles.problemBadge}>
                              <FiAlertTriangle size={12} /> {rep.tipoProblema}
                            </span>
                          </td>
                          <td>
                            <div className={styles.reporterCell}>
                              <strong>{rep.userName || 'Atleta'}</strong>
                              <span>{rep.userEmail}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className={styles.viewBtn}
                              onClick={() => abrirDetalleMaquina(rep)}
                            >
                              Gestionar
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredMachineReports.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            textAlign: 'center',
                            padding: '32px',
                            color: 'var(--fg-text-muted)',
                          }}
                        >
                          No hay reportes de máquinas en la colección
                          reportmachines.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
              MODAL 1: DETALLE Y TRAMITACIÓN DE TICKET DE SOPORTE / MEMBRESÍA
             ================================================================= */}
          {ticketSeleccionado && (
            <div
              className={styles.modalOverlay}
              onClick={() =>
                !submittingSoporte && setTicketSeleccionado(null)
              }
            >
              <div
                className={styles.responseCardLarge}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={styles.cardHeader}>
                  <div className={styles.headerTop}>
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className={styles.typeBadgeLarge}>
                        {ticketSeleccionado.tipo}
                      </span>
                      <span
                        className={
                          obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                          'RESUELTO_ONLINE'
                            ? styles.statusGreen
                            : obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                              'CITADO_SEDE'
                            ? styles.statusBlue
                            : obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                              'EN_TRAMITE'
                            ? styles.statusAmber
                            : styles.statusOrange
                        }
                      >
                        <span
                          className={
                            obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                            'RESUELTO_ONLINE'
                              ? styles.dotGreen
                              : obtenerEstadoTicketSoporte(
                                  ticketSeleccionado,
                                ) === 'CITADO_SEDE'
                              ? styles.dotBlue
                              : obtenerEstadoTicketSoporte(
                                  ticketSeleccionado,
                                ) === 'EN_TRAMITE'
                              ? styles.dotAmber
                              : styles.dotOrange
                          }
                        />
                        {obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                        'RESUELTO_ONLINE'
                          ? 'RESUELTO / CONCRETADO'
                          : obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                            'CITADO_SEDE'
                          ? 'ASISTENCIA EN SEDE SOLICITADA'
                          : obtenerEstadoTicketSoporte(ticketSeleccionado) ===
                            'EN_TRAMITE'
                          ? 'EN TRÁMITE'
                          : 'PENDIENTE'}
                      </span>
                    </div>
                    <span className={styles.dateLabel}>
                      {formatearFecha(ticketSeleccionado.fechaCreacion)}
                    </span>
                  </div>
                  <h3>{ticketSeleccionado.titulo}</h3>
                  <p className={styles.userLabel}>
                    Usuario:{' '}
                    <strong>
                      {ticketSeleccionado.userName
                        ? `${ticketSeleccionado.userName} (${ticketSeleccionado.userEmail})`
                        : ticketSeleccionado.userEmail}
                    </strong>
                    {ticketSeleccionado.sedeActual && (
                      <span>
                        {' '}
                        · Sede: <strong>{ticketSeleccionado.sedeActual}</strong>
                      </span>
                    )}
                    {ticketSeleccionado.planActual && (
                      <span>
                        {' '}
                        · Plan: <strong>{ticketSeleccionado.planActual}</strong>
                      </span>
                    )}
                  </p>
                </div>

                <div className={styles.scrollableContent}>
                  {/* BLOQUE ESPECIAL SI ES CONGELAMIENTO MÉDICO (FOLIO + DÍAS + FOTO/PDF) */}
                  {(ticketSeleccionado.subtipo === 'CONGELAMIENTO_MEDICO' ||
                    ticketSeleccionado.folioMedico) && (
                    <div className={styles.medicalDetailsBox}>
                      <div className={styles.medicalDetailsHeader}>
                        <FiFileText size={16} color="#8b9da5" />
                        <strong>
                          Antecedentes de Licencia / Examen Médico (Atlas)
                        </strong>
                      </div>
                      <div className={styles.medicalMetaGrid}>
                        <div>
                          <span>Folio del Papel Médico:</span>
                          <strong>#{ticketSeleccionado.folioMedico}</strong>
                        </div>
                        <div>
                          <span>Días de Reposo Solicitados:</span>
                          <strong>
                            {ticketSeleccionado.diasReposo || 0} días
                          </strong>
                        </div>
                        <div>
                          <span>Sede / Plan del Socio:</span>
                          <strong>
                            {ticketSeleccionado.sedeActual || 'FrameGym'} ·{' '}
                            {ticketSeleccionado.planActual || 'Membresía'}
                          </strong>
                        </div>
                      </div>

                      {ticketSeleccionado.archivoUrl && (
                        <div style={{ marginTop: '12px' }}>
                          <a
                            href={ticketSeleccionado.archivoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.medicalAttachmentBtn}
                          >
                            <FiFileText size={14} />
                            <span>
                              Ver / Descargar Certificado o Examen Médico (
                              {ticketSeleccionado.archivoNombre || 'Adjunto'})
                            </span>
                            <FiExternalLink size={13} />
                          </a>

                          {!String(ticketSeleccionado.archivoNombre || '')
                            .toLowerCase()
                            .endsWith('.pdf') &&
                            !String(ticketSeleccionado.archivoUrl || '')
                              .toLowerCase()
                              .includes('application/pdf') && (
                              <div
                                className={styles.evidencePhotoBox}
                                style={{ marginTop: '10px' }}
                              >
                                <img
                                  src={ticketSeleccionado.archivoUrl}
                                  alt="Certificado Médico Adjunto"
                                  className={styles.evidencePhotoImg}
                                />
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* BLOQUE ESPECIAL SI ES CAMBIO DE SEDE */}
                  {(ticketSeleccionado.subtipo === 'CAMBIO_SEDE' ||
                    ticketSeleccionado.sedeDestino) && (
                    <div className={styles.branchChangeDetailsBox}>
                      <FiMapPin size={17} color="var(--fg-gold-text)" />
                      <div>
                        <strong>Solicitud de Transición de Sede:</strong>
                        <span>
                          Sede de origen:{' '}
                          <strong>
                            {ticketSeleccionado.sedeActual || 'Actual'}
                          </strong>{' '}
                          → Nueva sede solicitada:{' '}
                          <strong style={{ color: 'var(--fg-gold-text)' }}>
                            {ticketSeleccionado.sedeDestino}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}

                  <div className={styles.section}>
                    <label>Descripción / Justificativo del Socio:</label>
                    <p className={styles.fullDescription}>
                      {ticketSeleccionado.descripcion}
                    </p>
                  </div>

                  {ticketSeleccionado.respuesta && (
                    <div
                      className={`${styles.section} ${styles.resolvedSection}`}
                    >
                      <label>Última Respuesta Enviada al Socio:</label>
                      <p className={styles.responseText}>
                        {ticketSeleccionado.respuesta}
                      </p>
                    </div>
                  )}

                  <div className={styles.responseForm}>
                    <div className={styles.divider} />
                    <label className={styles.responseLabel}>
                      Tramitar y Redactar Respuesta Oficial:
                    </label>

                    {(ticketSeleccionado.subtipo === 'CONGELAMIENTO_MEDICO' ||
                      ticketSeleccionado.subtipo === 'CAMBIO_SEDE') && (
                      <label className={styles.autoApplySystemRow}>
                        <input
                          type="checkbox"
                          checked={applySystemChanges}
                          onChange={(e) =>
                            setApplySystemChanges(e.target.checked)
                          }
                        />
                        <span>
                          {ticketSeleccionado.subtipo === 'CONGELAMIENTO_MEDICO'
                            ? `Al concretar el ticket vía online, sumar automáticamente los ${
                                ticketSeleccionado.diasReposo || 0
                              } días de reposo a la fecha de vencimiento del socio.`
                            : `Al concretar el ticket vía online, cambiar automáticamente la sede del socio a ${ticketSeleccionado.sedeDestino}.`}
                        </span>
                      </label>
                    )}

                    <div className={styles.formGroup}>
                      <FancySelect
                        size="md"
                        value={plantillaKey}
                        onChange={handleSeleccionarPlantilla}
                        options={[
                          { value: 'custom', label: '-- Usar Plantilla Rápida de Respuesta --', text: '-- Usar Plantilla Rápida de Respuesta --' },
                          { value: 'en_tramite', label: 'Plantilla: Marcar Ticket En Trámite', text: 'Plantilla: Marcar Ticket En Trámite' },
                          { value: 'asistencia_sede', label: 'Plantilla: Solicitar Asistencia Presencial en Sede', text: 'Plantilla: Solicitar Asistencia Presencial en Sede' },
                          { value: 'congelamiento_ok', label: 'Plantilla: Aprobar Congelamiento Médico Online', text: 'Plantilla: Aprobar Congelamiento Médico Online' },
                          { value: 'cambio_sede_ok', label: 'Plantilla: Aprobar Cambio de Sede Online', text: 'Plantilla: Aprobar Cambio de Sede Online' },
                          { value: 'apelacion', label: 'Plantilla: Apelación', text: 'Plantilla: Apelación' },
                          { value: 'consulta', label: 'Plantilla: Consulta General', text: 'Plantilla: Consulta General' },
                          { value: 'reseña', label: 'Plantilla: Reseña', text: 'Plantilla: Reseña' },
                        ]}
                      />
                    </div>

                    <textarea
                      rows={4}
                      className={styles.textarea}
                      placeholder="Escribe la respuesta oficial para el socio o las instrucciones para cuando asista a su sede..."
                      value={textoRespuesta}
                      onChange={(e) => setTextoRespuesta(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.modalFooterActions}>
                  <button
                    type="button"
                    onClick={() => setTicketSeleccionado(null)}
                    className={styles.closeBtn}
                    disabled={submittingSoporte}
                  >
                    Cerrar
                  </button>

                  <div className={styles.tramiteButtonsGroup}>
                    <button
                      type="button"
                      disabled={submittingSoporte}
                      onClick={() => tramitarTicketSoporte('EN_TRAMITE')}
                      className={styles.btnTramiteAmber}
                    >
                      <FiClock size={14} /> Marcar En Trámite
                    </button>

                    <button
                      type="button"
                      disabled={submittingSoporte}
                      onClick={() => tramitarTicketSoporte('CITADO_SEDE')}
                      className={styles.btnTramiteBlue}
                    >
                      <FiMapPin size={14} /> Solicitar Asistencia en Sede
                    </button>

                    <button
                      type="button"
                      disabled={submittingSoporte}
                      onClick={() => tramitarTicketSoporte('RESUELTO_ONLINE')}
                      className={styles.submitBtn}
                    >
                      <FiSend size={14} />{' '}
                      {submittingSoporte
                        ? 'Procesando...'
                        : 'Concretar Ticket Vía Online'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              MODAL 2: DETALLE Y GESTIÓN DE REPORTE DE MÁQUINA (`reportmachines`)
             ================================================================= */}
          {reporteMaqSeleccionado && (
            <div
              className={styles.modalOverlay}
              onClick={() => setReporteMaqSeleccionado(null)}
            >
              <div
                className={styles.responseCardLarge}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={styles.cardHeader}>
                  <div className={styles.headerTop}>
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center',
                      }}
                    >
                      <span className={styles.problemBadgeLarge}>
                        <FiAlertTriangle size={13} />{' '}
                        {reporteMaqSeleccionado.tipoProblema}
                      </span>
                      <span className={styles.qrMiniPill}>
                        <FiHash size={12} /> {reporteMaqSeleccionado.qrcode}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.iconCloseBtn}
                      onClick={() => setReporteMaqSeleccionado(null)}
                    >
                      <FiX size={18} />
                    </button>
                  </div>

                  <h3>{reporteMaqSeleccionado.maquina}</h3>
                  <p className={styles.userLabel}>
                    <FiMapPin size={13} />{' '}
                    <strong>{reporteMaqSeleccionado.sede}</strong> (Sucursal ID:{' '}
                    {reporteMaqSeleccionado.sucursalId}) · Fecha:{' '}
                    {reporteMaqSeleccionado.fecha ||
                      formatearFecha(reporteMaqSeleccionado.createdAt)}
                  </p>
                </div>

                <div className={styles.scrollableContent}>
                  <div className={styles.reporterInfoBanner}>
                    <FiUser size={16} color="var(--fg-gold-text)" />
                    <div>
                      <strong>
                        Reportado por: {reporteMaqSeleccionado.userName}
                      </strong>
                      <span>
                        Correo: {reporteMaqSeleccionado.userEmail} · UID:{' '}
                        {reporteMaqSeleccionado.userId}
                      </span>
                    </div>
                  </div>

                  <div className={styles.section}>
                    <label>Descripción de la Falla Reportada:</label>
                    <p className={styles.fullDescription}>
                      {reporteMaqSeleccionado.descripcion ||
                        'Sin descripción adicional.'}
                    </p>
                  </div>

                  {reporteMaqSeleccionado.fotoUrl && (
                    <div className={styles.section}>
                      <label>
                        <FiImage size={13} style={{ marginRight: 5 }} />
                        Fotografía de Evidencia Adjunta:
                      </label>
                      <div className={styles.evidencePhotoBox}>
                        <img
                          src={reporteMaqSeleccionado.fotoUrl}
                          alt={`Evidencia ${reporteMaqSeleccionado.maquina}`}
                          className={styles.evidencePhotoImg}
                        />
                      </div>
                    </div>
                  )}

                  <div className={styles.divider} />

                  <div className={styles.formGrid2}>
                    <div className={styles.formGroup}>
                      <label className={styles.fieldLabel}>
                        Estado del Ticket (estadoTicket)
                      </label>
                      <FancySelect
                        size="md"
                        value={nuevoEstadoTicketMaq}
                        onChange={(v) => setNuevoEstadoTicketMaq(v)}
                        options={[
                          { value: 'PENDIENTE', label: 'PENDIENTE', text: 'PENDIENTE' },
                          { value: 'EN_REVISION', label: 'EN REVISIÓN TÉCNICA', text: 'EN REVISIÓN TÉCNICA' },
                          { value: 'RESUELTO', label: 'RESUELTO / CERRADO', text: 'RESUELTO / CERRADO' },
                        ]}
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.fieldLabel}>
                        Cambiar Estado de la Máquina en Sede
                      </label>
                      <FancySelect
                        size="md"
                        value={nuevoEstadoMaquinaFisica}
                        onChange={(v) => setNuevoEstadoMaquinaFisica(v)}
                        options={[
                          { value: 'no_cambiar', label: '-- Mantener estado actual --', text: '-- Mantener estado actual --' },
                          { value: 'habilitada', label: 'Pasar máquina a: Habilitada', text: 'Pasar máquina a: Habilitada' },
                          { value: 'en_mantenimiento', label: 'Pasar máquina a: En Mantenimiento', text: 'Pasar máquina a: En Mantenimiento' },
                          { value: 'deshabilitada', label: 'Pasar máquina a: Deshabilitada', text: 'Pasar máquina a: Deshabilitada' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.fieldLabel}>
                      Nota de Resolución / Comentario Técnico (Opcional):
                    </label>
                    <textarea
                      rows={3}
                      className={styles.textarea}
                      placeholder="Ej: Se lubricaron los rieles y se ajustó el cableado de la polea en Frame Gym Renca..."
                      value={respuestaMaquinaTexto}
                      onChange={(e) => setRespuestaMaquinaTexto(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type="button"
                    onClick={() => setReporteMaqSeleccionado(null)}
                    className={styles.closeBtn}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={submittingMaquina}
                    onClick={actualizarReporteMaquina}
                    className={styles.submitBtn}
                  >
                    {submittingMaquina
                      ? 'Guardando cambios...'
                      : 'Guardar Estado y Actualizar'}
                  </button>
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
        </main>
      </div>
    </div>
  );
}