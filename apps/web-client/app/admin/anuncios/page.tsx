"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { ATLAS_ANUNCIO_DRAFT_KEY } from '@/app/components/ops/AtlasOpsChat';
import { FiBell as AdmTitleIcon } from 'react-icons/fi';
import { SkeletonRows } from '@/app/admin/_components/AdminSkeleton';
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './Anuncios.module.css';
import {
  FaBullhorn,
  FaTrash,
  FaEdit,
  FaArrowLeft,
  FaPlusCircle,
  FaImage,
  FaTimes,
  FaCheckCircle,
  FaEyeSlash,
  FaSearch,
  FaLayerGroup,
} from 'react-icons/fa';
import { apiFetch } from '@/lib/api-fetch';

interface AnnouncementItem {
  id: string;
  type: string;
  title: string;
  content: string;
  imageUrl?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export default function AdminAnunciosPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- ESTADOS DEL FORMULARIO (CREATE & UPDATE) ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tipoAnuncio, setTipoAnuncio] = useState('Promoción');
  const [tituloAnuncio, setTituloAnuncio] = useState('');
  const [contenidoAnuncio, setContenidoAnuncio] = useState('');
  const [isActiveAnuncio, setIsActiveAnuncio] = useState(true);
  const [imagenPreview, setImagenPreview] = useState<string>('');
  const [nombreArchivo, setNombreArchivo] = useState<string>('');

  // --- ESTADOS DE LA TABLA Y FILTROS (READ) ---
  const [anuncios, setAnuncios] = useState<AnnouncementItem[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<{ texto: string; exito: boolean } | null>(null);
  const [imagenModal, setImagenModal] = useState<{ url: string; titulo: string } | null>(null);

  const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/$/, '');

  const fetchAnuncios = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/anuncios/all`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setAnuncios(data);
      } else {
        const fallback = await apiFetch(`${API_URL}/anuncios`, { cache: 'no-store' });
        if (fallback.ok) {
          const data = await fallback.json();
          if (Array.isArray(data)) setAnuncios(data);
        }
      }
    } catch (error) {
      console.error('Error cargando anuncios:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnuncios();
  }, []);

  // Borrador que dejó Atlas ("Abrir en Anuncios"): se carga una vez en el formulario.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ATLAS_ANUNCIO_DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(ATLAS_ANUNCIO_DRAFT_KEY);
      const draft = JSON.parse(raw);
      if (!draft?.title) return;
      setEditingId(null);
      setTipoAnuncio(draft.type || 'Informativo');
      setTituloAnuncio(String(draft.title));
      setContenidoAnuncio(String(draft.content || ''));
      setIsActiveAnuncio(true);
      setMensaje({ texto: 'Borrador de Atlas cargado. Revísalo antes de publicar.', exito: true });
    } catch {
      /* borrador inválido o sin sessionStorage */
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMensaje({ texto: 'Selecciona un archivo de imagen válido (JPG, PNG, WEBP).', exito: false });
      return;
    }

    setNombreArchivo(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 900;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.75);
        setImagenPreview(compressedBase64);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleQuitarImagenSeleccionada = () => {
    setImagenPreview('');
    setNombreArchivo('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const limpiarFormulario = () => {
    setEditingId(null);
    setTipoAnuncio('Promoción');
    setTituloAnuncio('');
    setContenidoAnuncio('');
    setIsActiveAnuncio(true);
    handleQuitarImagenSeleccionada();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloAnuncio.trim() || !contenidoAnuncio.trim()) return;

    setEnviando(true);
    setMensaje(null);

    const payload = {
      type: tipoAnuncio,
      title: tituloAnuncio.trim(),
      content: contenidoAnuncio.trim(),
      imageUrl: imagenPreview ? imagenPreview : null,
      isActive: isActiveAnuncio,
    };

    try {
      if (editingId) {
        const res = await apiFetch(`${API_URL}/anuncios/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) throw new Error('Error al actualizar el anuncio');
        setMensaje({ texto: '¡Anuncio actualizado correctamente!', exito: true });
      } else {
        const res = await apiFetch(`${API_URL}/anuncios`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) throw new Error('Error al crear el anuncio');
        setMensaje({ texto: '¡Anuncio publicado y enviado por correo con éxito!', exito: true });
      }

      limpiarFormulario();
      await fetchAnuncios();
    } catch (error) {
      console.error(error);
      setMensaje({ texto: 'Error al guardar. Verifica que el backend esté activo.', exito: false });
    } finally {
      setEnviando(false);
    }
  };

  const handleSeleccionarParaEditar = (item: AnnouncementItem) => {
    setEditingId(item.id);
    setTipoAnuncio(item.type || 'Informativo');
    setTituloAnuncio(item.title);
    setContenidoAnuncio(item.content);
    setIsActiveAnuncio(item.isActive ?? true);
    setImagenPreview(item.imageUrl || '');
    setNombreArchivo(item.imageUrl ? 'Imagen actual cargada' : '');
    setMensaje(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleEstado = async (item: AnnouncementItem) => {
    const nuevoEstado = !(item.isActive ?? true);
    try {
      setAnuncios((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, isActive: nuevoEstado } : a))
      );

      const res = await apiFetch(`${API_URL}/anuncios/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nuevoEstado }),
      });

      if (!res.ok) throw new Error('Error al cambiar estado');
    } catch (error) {
      console.error(error);
      await fetchAnuncios();
    }
  };

  const handleEliminarAnuncio = async (id: string) => {
    if (!id) return;

    try {
      setAnuncios((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) limpiarFormulario();

      const res = await apiFetch(`${API_URL}/anuncios/${id}`, {
        method: 'DELETE',
      });

      if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
      setMensaje({ texto: 'Anuncio eliminado correctamente.', exito: true });
    } catch (error) {
      console.error('Error al eliminar:', error);
      setMensaje({ texto: 'No se pudo eliminar el anuncio.', exito: false });
      await fetchAnuncios();
    }
  };

  const getBadgeClass = (type: string) => {
    switch (type) {
      case 'Promoción': return styles.badgePromo;
      case 'Mantenimiento': return styles.badgeMaint;
      case 'Evento': return styles.badgeEvent;
      case 'Horario': return styles.badgeHour;
      default: return styles.badgeInfo;
    }
  };

  const formatearFecha = (isoDate?: string) => {
    if (!isoDate) return 'Reciente';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return 'Reciente';
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const anunciosFiltrados = anuncios.filter((item) => {
    const coincideTipo = filtroTipo === 'Todos' || (item.type || 'Informativo') === filtroTipo;
    const coincideTexto =
      item.title.toLowerCase().includes(busqueda.toLowerCase()) ||
      item.content.toLowerCase().includes(busqueda.toLowerCase());
    return coincideTipo && coincideTexto;
  });

  const totalActivos = anuncios.filter((a) => a.isActive ?? true).length;
  const totalOcultos = anuncios.length - totalActivos;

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
              <span className={styles.greetingSub}>Panel de Control</span>
              <h1 className={styles.greetingTitle}>Gestión de Anuncios</h1>
            </div>
          </div>
          <button onClick={() => router.back()} className={styles.backBtn}>
            <FaArrowLeft /> Volver
          </button>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* Tarjetas de estadísticas */}
          <div className={styles.statsGrid}>
            <div className={styles.statCard}>
              <div>
                <span className={styles.statLabel}>Total Registrados</span>
                <div className={styles.statValue}>{anuncios.length}</div>
              </div>
              <FaLayerGroup size={24} style={{ color: 'var(--fg-gold-text)' }} />
            </div>
            <div className={styles.statCard}>
              <div>
                <span className={styles.statLabel}>Visibles (Activos)</span>
                <div className={styles.statValue} style={{ color: 'var(--fgt-text-4ade80)' }}>{totalActivos}</div>
              </div>
              <FaCheckCircle size={24} style={{ color: 'var(--fgt-text-22c55e)' }} />
            </div>
            <div className={styles.statCard}>
              <div>
                <span className={styles.statLabel}>Ocultos / Borradores</span>
                <div className={styles.statValue} style={{ color: 'var(--fg-text-muted)' }}>{totalOcultos}</div>
              </div>
              <FaEyeSlash size={24} style={{ color: 'var(--fg-text-muted)' }} />
            </div>
          </div>

          <div className={styles.gridContainer}>
            {/* Formulario Izquierda */}
            <div className={`${styles.panelCard} ${editingId ? styles.panelEditing : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--fgt-border-255-255-255-006)', paddingBottom: '12px' }}>
                <h2 className={styles.sectionTitle} style={{ margin: 0, border: 'none', padding: 0 }}>
                  {editingId ? <><FaEdit /> Editar Anuncio</> : <><FaPlusCircle /> Nuevo Anuncio</>}
                </h2>
                {editingId && (
                  <button type="button" onClick={limpiarFormulario} className={styles.dangerBtn} style={{ padding: '4px 10px' }}>
                    Cancelar
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className={styles.formGrid}>
                <div className={styles.field}>
                  <label className={styles.label}>Categoría</label>
                  <FancySelect
                    size="md"
                    value={tipoAnuncio}
                    onChange={(v) => setTipoAnuncio(v)}
                    options={[
                      { value: 'Promoción', label: '🔥 Promoción', text: '🔥 Promoción' },
                      { value: 'Mantenimiento', label: '⚠️ Mantenimiento', text: '⚠️ Mantenimiento' },
                      { value: 'Evento', label: '🎉 Evento / Clase', text: '🎉 Evento / Clase' },
                      { value: 'Horario', label: '⏰ Horario Especial', text: '⏰ Horario Especial' },
                      { value: 'Informativo', label: '📢 Informativo', text: '📢 Informativo' },
                    ]}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Título *</label>
                  <input
                    type="text"
                    className={styles.input}
                    required
                    placeholder="Título del comunicado..."
                    value={tituloAnuncio}
                    onChange={(e) => setTituloAnuncio(e.target.value)}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Contenido / Detalles *</label>
                  <textarea
                    className={styles.textarea}
                    required
                    placeholder="Escribe el mensaje detallado..."
                    value={contenidoAnuncio}
                    onChange={(e) => setContenidoAnuncio(e.target.value)}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Visibilidad</label>
                  <div
                    onClick={() => setIsActiveAnuncio(!isActiveAnuncio)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'var(--fgt-bg-070a14)',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid var(--fgt-border-255-255-255-01)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--fg-text)' }}>
                      {isActiveAnuncio ? 'Visible en Dashboard' : 'Oculto (Borrador)'}
                    </span>
                    <span className={isActiveAnuncio ? styles.statusActive : styles.statusHidden}>
                      {isActiveAnuncio ? 'Activo' : 'Oculto'}
                    </span>
                  </div>
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Imagen (Opcional)</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    id="file-upload-input"
                  />

                  {!imagenPreview ? (
                    <label htmlFor="file-upload-input" className={styles.uploadBox}>
                      <FaImage size={24} style={{ color: 'var(--fg-gold-text)' }} />
                      <span className={styles.uploadText}>Seleccionar imagen local</span>
                      <span className={styles.uploadSubtext}>Formatos: JPG, PNG, WEBP</span>
                    </label>
                  ) : (
                    <div className={styles.previewContainer}>
                      <div className={styles.previewHeader}>
                        <span className={styles.previewFileName}>📎 {nombreArchivo || 'Imagen cargada'}</span>
                        <button type="button" onClick={handleQuitarImagenSeleccionada} className={styles.removeImgBtn}>
                          <FaTimes /> Quitar
                        </button>
                      </div>
                      <img src={imagenPreview} alt="Vista previa" className={styles.previewImg} />
                    </div>
                  )}
                </div>

                <button type="submit" disabled={enviando} className={styles.submitBtn}>
                  {enviando ? 'Procesando...' : editingId ? 'Guardar Cambios' : 'Publicar Anuncio'}
                </button>

                {mensaje && (
                  <div style={{
                    padding: '10px',
                    borderRadius: '8px',
                    background: mensaje.exito ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    border: `1px solid ${mensaje.exito ? '#22c55e' : '#ef4444'}`,
                    color: mensaje.exito ? 'var(--fgt-text-4ade80)' : 'var(--fgt-text-f87171)',
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    fontWeight: 600
                  }}>
                    {mensaje.texto}
                  </div>
                )}
              </form>
            </div>

            {/* Listado / Tabla Derecha */}
            <div className={styles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
                <h2 className={styles.sectionTitle} style={{ margin: 0, border: 'none', padding: 0 }}>
                  Listado ({anunciosFiltrados.length})
                </h2>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative' }}>
                    <FaSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--fg-text-dim)', fontSize: '0.8rem' }} />
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="Buscar..."
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      style={{ paddingLeft: '30px', paddingRight: '12px', height: '36px', fontSize: '0.85rem' }}
                    />
                  </div>
                  <FancySelect
                    size="md"
                    value={filtroTipo}
                    onChange={(v) => setFiltroTipo(v)}
                    options={[
                      { value: 'Todos', label: 'Todas', text: 'Todas' },
                      { value: 'Promoción', label: 'Promoción', text: 'Promoción' },
                      { value: 'Mantenimiento', label: 'Mantenimiento', text: 'Mantenimiento' },
                      { value: 'Evento', label: 'Evento', text: 'Evento' },
                      { value: 'Horario', label: 'Horario', text: 'Horario' },
                      { value: 'Informativo', label: 'Informativo', text: 'Informativo' },
                    ]}
                  />
                </div>
              </div>

              {loading ? (
                <SkeletonRows rows={5} avatar={false} />
              ) : anunciosFiltrados.length === 0 ? (
                <div className={styles.emptyState}>
                  <p style={{ margin: 0, color: 'var(--fg-text-muted)', fontSize: '0.9rem' }}>No hay anuncios registrados.</p>
                </div>
              ) : (
                <div className={styles.tableWrapper}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Categoría</th>
                        <th>Título / Contenido</th>
                        <th style={{ textAlign: 'center' }}>Estado</th>
                        <th style={{ textAlign: 'right' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {anunciosFiltrados.map((item) => {
                        const activo = item.isActive ?? true;
                        return (
                          <tr key={item.id} style={{ opacity: activo ? 1 : 0.65 }}>
                            <td>
                              <span className={`${styles.badge} ${getBadgeClass(item.type)}`}>
                                {item.type || 'Informativo'}
                              </span>
                              <div style={{ fontSize: '0.7rem', color: 'var(--fg-text-dim)', marginTop: '4px' }}>
                                {formatearFecha(item.createdAt)}
                              </div>
                            </td>
                            <td>
                              <strong style={{ color: 'var(--fg-text)', fontSize: '0.9rem', display: 'block', marginBottom: '2px' }}>
                                {item.title}
                              </strong>
                              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--fg-text-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                {item.content}
                              </p>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleToggleEstado(item)}
                                className={activo ? styles.statusActive : styles.statusHidden}
                              >
                                {activo ? 'Activo' : 'Oculto'}
                              </button>
                            </td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleSeleccionarParaEditar(item)}
                                  className={styles.actionBtn}
                                >
                                  <FaEdit /> Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEliminarAnuncio(item.id)}
                                  className={styles.dangerBtn}
                                >
                                  <FaTrash /> Borrar
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Modal Imagen */}
      {imagenModal && (
        <div onClick={() => setImagenModal(null)} className={styles.modalOverlay}>
          <div onClick={(e) => e.stopPropagation()} className={styles.modal}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <strong style={{ color: 'var(--fg-text)' }}>{imagenModal.titulo}</strong>
              <button onClick={() => setImagenModal(null)} className={styles.dangerBtn}>Cerrar</button>
            </div>
            <img src={imagenModal.url} alt={imagenModal.titulo} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '8px' }} />
          </div>
        </div>
      )}
    </div>
  );
}