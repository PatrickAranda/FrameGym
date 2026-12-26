'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { FiActivity as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '@/app/components/toast/Toast'; 
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './Rutinas.module.css';

import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { apiFetch } from '@/lib/api-fetch';

const TrashIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
  </svg>
);

const EditIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
  </svg>
);

type SerieTipo = 'calentamiento' | 'efectiva' | 'drop_set';
type Serie = { tipo: SerieTipo; reps: number | ''; kg: string };

type AtlasEjercicio = {
  id: string;
  nombre: string;
  descripcion: string;
  equipamiento: string;
  grupoMuscular: string;
  mediaUrl: string;
};

type RutinaItem = AtlasEjercicio & { exerciseId: string; series: Serie[] };

type RutinaRecomendada = {
  id: string;
  nombre: string;
  descripcion: string;
  items: Array<{
    exerciseId: string;
    nombre: string;
    grupoMuscular: string;
    equipamiento: string;
    mediaUrl?: string;
    descripcion?: string;
    series: Array<{ tipo: SerieTipo; reps: number; kg: string }>;
  }>;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function RutinasAdminPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombreRutina, setNombreRutina] = useState('');
  const [descripcion, setDescripcion] = useState('');

  const [search, setSearch] = useState('');
  const [results, setResults] = useState<AtlasEjercicio[]>([]);

  const [items, setItems] = useState<RutinaItem[]>([]);

  const [selectedExercise, setSelectedExercise] = useState<AtlasEjercicio | null>(null);
  const [viewingReco, setViewingReco] = useState<RutinaRecomendada | null>(null);
  
  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success'
  });
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [recomendadas, setRecomendadas] = useState<RutinaRecomendada[]>([]);
  const [loadingRecos, setLoadingRecos] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (!user) {
          router.push('/login');
          return;
        }

        const snap = await getDoc(doc(db, 'users', user.uid));
        const data = snap.data() as any;
        if (data?.role !== 'admin') {
          router.push('/dashboard');
          return;
        }
        
        await fetchRecomendadas();

      } catch(e) {
          console.error("Auth error:", e);
      } finally {
        setChecking(false);
        setTimeout(() => setInitialLoading(false), 600);
      }
    });

    return () => unsub();
  }, [router]);

  const fetchRecomendadas = async () => {
    try {
      setError(null);
      setLoadingRecos(true);

      if (!API_URL) throw new Error('Falta NEXT_PUBLIC_API_URL');
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('No autenticado');

      const res = await apiFetch(`${API_URL}/rutinas-admin/recomendadas`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Error cargando recomendadas');

      const data = await res.json();
      setRecomendadas(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.message ?? 'Error');
      showToast('Error al cargar rutinas recomendadas', 'error');
    } finally {
      setLoadingRecos(false);
    }
  };

  useEffect(() => {
    if (!API_URL) return;

    const term = search.trim();
    if (term.length < 1) {
      setResults([]);
      return;
    }

    let isActive = true;
    const controller = new AbortController();

    (async () => {
      try {
        setError(null);
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error('No autenticado');

        const res = await apiFetch(
          `${API_URL}/atlasmuscular?search=${encodeURIComponent(term)}&limit=18`,
          { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal },
        );
        if (!res.ok) throw new Error('Error buscando ejercicios');

        const data = await res.json();
        if (!isActive) return;

        setResults(Array.isArray(data) ? data : []);
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        if (!isActive) return;
      }
    })();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [search]);

  const addExercise = (ex: AtlasEjercicio) => {
    const exists = items.some((i) => i.exerciseId === ex.id);
    if (exists) {
        showToast('El ejercicio ya está en la rutina', 'error');
        return;
    }

    const newItem: RutinaItem = {
      ...ex,
      exerciseId: ex.id,
      series: [{ tipo: 'efectiva', reps: '', kg: 'moderado' }],
    };
    setItems((prev) => [...prev, newItem]);
    showToast('Ejercicio agregado', 'success');
  };

  const addSerie = (exerciseId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.exerciseId === exerciseId
          ? { ...it, series: [...it.series, { tipo: 'efectiva', reps: '', kg: 'moderado' }] }
          : it,
      ),
    );
  };

  const updateSerie = (exerciseId: string, serieIndex: number, patch: Partial<Serie>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.exerciseId !== exerciseId) return it;
        const nextSeries = it.series.map((s, idx) => (idx === serieIndex ? { ...s, ...patch } : s));
        return { ...it, series: nextSeries };
      }),
    );
  };

  const removeSerie = (exerciseId: string, serieIndex: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.exerciseId !== exerciseId) return it;
        const nextSeries = it.series.filter((_, idx) => idx !== serieIndex);
        return {
          ...it,
          series: nextSeries.length ? nextSeries : [{ tipo: 'efectiva', reps: '', kg: 'moderado' }],
        };
      }),
    );
  };

  const removeExercise = (exerciseId: string) => {
    setItems((prev) => prev.filter((it) => it.exerciseId !== exerciseId));
  };

  const normalizeNumber = (v: number | '') => (v === '' ? 0 : v);

  const loadForEdit = (rutina: RutinaRecomendada) => {
    setEditingId(rutina.id);
    setNombreRutina(rutina.nombre);
    setDescripcion(rutina.descripcion);
    
    const mappedItems: RutinaItem[] = rutina.items.map(it => ({
      ...it,
      exerciseId: it.exerciseId,
      id: it.exerciseId,
      descripcion: it.descripcion || '', 
      mediaUrl: it.mediaUrl || '',
      series: it.series.map(s => ({
        tipo: s.tipo,
        reps: s.reps,
        kg: String(s.kg || 'moderado')
      }))
    }));
    
    setItems(mappedItems);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Modo edición activado', 'success');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNombreRutina('');
    setDescripcion('');
    setItems([]);
  };

  const saveRecomendada = async () => {
    try {
      setSaving(true);
      setError(null);

      if (!API_URL) throw new Error('Falta NEXT_PUBLIC_API_URL');
      if (!nombreRutina.trim()) throw new Error('Nombre requerido');
      if (!descripcion.trim()) throw new Error('Descripción requerida');
      if (items.length === 0) throw new Error('Agrega al menos 1 ejercicio');

      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('No autenticado');

      const payload = {
        nombre: nombreRutina.trim(),
        descripcion: descripcion.trim(),
        items: items.map((it) => ({
          exerciseId: it.exerciseId,
          nombre: it.nombre,
          grupoMuscular: it.grupoMuscular,
          equipamiento: it.equipamiento,
          mediaUrl: it.mediaUrl,
          descripcion: it.descripcion,
          series: it.series.map((s) => ({
            ...s,
            kg: s.kg, 
            reps: normalizeNumber(s.reps),
          })),
        })),
      };

      let res;
      if (editingId) {
        res = await apiFetch(`${API_URL}/rutinas-admin/recomendadas/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
      } else {
        res = await apiFetch(`${API_URL}/rutinas-admin/recomendadas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || 'Error guardando recomendada');
      }

      cancelEdit(); 
      setResults([]);
      setSearch('');
      await fetchRecomendadas();
      
      showToast(editingId ? "¡Rutina actualizada con éxito!" : "¡Rutina recomendada publicada con éxito!", "success");

    } catch (e: any) {
      setError(e?.message ?? 'Error');
      showToast(e?.message ?? 'Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (rutinaId: string) => {
    setPendingDeleteId(rutinaId);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;

    try {
      setError(null);
      if (!API_URL) throw new Error('Falta NEXT_PUBLIC_API_URL');
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('No autenticado');

      const res = await apiFetch(`${API_URL}/rutinas-admin/recomendadas/${encodeURIComponent(pendingDeleteId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || 'Error eliminando recomendada');
      }
      
      if (editingId === pendingDeleteId) cancelEdit();
      await fetchRecomendadas();
      showToast("Rutina eliminada correctamente", "success");

    } catch (e: any) {
      setError(e?.message ?? 'Error');
      showToast("Error al eliminar la rutina", "error");
    } finally {
      setPendingDeleteId(null);
    }
  };

  const totalSeries = useMemo(() => items.reduce((acc, it) => acc + it.series.length, 0), [items]);

  const formatDescription = (text: string) => {
    if (!text) return <p style={{color: 'var(--fg-text-muted)'}}>Sin descripción.</p>;
    const hasNumbers = /\d+\./.test(text);
    if (!hasNumbers) return <p>{text}</p>;

    const parts = text.split(/(?=\d+\.)/);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {parts.map((part, index) => {
          if (/^\d+\./.test(part)) {
            const numberMatch = part.match(/^(\d+)\./);
            const number = numberMatch ? numberMatch[1] : '';
            const cleanText = part.replace(/^\d+\.\s*/, '');

            return (
              <div key={index} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <span style={{ color: 'var(--fg-gold-text)', fontWeight: 'bold', minWidth: '18px' }}>
                  {number}.
                </span>
                <span>{cleanText}</span>
              </div>
            );
          }
          if (part.trim()) return <div key={index}>{part}</div>;
          return null;
        })}
      </div>
    );
  };

  if (checking || initialLoading) {
    return (
      <AdminSkeleton
        label="Cargando gestión de rutinas"
        sub="Módulo de Entrenamiento"
        title="Recomendar Rutina"
        icon={AdmTitleIcon}
        layout="split"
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
              <span className={styles.greetingSub}>Módulo de Entrenamiento</span>
              <h1 className={styles.greetingTitle}>
                {editingId ? 'Editar Rutina' : 'Recomendar Rutina'}
              </h1>
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.panelCard}>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.label}>Nombre</label>
                <input
                  className={styles.input}
                  value={nombreRutina}
                  onChange={(e) => setNombreRutina(e.target.value)}
                  placeholder="Ej: Full body nivel intermedio"
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Descripción</label>
                <textarea
                  className={styles.textarea}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Objetivo, enfoque, frecuencia sugerida..."
                />
              </div>
            </div>
          </div>

          {/* Buscador */}
          <div className={styles.panelCard}>
            <label className={styles.label}>Buscar ejercicio (instantáneo)</label>
            <input
              className={styles.input}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Escribe para buscar..."
            />

            {results.length > 0 && (
              <div className={styles.exerciseGrid}>
                {results.map((ex) => (
                  <div
                    key={ex.id}
                    className={styles.exerciseCardGrid}
                    onClick={() => setSelectedExercise(ex)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className={styles.exerciseMedia}>
                      {ex.mediaUrl ? (
                        <video className={styles.exerciseMediaEl} src={ex.mediaUrl} autoPlay loop muted playsInline preload="metadata" />
                      ) : (
                        <div className={styles.mediaFallback}>
                          <span className={styles.fallbackBrand}>FRAMEGYM</span>
                          <span className={styles.fallbackText}>Sin imagen</span>
                        </div>
                      )}
                      <div className={styles.mediaGradient} />
                    </div>

                    <div className={styles.exerciseOverlay}>
                      <div className={styles.badgeWrap}><span className={styles.badgeEquip}>{ex.equipamiento}</span></div>
                      <div className={styles.exerciseTitleWrap}>
                        <h3 className={styles.exerciseTitle}>{ex.nombre}</h3>
                        <div className={styles.titleBar} />
                      </div>
                      <div className={styles.exerciseDescWrap}><p className={styles.exerciseDesc}>{ex.descripcion}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {results.length === 0 && search.trim().length >= 1 && <p className={styles.muted}>Sin resultados.</p>}
          </div>

          {/* Builder */}
          <div className={styles.panelCard}>
            <h2 className={styles.sectionTitle}>
              Ejercicios ({items.length}) • Series ({totalSeries})
            </h2>

            {items.length === 0 ? (
              <p className={styles.muted}>Agrega ejercicios desde el buscador.</p>
            ) : (
              items.map((it) => (
                <div key={it.exerciseId} className={styles.builderExerciseCard}>
                  <div className={styles.exerciseHeader}>
                    <strong>{it.nombre}</strong>
                    <button className={styles.danger} onClick={() => removeExercise(it.exerciseId)}>Quitar</button>
                  </div>

                  <div className={styles.seriesHeaderRow}>
                    <span>Tipo</span>
                    <span>Intensidad</span>
                    <span>Reps</span>
                    <span></span>
                  </div>

                  <div className={styles.seriesTable}>
                    {it.series.map((s, idx) => (
                      <div key={idx} className={styles.seriesRow}>
                        <FancySelect
                          size="md"
                          value={s.tipo}
                          onChange={(v) => updateSerie(it.exerciseId, idx, { tipo: v as SerieTipo })}
                          options={[
                            { value: 'calentamiento', label: 'Calentamiento', text: 'Calentamiento' },
                            { value: 'efectiva', label: 'Efectiva', text: 'Efectiva' },
                            { value: 'drop_set', label: 'Drop set', text: 'Drop set' },
                          ]}
                        />

                        <FancySelect
                          size="md"
                          value={s.kg}
                          onChange={(v) => updateSerie(it.exerciseId, idx, { kg: v })}
                          options={[
                            { value: 'liviana', label: 'Liviana', text: 'Liviana' },
                            { value: 'moderada', label: 'Moderada', text: 'Moderada' },
                            { value: 'pesada', label: 'Pesada', text: 'Pesada' },
                          ]}
                        />

                        <input
                          className={styles.inputSmall}
                          type="number"
                          inputMode="numeric"
                          step="1"
                          min={0}
                          value={s.reps}
                          onChange={(e) => {
                            const v = e.target.value;
                            updateSerie(it.exerciseId, idx, { reps: v === '' ? '' : Number(v) });
                          }}
                          placeholder="Reps"
                        />

                        <button 
                          className={styles.secondary} 
                          onClick={() => removeSerie(it.exerciseId, idx)}
                          title="Eliminar serie"
                          type="button"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button className={styles.secondary} onClick={() => addSerie(it.exerciseId)}>
                    + Agregar serie
                  </button>
                </div>
              ))
            )}

            <div className={styles.actionsRow}>
              {editingId && (
                  <button className={styles.secondary} onClick={cancelEdit} disabled={saving} style={{marginRight: '10px'}}>
                      Cancelar
                  </button>
              )}
              <button className={styles.button} onClick={saveRecomendada} disabled={saving}>
                {saving ? 'Guardando...' : (editingId ? 'Actualizar Rutina' : 'Publicar recomendada')}
              </button>
            </div>
          </div>

          {/* Recomendadas List */}
          <section className={styles.recoSection}>
            <div className={styles.recoHeader}>
              <h2 className={styles.sectionTitle}>Rutinas recomendadas</h2>
              <button className={styles.secondary} onClick={fetchRecomendadas} disabled={loadingRecos}>Actualizar</button>
            </div>

            {loadingRecos ? (
              <p className={styles.muted}>Cargando...</p>
            ) : recomendadas.length === 0 ? (
              <p className={styles.muted}>No hay rutinas recomendadas aún.</p>
            ) : (
              <div className={styles.recoButtons}>
                {recomendadas.map((r) => (
                  <div key={r.id} className={`${styles.recoButton} ${editingId === r.id ? styles.activeEditing : ''}`}>
                    <button
                      className={styles.deleteFab}
                      onClick={(e) => { e.stopPropagation(); requestDelete(r.id); }}
                      title="Eliminar"
                      type="button"
                    >
                      ×
                    </button>
                    <div className={styles.recoLeft}>
                      <div className={styles.recoIconPlaceholder}>
                        <img
  src="/images/Mancuerna-Amarilla-Logo.jpg"
  alt="FrameGym Logo"
  className={styles.logoImg}
/>
                      </div>
                      <div className={styles.recoText}>
                        <div className={styles.recoName}>{r.nombre}</div>
                        <div className={styles.recoMeta}>{r.items?.length ?? 0} ejercicios</div>
                      </div>
                    </div>
                    
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button 
                          className={styles.recoEditBtn} 
                          onClick={() => loadForEdit(r)}
                          title="Editar en formulario"
                      >
                          <EditIcon />
                      </button>
                      <button className={styles.recoVerBtn} onClick={() => setViewingReco(r)}>VER</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Modal Ejercicio */}
          {selectedExercise && (
            <div className={styles.modalOverlay} onClick={() => setSelectedExercise(null)}>
              <div className={styles.modalImmersive} onClick={(e) => e.stopPropagation()}>
                  <div className={styles.exViewMedia}>
                    <span className={styles.badgeFloating}>{selectedExercise.equipamiento}</span>
                    
                    {selectedExercise.mediaUrl ? (
                      <video className={styles.exViewMediaEl} src={selectedExercise.mediaUrl} autoPlay loop muted playsInline preload="metadata" />
                    ) : (
                      <div className={styles.mediaFallback}>
                        <span className={styles.fallbackBrand}>FRAMEGYM</span><span className={styles.fallbackText}>Sin imagen</span>
                      </div>
                    )}

                    <div className={styles.exViewOverlay}>
                      <div className={styles.exViewTitleWrap}>
                        <h3 className={styles.exerciseTitle}>{selectedExercise.nombre}</h3>
                        <div className={styles.titleBar} />
                      </div>
                      <p className={styles.exViewMeta}>Grupo: {selectedExercise.grupoMuscular}</p>
                      
                      <div className={styles.exViewDescWrap}>
                          {formatDescription(selectedExercise.descripcion)}
                      </div>
                    </div>
                  </div>
                
                <div className={styles.immersiveActions}>
                  <button className={styles.btnWhite} onClick={() => setSelectedExercise(null)}>Cerrar</button>
                  <button className={styles.btnYellow} onClick={() => { addExercise(selectedExercise); setSelectedExercise(null); }}>
                     + Agregar a rutina
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal Recomendada */}
          {viewingReco && (
            <div className={styles.modalOverlay} onClick={() => setViewingReco(null)}>
              <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
                <h3 className={styles.modalTitle}>{viewingReco.nombre}</h3>
                <p className={styles.muted}>{viewingReco.descripcion}</p>
                <div className={styles.rutinaDetail}>
                  {viewingReco.items?.map((it, idx) => (
                    <div key={`${it.exerciseId}-${idx}`} className={styles.builderExerciseCard}>
                      <div className={styles.exerciseHeader}><strong>{it.nombre}</strong></div>
                      <div className={styles.seriesHeaderRow}>
                        <span>Tipo</span><span>Intensidad</span><span>Reps</span><span></span>
                      </div>
                      <div className={styles.seriesTable}>
                        {it.series?.map((s, sIdx) => (
                          <div key={sIdx} className={styles.seriesRow}>
                            <div className={styles.select} style={{pointerEvents: 'none'}}>{s.tipo}</div>
                            <div className={styles.inputSmall} style={{textAlign:'left'}}>{s.kg}</div>
                            <div className={styles.inputSmall}>{s.reps} reps</div>
                            <div />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className={styles.modalActionsRow}>
                  <button className={styles.secondary} onClick={() => { loadForEdit(viewingReco); setViewingReco(null); }}>Editar</button>
                  <button className={styles.button} onClick={() => setViewingReco(null)}>Cerrar</button>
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

          {pendingDeleteId && (
            <div className={styles.confirmOverlay}>
              <div className={styles.confirmCard}>
                <h3 style={{marginTop: 0, color: 'var(--fg-text)', fontSize: '1.15rem'}}>¿Eliminar Rutina?</h3>
                <p style={{color: 'var(--fg-text-muted)', marginBottom: '1.5rem', lineHeight: '1.5', fontSize: '0.9rem'}}>
                  Esta acción no se puede deshacer. ¿Estás seguro de que quieres eliminar esta rutina de la lista pública?
                </p>
                <div style={{display: 'flex', gap: '10px', justifyContent: 'center'}}>
                  <button 
                    onClick={() => setPendingDeleteId(null)}
                    className={styles.confirmCancelBtn}
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={confirmDelete}
                    className={styles.confirmDangerBtn}
                  >
                    Sí, Eliminar
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}