'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '../../../lib/firebase';
import { signOut } from 'firebase/auth'; 
import { WikiMuscleApi, Exercise } from '../../../lib/services/wiki-muscle.api';
import NavbarAdmin from '../../components/NavbarAdmin';
import { FiBookOpen as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton'; 
import Toast from '@/app/components/toast/Toast'; 
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './AdminExercises.module.css';
import { FiPlus, FiEdit2, FiTrash2, FiSearch } from 'react-icons/fi';

const MUSCLE_GROUPS = [
  { id: 'head', label: 'Cabeza / Cuello' },
  { id: 'neck', label: 'Cuello' },
  { id: 'traps', label: 'Trapecios' },
  { id: 'shoulders', label: 'Hombros' },
  { id: 'delts', label: 'Deltoides' },
  { id: 'pectoral', label: 'Pectorales' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'forearms-front', label: 'Antebrazos' },
  { id: 'abs', label: 'Abdominales' },
  { id: 'obliques', label: 'Oblicuos' },
  { id: 'serratus', label: 'Serratos' },
  { id: 'lats', label: 'Dorsales' },
  { id: 'spine', label: 'Columna' },
  { id: 'lower-back', label: 'Lumbares' },
  { id: 'quads', label: 'Cuádriceps' },
  { id: 'hamstrings', label: 'Femoral / Isquios' },
  { id: 'glutes', label: 'Glúteos' },
  { id: 'adductors', label: 'Aductores' },
  { id: 'calves', label: 'Gemelos' },
];

export default function AdminExercisesPage() {
  const router = useRouter();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false,
    message: '',
    type: 'success'
  });
  
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);

  const [formData, setFormData] = useState<Exercise>({
    nombre: '',
    descripcion: '',
    grupoMuscular: 'pectoral',
    equipamiento: 'Mancuerna',
    mediaUrl: ''
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const checkAuth = async () => {
      if (auth.currentUser?.email !== 'framegymcorp@gmail.com') {
        router.push('/login'); 
        return;
      }
      loadExercises();
    };
    const timer = setTimeout(() => checkAuth(), 500);
    return () => clearTimeout(timer);
  }, [router]);

  const handleLogout = async () => {
    try { await signOut(auth); router.push('/login'); } 
    catch (error) { console.error(error); }
  };

  const loadExercises = async () => {
    try {
      const data = await WikiMuscleApi.getAll();
      setExercises(data);
    } catch (error) {
      console.error(error);
      showToast('Error al cargar los ejercicios', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingId) {
        await WikiMuscleApi.update(editingId, formData);
        setEditingId(null);
        showToast('¡Ejercicio actualizado correctamente!', 'success');
      } else {
        await WikiMuscleApi.create(formData);
        showToast('¡Ejercicio creado correctamente!', 'success');
      }
      setFormData({ nombre: '', descripcion: '', grupoMuscular: 'pectoral', equipamiento: 'Mancuerna', mediaUrl: '' });
      await loadExercises();
    } catch (error) {
      console.error(error);
      showToast('Hubo un error al guardar los cambios.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (ex: Exercise) => {
    setFormData(ex);
    setEditingId(ex.id!);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requestDelete = (id: string) => {
    setDeleteConfirmationId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmationId) return;
    
    try {
      setLoading(true);
      await WikiMuscleApi.delete(deleteConfirmationId);
      showToast('Ejercicio eliminado correctamente', 'success');
      await loadExercises();
    } catch (error) { 
      console.error(error); 
      showToast('Error al intentar eliminar', 'error');
    } finally { 
      setLoading(false);
      setDeleteConfirmationId(null);
    }
  };

  if (loading && exercises.length === 0) {
    return (
      <AdminSkeleton
        label="Cargando ejercicios"
        sub="Módulo Wikimuscle"
        title="Gestor de Ejercicios"
        icon={AdmTitleIcon}
        layout="split"
      />
    );
  }

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={handleLogout} />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>Módulo Wikimuscle</span>
              <h1 className={styles.greetingTitle}>Gestor de Ejercicios</h1>
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* FORMULARIO */}
          <div className={styles.panelCard}>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleGroup}>
                <h3>{editingId ? 'Editar Ejercicio' : 'Nuevo Ejercicio'}</h3>
                <span>{editingId ? 'Modifica los datos del ejercicio seleccionado' : 'Añade un nuevo ejercicio a la base de datos'}</span>
              </div>
            </div>
            
            <form onSubmit={handleSubmit} className={styles.formGrid}>
              <div className={styles.inputGroup}>
                <label>Nombre</label>
                <input 
                  type="text" 
                  className={styles.input}
                  value={formData.nombre}
                  onChange={(e) => setFormData({...formData, nombre: e.target.value})}
                  required
                  placeholder="Ej. Press de Banca"
                />
              </div>

              <div className={styles.inputGroup}>
                <label>Grupo Muscular</label>
                <FancySelect
                  size="md"
                  value={formData.grupoMuscular}
                  onChange={(v) => setFormData({...formData, grupoMuscular: v})}
                  options={[
                    ...MUSCLE_GROUPS.map((g) => ({ value: String(g.id), label: <>{g.label} ({g.id})</> })),
                  ]}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>Equipamiento</label>
                <FancySelect
                  size="md"
                  value={formData.equipamiento}
                  onChange={(v) => setFormData({...formData, equipamiento: v})}
                  options={[
                    { value: 'Mancuerna', label: 'Mancuerna', text: 'Mancuerna' },
                    { value: 'Barra', label: 'Barra', text: 'Barra' },
                    { value: 'Máquina', label: 'Máquina', text: 'Máquina' },
                    { value: 'Polea', label: 'Polea', text: 'Polea' },
                    { value: 'Peso Corporal', label: 'Peso Corporal', text: 'Peso Corporal' },
                    { value: 'Kettlebell', label: 'Kettlebell', text: 'Kettlebell' },
                    { value: 'Banda Elástica', label: 'Banda Elástica', text: 'Banda Elástica' },
                  ]}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>URL Multimedia</label>
                <input 
                  type="text" 
                  className={styles.input}
                  value={formData.mediaUrl}
                  onChange={(e) => setFormData({...formData, mediaUrl: e.target.value})}
                  placeholder="https://..."
                />
              </div>

              <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
                <label>Descripción</label>
                <textarea 
                  className={styles.textarea}
                  value={formData.descripcion}
                  onChange={(e) => setFormData({...formData, descripcion: e.target.value})}
                  required
                  placeholder="Describe la técnica de ejecución..."
                />
              </div>

              <div className={styles.actionButtons}>
                {editingId && (
                  <button type="button" onClick={() => { setEditingId(null); setFormData({ nombre: '', descripcion: '', grupoMuscular: 'pectoral', equipamiento: 'Mancuerna', mediaUrl: '' }); }} className={styles.cancelButton}>Cancelar</button>
                )}
                <button type="submit" className={styles.submitButton} disabled={loading}>
                  {loading ? 'Procesando...' : (editingId ? 'Actualizar Ejercicio' : 'Guardar Ejercicio')}
                </button>
              </div>
            </form>
          </div>

          {/* LISTA DE EJERCICIOS */}
          <div className={styles.sectionHeaderRow}>
            <div className={styles.sectionHeading}>
              <h2>Ejercicios Registrados</h2>
              <p>Total en catálogo: {exercises.length}</p>
            </div>
          </div>
          
          <div className={styles.exercisesGrid}>
            {exercises.map((ex) => (
              <div key={ex.id} className={styles.exerciseCard}>
                <div className={styles.cardActions}>
                  <button onClick={() => handleEdit(ex)} className={`${styles.iconButton} ${styles.edit}`} title="Editar">
                    <FiEdit2 size={14} /> Editar
                  </button>
                  <button onClick={() => requestDelete(ex.id!)} className={`${styles.iconButton} ${styles.delete}`} title="Eliminar">
                    <FiTrash2 size={14} /> Borrar
                  </button>
                </div>
                
                <div className={styles.cardImageContainer}>
                  {ex.mediaUrl ? (
                    ex.mediaUrl.includes('.mp4') || ex.mediaUrl.includes('.webm') ? (
                      <video 
                        src={ex.mediaUrl} 
                        className={styles.cardImage} 
                        muted 
                        loop 
                        onMouseOver={(e) => e.currentTarget.play()} 
                        onMouseOut={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0; }}
                      />
                    ) : (
                      <img src={ex.mediaUrl} alt={ex.nombre} className={styles.cardImage} />
                    )
                  ) : (
                    <span style={{color:'var(--fg-text-dim)', fontSize:'0.8rem', fontWeight:'600'}}>Sin Imagen</span>
                  )}
                  
                  <div className={styles.badges}>
                    <span className={`${styles.badge} ${styles.muscle}`}>{ex.grupoMuscular}</span>
                    <span className={`${styles.badge} ${styles.equipment}`}>{ex.equipamiento}</span>
                  </div>
                </div>
                
                <div className={styles.cardContent}>
                  <h3 className={styles.cardTitle}>{ex.nombre}</h3>
                  <p className={styles.cardDesc}>{ex.descripcion}</p>
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      {deleteConfirmationId && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalCard}>
            <h3>¿Estás seguro?</h3>
            <p>Esta acción eliminará el ejercicio permanentemente de la base de datos.</p>
            <div className={styles.modalActions}>
              <button onClick={() => setDeleteConfirmationId(null)} className={styles.modalCancelBtn}>
                Cancelar
              </button>
              <button onClick={confirmDelete} className={styles.modalConfirmBtn}>
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}