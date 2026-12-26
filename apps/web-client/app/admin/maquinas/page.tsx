'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '../../../lib/firebase';
import { signOut } from 'firebase/auth';
import NavbarAdmin from '../../components/NavbarAdmin';
import { FiCpu as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '@/app/components/toast/Toast';
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './AdminMaquinas.module.css';
import {
  FiPlus,
  FiCpu,
  FiCheckCircle,
  FiTool,
  FiSlash,
  FiEdit2,
  FiTrash2,
  FiX,
  FiMapPin,
  FiImage,
  FiAlertCircle,
  FiLayers,
  FiSearch,
  FiChevronDown,
  FiHash,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

export type MachineStatus = 'habilitada' | 'en_mantenimiento' | 'deshabilitada';

export type MachineSection =
  | 'Pecho'
  | 'Espalda'
  | 'Piernas'
  | 'Brazos'
  | 'Core'
  | 'Polea';

interface MachineItem {
  id: string;
  nombre: string;
  descripcion: string;
  estado: MachineStatus;
  seccion: MachineSection;
  sucursalId: string;
  imagenUrl: string;
  qrcode: string;
  reportesCount: number;
  createdAt: string;
}

interface SucursalOption {
  id: string;
  nombre: string;
  comuna: string;
  direccion: string;
}

const FALLBACK_SUCURSALES: SucursalOption[] = [
  {
    id: '1',
    nombre: 'Frame Gym Independencia',
    comuna: 'Independencia',
    direccion: 'Av. Independencia 808',
  },
  {
    id: '2',
    nombre: 'Frame Gym Renca',
    comuna: 'Renca',
    direccion: 'Av. José Manuel Balmaceda 4168',
  },
  {
    id: '3',
    nombre: 'Frame Gym Batuco',
    comuna: 'Lampa',
    direccion: 'Garibaldi 474',
  },
];

const SECCIONES_MAQUINAS: { id: MachineSection; label: string }[] = [
  { id: 'Pecho', label: 'Sección de Pecho' },
  { id: 'Espalda', label: 'Sección de Espalda' },
  { id: 'Piernas', label: 'Sección de Piernas' },
  { id: 'Brazos', label: 'Sección de Brazos' },
  { id: 'Core', label: 'Sección de Core' },
  { id: 'Polea', label: 'Sección de Polea' },
];

const BASE_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const API_MAQUINES = `${BASE_API}/maquines`;
const API_SUCURSALES_LEGACY = `${BASE_API}/sucursales`;

// Convierte cualquier archivo local subido por el admin a DataURL optimizado
async function convertFileToWebpDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No se pudo procesar la imagen'));
        ctx.drawImage(img, 0, 0, width, height);
        const webpDataUrl = canvas.toDataURL('image/webp', 0.86);
        resolve(webpDataUrl);
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function AdminMaquinasPage() {
  const router = useRouter();

  const [sucursales, setSucursales] =
    useState<SucursalOption[]>(FALLBACK_SUCURSALES);
  const [selectedSucursalId, setSelectedSucursalId] = useState<string>('1');
  const [machines, setMachines] = useState<MachineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('ALL');

  // Estado del Formulario Robusto (Modal)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachineItem | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const [formState, setFormState] = useState<{
    nombre: string;
    descripcion: string;
    estado: MachineStatus;
    seccion: MachineSection;
    sucursalId: string;
    imagenUrl: string;
    qrcode: string;
    reportesCount: number;
  }>({
    nombre: '',
    descripcion: '',
    estado: 'habilitada',
    seccion: 'Pecho',
    sucursalId: '1',
    imagenUrl: '',
    qrcode: '',
    reportesCount: 0,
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
    setToast({ show: true, message, type });
  };

  const loadBranchesList = async (): Promise<SucursalOption[]> => {
    try {
      const res = await apiFetch(`${API_MAQUINES}/sucursales`);
      if (res.ok) {
        const raw = await res.json();
        if (Array.isArray(raw) && raw.length > 0) {
          return raw.map((b: any) => ({
            id: String(b.id),
            nombre: b.nombre || b.Nombre || `Sucursal ${b.id}`,
            comuna: b.comuna || b.Comuna || '',
            direccion: b.direccion || b.Dirección || b.Direccion || '',
          }));
        }
      }
    } catch {
      // Fallback a endpoint legado
    }

    try {
      const legacyRes = await apiFetch(API_SUCURSALES_LEGACY);
      if (legacyRes.ok) {
        const legacyData = await legacyRes.json();
        if (Array.isArray(legacyData) && legacyData.length > 0) {
          return legacyData.map((b: any) => ({
            id: String(b.id),
            nombre: b.Nombre || b.nombre || `Sucursal ${b.id}`,
            comuna: b.Comuna || b.comuna || '',
            direccion: b.Dirección || b.Direccion || b.direccion || '',
          }));
        }
      }
    } catch {
      // Fallback a las 3 sucursales oficiales
    }

    return FALLBACK_SUCURSALES;
  };

  const fetchSucursalesAndMachines = async (branchId?: string) => {
    try {
      const branches = await loadBranchesList();
      setSucursales(branches);

      const targetBranch =
        branchId || selectedSucursalId || branches[0]?.id || '1';
      setSelectedSucursalId(targetBranch);

      const maqRes = await apiFetch(
        `${API_MAQUINES}?sucursalId=${encodeURIComponent(targetBranch)}`,
      );
      if (maqRes.ok) {
        const maqData = await maqRes.json();
        setMachines(Array.isArray(maqData) ? maqData : []);
      }
    } catch (error) {
      console.error('Error cargando máquinas:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const checkAuthAndLoad = async () => {
      if (
        auth.currentUser &&
        auth.currentUser.email !== 'framegymcorp@gmail.com'
      ) {
        router.push('/login');
        return;
      }
      await fetchSucursalesAndMachines();
    };
    const timer = setTimeout(checkAuthAndLoad, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const handleBranchChange = async (newBranchId: string) => {
    setSelectedSucursalId(newBranchId);
    setLoading(true);
    await fetchSucursalesAndMachines(newBranchId);
  };

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/login');
  };

  const generateRandomQrCode = (sectionName: string, branchId: string) => {
    const prefix = sectionName.slice(0, 3).toUpperCase();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `FG-S${branchId}-${prefix}-${randomNum}`;
  };

  const openCreateForm = (presetSection: MachineSection = 'Pecho') => {
    const activeBranch = selectedSucursalId || sucursales[0]?.id || '1';
    setEditingMachine(null);
    setFormState({
      nombre: '',
      descripcion: '',
      estado: 'habilitada',
      seccion: presetSection,
      sucursalId: activeBranch,
      imagenUrl: '',
      qrcode: generateRandomQrCode(presetSection, activeBranch),
      reportesCount: 0,
    });
    setIsFormOpen(true);
  };

  const openEditForm = (maq: MachineItem) => {
    setEditingMachine(maq);
    setFormState({
      nombre: maq.nombre,
      descripcion: maq.descripcion || '',
      estado: maq.estado,
      seccion: maq.seccion,
      sucursalId: maq.sucursalId || selectedSucursalId,
      imagenUrl: maq.imagenUrl || '',
      qrcode:
        maq.qrcode ||
        generateRandomQrCode(
          maq.seccion,
          maq.sucursalId || selectedSucursalId,
        ),
      reportesCount: Number(maq.reportesCount ?? 0),
    });
    setIsFormOpen(true);
  };

  const handleWebpFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const webpDataUrl = await convertFileToWebpDataUrl(file);
      setFormState((prev) => ({ ...prev, imagenUrl: webpDataUrl }));
      showToast('Imagen procesada y cargada correctamente.', 'success');
    } catch {
      showToast('No se pudo procesar el archivo de imagen.', 'error');
    }
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formState.nombre.trim()) {
      showToast('Ingresa el nombre de la máquina.', 'error');
      return;
    }

    if (!formState.qrcode.trim()) {
      showToast(
        'Ingresa o genera un código QR (qrcode) para la máquina.',
        'error',
      );
      return;
    }

    setSubmitting(true);
    try {
      const url = editingMachine
        ? `${API_MAQUINES}/${editingMachine.id}`
        : API_MAQUINES;
      const method = editingMachine ? 'PATCH' : 'POST';

      const payload = {
        ...formState,
        imagenUrl: formState.imagenUrl.trim(),
      };

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo guardar la máquina.');
      }

      showToast(
        editingMachine
          ? `Máquina "${formState.nombre}" actualizada con éxito.`
          : `Máquina "${formState.nombre}" registrada en ${formState.seccion}.`,
        'success',
      );
      setIsFormOpen(false);
      await fetchSucursalesAndMachines(selectedSucursalId);
    } catch (err: any) {
      showToast(err.message || 'Error al guardar la máquina.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (
    maq: MachineItem,
    nuevoEstado: MachineStatus,
  ) => {
    try {
      const res = await apiFetch(`${API_MAQUINES}/${maq.id}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado }),
      });

      if (res.ok) {
        setMachines((prev) =>
          prev.map((m) =>
            m.id === maq.id ? { ...m, estado: nuevoEstado } : m,
          ),
        );
        showToast(
          `Estado de "${maq.nombre}" actualizado a ${nuevoEstado.replace('_', ' ')}.`,
          'success',
        );
      }
    } catch {
      showToast('No se pudo actualizar el estado de la máquina.', 'error');
    }
  };

  const handleDeleteMachine = async (maq: MachineItem) => {
    if (!confirm(`¿Estás seguro de eliminar la máquina "${maq.nombre}"?`)) {
      return;
    }
    try {
      const res = await apiFetch(`${API_MAQUINES}/${maq.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setMachines((prev) => prev.filter((m) => m.id !== maq.id));
        showToast(`Máquina "${maq.nombre}" eliminada.`, 'success');
      }
    } catch {
      showToast('Error al eliminar la máquina.', 'error');
    }
  };

  const currentBranch =
    sucursales.find((s) => String(s.id) === String(selectedSucursalId)) ||
    sucursales[0];

  const filteredMachines = useMemo(() => {
    return machines.filter((m) => {
      const matchesSection =
        activeSectionFilter === 'ALL' || m.seccion === activeSectionFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        m.nombre.toLowerCase().includes(q) ||
        m.descripcion.toLowerCase().includes(q) ||
        m.seccion.toLowerCase().includes(q) ||
        (m.qrcode || '').toLowerCase().includes(q);
      return matchesSection && matchesQuery;
    });
  }, [machines, activeSectionFilter, searchQuery]);

  const kpiCounts = useMemo(() => {
    const total = machines.length;
    const habilitadas = machines.filter((m) => m.estado === 'habilitada').length;
    const mantenimiento = machines.filter(
      (m) => m.estado === 'en_mantenimiento',
    ).length;
    const deshabilitadas = machines.filter(
      (m) => m.estado === 'deshabilitada',
    ).length;
    return { total, habilitadas, mantenimiento, deshabilitadas };
  }, [machines]);

  if (loading) {
    return (
      <AdminSkeleton
        label="Cargando máquinas"
        sub="Equipamiento e Infraestructura"
        title="Gestión de Máquinas por Secciones"
        icon={AdmTitleIcon}
        kpis={4}
        layout="cards"
      />
    );
  }

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={handleLogout} />

      <div className={styles.mainViewport}>
        {/* TOPBAR ESTILO DASHBOARD ADMIN */}
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>
                Equipamiento e Infraestructura › {currentBranch?.nombre || 'Sede'}
              </span>
              <h1 className={styles.greetingTitle}>
                Gestión de Máquinas por Secciones
              </h1>
            </div>
          </div>

          <div className={styles.topActions}>
            <div className={styles.searchBar}>
              <FiSearch size={16} color="var(--fg-text-dim)" />
              <input
                type="text"
                placeholder="Buscar máquina, QR o sección..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={styles.primaryGoldBtn}
              onClick={() => openCreateForm('Pecho')}
            >
              <FiPlus size={17} />
              <span>Ingresar Nueva Máquina</span>
            </button>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* BARRA DE CONTROL SUPERIOR: SPINNER DE SUCURSALES ESTILIZADO Y FILTRO DE SECCIONES */}
          <section className={styles.controlsBar}>
            <div className={styles.branchSelectorGroup}>
              <div className={styles.branchIconBox}>
                <FiMapPin size={18} />
              </div>
              <div className={styles.branchSelectField}>
                <label className={styles.controlLabel}>
                  SEDE / SUCURSAL ACTIVA
                </label>
                <div className={styles.customSelectBox}>
                  <FancySelect
                    size="sm"
                    value={selectedSucursalId}
                    onChange={(v) => handleBranchChange(v)}
                    options={[
                      ...sucursales.map((suc) => ({ value: String(suc.id), label: <>{suc.nombre} {suc.comuna ? `— ${suc.comuna}` : ''}</> })),
                    ]}
                  />
                  <FiChevronDown className={styles.selectArrowIcon} size={17} />
                </div>
              </div>
            </div>

            <div className={styles.sectionFilterPills}>
              <button
                type="button"
                className={`${styles.sectionPillBtn} ${
                  activeSectionFilter === 'ALL' ? styles.sectionPillActive : ''
                }`}
                onClick={() => setActiveSectionFilter('ALL')}
              >
                Todas las secciones ({machines.length})
              </button>
              {SECCIONES_MAQUINAS.map((sec) => {
                const count = machines.filter(
                  (m) => m.seccion === sec.id,
                ).length;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    className={`${styles.sectionPillBtn} ${
                      activeSectionFilter === sec.id
                        ? styles.sectionPillActive
                        : ''
                    }`}
                    onClick={() => setActiveSectionFilter(sec.id)}
                  >
                    {sec.id} ({count})
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4 TARJETAS KPI DE LA SUCURSAL SELECCIONADA */}
          <section className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBox}>
                  <FiCpu size={18} />
                </div>
                <span className={styles.kpiTrendBadge}>Total Sede</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>Máquinas Registradas</div>
                <div className={styles.kpiValue}>{kpiCounts.total}</div>
                <div className={styles.kpiSubtext}>
                  {currentBranch?.nombre || 'Sucursal seleccionada'}
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxGreen}>
                  <FiCheckCircle size={18} />
                </div>
                <span className={styles.kpiBadgeGreen}>Operativas</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>Máquinas Habilitadas</div>
                <div className={styles.kpiValue}>{kpiCounts.habilitadas}</div>
                <div className={styles.kpiSubtext}>
                  Disponibles para entrenamiento
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxAmber}>
                  <FiTool size={18} />
                </div>
                <span className={styles.kpiBadgeAmber}>Revisión</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>En Mantenimiento</div>
                <div className={styles.kpiValue}>{kpiCounts.mantenimiento}</div>
                <div className={styles.kpiSubtext}>
                  En ajuste o servicio técnico
                </div>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTopRow}>
                <div className={styles.kpiIconBoxRed}>
                  <FiSlash size={18} />
                </div>
                <span className={styles.kpiBadgeRed}>Inactivas</span>
              </div>
              <div>
                <div className={styles.kpiLabel}>Máquinas Deshabilitadas</div>
                <div className={styles.kpiValue}>
                  {kpiCounts.deshabilitadas}
                </div>
                <div className={styles.kpiSubtext}>Fuera de circulación</div>
              </div>
            </div>
          </section>

          {/* LISTADO DE MÁQUINAS DISTRIBUIDAS POR SECCIONES */}
          <div className={styles.sectionsStack}>
            {SECCIONES_MAQUINAS.filter(
              (sec) =>
                activeSectionFilter === 'ALL' ||
                activeSectionFilter === sec.id,
            ).map((sec) => {
              const sectionMachines = filteredMachines.filter(
                (m) => m.seccion === sec.id,
              );

              return (
                <section key={sec.id} className={styles.sectionPanelCard}>
                  <div className={styles.sectionPanelHeader}>
                    <div className={styles.sectionTitleGroup}>
                      <div className={styles.sectionBadgeIcon}>
                        <FiLayers size={16} />
                      </div>
                      <div>
                        <h3>{sec.label}</h3>
                        <span>
                          {currentBranch?.nombre} · {sectionMachines.length}{' '}
                          {sectionMachines.length === 1
                            ? 'máquina registrada'
                            : 'máquinas registradas'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={styles.addInSectionBtn}
                      onClick={() => openCreateForm(sec.id)}
                    >
                      <FiPlus size={14} /> Agregar en {sec.id}
                    </button>
                  </div>

                  {sectionMachines.length > 0 ? (
                    <div className={styles.machinesGrid}>
                      {sectionMachines.map((maq) => (
                        <article key={maq.id} className={styles.machineCard}>
                          <div className={styles.machineImgWrapper}>
                            {maq.imagenUrl ? (
                              <img
                                src={maq.imagenUrl}
                                alt={maq.nombre}
                                referrerPolicy="no-referrer"
                                className={styles.machineImg}
                              />
                            ) : (
                              <div className={styles.machineImgFallback}>
                                <FiCpu size={32} color="var(--fg-text-dim)" />
                                <span>Sin imagen</span>
                              </div>
                            )}

                            <span
                              className={`${styles.statusPill} ${
                                maq.estado === 'habilitada'
                                  ? styles.statusHabilitada
                                  : maq.estado === 'en_mantenimiento'
                                  ? styles.statusMantenimiento
                                  : styles.statusDeshabilitada
                              }`}
                            >
                              {maq.estado === 'habilitada'
                                ? 'Habilitada'
                                : maq.estado === 'en_mantenimiento'
                                ? 'En Mantenimiento'
                                : 'Deshabilitada'}
                            </span>

                            {maq.reportesCount > 0 && (
                              <span className={styles.reportsCounterBadge}>
                                <FiAlertCircle size={12} /> {maq.reportesCount}{' '}
                                reportes
                              </span>
                            )}
                          </div>

                          <div className={styles.machineCardBody}>
                            <div className={styles.machineCardTagRow}>
                              <span className={styles.sectionMiniTag}>
                                {sec.label}
                              </span>
                              {maq.qrcode && (
                                <span className={styles.qrCodeBadge}>
                                  <FiHash size={11} /> {maq.qrcode}
                                </span>
                              )}
                            </div>
                            <h4>{maq.nombre}</h4>
                            <p>
                              {maq.descripcion ||
                                'Sin descripción técnica registrada.'}
                            </p>
                          </div>

                          <div className={styles.machineCardFooter}>
                            <div className={styles.quickStatusRow}>
                              <label>Alterar estado:</label>
                              <FancySelect
                                size="sm"
                                value={maq.estado}
                                onChange={(v) => handleQuickStatusChange(
                                    maq,
                                    v as MachineStatus,
                                  )}
                                options={[
                                  { value: 'habilitada', label: 'Habilitada', text: 'Habilitada' },
                                  { value: 'en_mantenimiento', label: 'En Mantenimiento', text: 'En Mantenimiento' },
                                  { value: 'deshabilitada', label: 'Deshabilitada', text: 'Deshabilitada' },
                                ]}
                              />
                            </div>

                            <div className={styles.cardActionButtons}>
                              <button
                                type="button"
                                className={styles.editMachineBtn}
                                onClick={() => openEditForm(maq)}
                                title="Editar máquina"
                              >
                                <FiEdit2 size={14} />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                className={styles.deleteMachineBtn}
                                onClick={() => handleDeleteMachine(maq)}
                                title="Eliminar máquina"
                              >
                                <FiTrash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.emptySectionBox}>
                      <p>
                        No hay máquinas registradas en{' '}
                        <strong>{sec.label}</strong> para esta sucursal.
                      </p>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </main>
      </div>

      {/* =================================================================
          MODAL CON FORMULARIO ROBUSTO PARA INGRESAR / EDITAR MÁQUINA
         ================================================================= */}
      {isFormOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setIsFormOpen(false)}
        >
          <div
            className={styles.modalWindow}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <span className={styles.modalKicker}>
                  COLECCIÓN MACHINES • IMAGEN MULTIFORMATO & QRCODE
                </span>
                <h2>
                  {editingMachine
                    ? `Editar Máquina: ${editingMachine.nombre}`
                    : 'Ingresar Nueva Máquina'}
                </h2>
              </div>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setIsFormOpen(false)}
              >
                <FiX size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveMachine} className={styles.robustForm}>
              <div className={styles.formGrid2}>
                <div className={styles.inputGroup}>
                  <label>Nombre de la Máquina *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Prensa de Piernas 45° / Polea Doble"
                    className={styles.input}
                    value={formState.nombre}
                    onChange={(e) =>
                      setFormState({ ...formState, nombre: e.target.value })
                    }
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Sede / Sucursal *</label>
                  <FancySelect
                    size="md"
                    value={formState.sucursalId}
                    onChange={(v) => setFormState({
                        ...formState,
                        sucursalId: v,
                      })}
                    required
                    options={[
                      ...sucursales.map((suc) => ({ value: String(suc.id), label: <>{suc.nombre} {suc.comuna ? `(${suc.comuna})` : ''}</> })),
                    ]}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Sección Muscular *</label>
                  <FancySelect
                    size="md"
                    value={formState.seccion}
                    onChange={(v) => setFormState({
                        ...formState,
                        seccion: v as MachineSection,
                      })}
                    options={[
                      ...SECCIONES_MAQUINAS.map((sec) => ({ value: String(sec.id), label: <>{sec.label}</> })),
                    ]}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Estado Operativo *</label>
                  <FancySelect
                    size="md"
                    value={formState.estado}
                    onChange={(v) => setFormState({
                        ...formState,
                        estado: v as MachineStatus,
                      })}
                    options={[
                      { value: 'habilitada', label: 'Habilitada', text: 'Habilitada' },
                      { value: 'en_mantenimiento', label: 'En Mantenimiento', text: 'En Mantenimiento' },
                      { value: 'deshabilitada', label: 'Deshabilitada', text: 'Deshabilitada' },
                    ]}
                  />
                </div>
              </div>

              {/* CAMPO QRCODE + CONTADOR DE REPORTES */}
              <div className={styles.formGrid2}>
                <div className={styles.inputGroup}>
                  <label>Código QR de la Máquina (qrcode) *</label>
                  <div className={styles.qrInputRow}>
                    <input
                      type="text"
                      required
                      placeholder="Ej. FG-S1-PEC-4821"
                      className={styles.input}
                      value={formState.qrcode}
                      onChange={(e) =>
                        setFormState({ ...formState, qrcode: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className={styles.generateQrBtn}
                      onClick={() =>
                        setFormState((prev) => ({
                          ...prev,
                          qrcode: generateRandomQrCode(
                            prev.seccion,
                            prev.sucursalId,
                          ),
                        }))
                      }
                      title="Generar nuevo código QR"
                    >
                      Generar QR
                    </button>
                  </div>
                </div>

                <div className={styles.inputGroup}>
                  <label>Contador de Reportes Activos (reportesCount)</label>
                  <input
                    type="number"
                    min={0}
                    className={styles.input}
                    value={formState.reportesCount}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        reportesCount: Math.max(0, Number(e.target.value)),
                      })
                    }
                  />
                </div>
              </div>

              <div className={styles.formGrid2}>
                <div className={styles.inputGroup}>
                  <label>URL de Imagen (Cualquier formato) *</label>
                  <input
                    type="text"
                    placeholder="https://... (.jpg, .png, .webp, .gif o enlace directo)"
                    className={styles.input}
                    value={formState.imagenUrl}
                    onChange={(e) =>
                      setFormState({ ...formState, imagenUrl: e.target.value })
                    }
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>O subir imagen desde tu equipo</label>
                  <label className={styles.fileUploadLabel}>
                    <FiImage size={16} />
                    <span>Seleccionar archivo local</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleWebpFileUpload}
                      hidden
                    />
                  </label>
                </div>
              </div>

              {formState.imagenUrl && (
                <div className={styles.imagePreviewStrip}>
                  <img
                    src={formState.imagenUrl}
                    alt="Vista previa"
                    referrerPolicy="no-referrer"
                    className={styles.previewThumb}
                  />
                  <div>
                    <strong>Vista previa de la imagen lista</strong>
                    <span>
                      Se acepta cualquier URL de imagen o archivo local para la
                      colección machines.
                    </span>
                  </div>
                </div>
              )}

              <div className={styles.inputGroup}>
                <label>Descripción Técnica y Biomecánica</label>
                <textarea
                  rows={3}
                  placeholder="Describe el enfoque muscular, ajustes de asiento o recomendaciones de uso..."
                  className={styles.textarea}
                  value={formState.descripcion}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      descripcion: e.target.value,
                    })
                  }
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsFormOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={styles.primaryGoldBtn}
                  disabled={submitting}
                >
                  {submitting
                    ? 'Guardando en Firestore...'
                    : editingMachine
                    ? 'Guardar Cambios'
                    : 'Registrar Máquina'}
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