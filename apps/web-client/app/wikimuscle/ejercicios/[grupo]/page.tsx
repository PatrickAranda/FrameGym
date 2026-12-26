'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation'; 
import { WikiMuscleApi, Exercise } from '../../../../lib/services/wiki-muscle.api';
import Navbar from '../../../components/Navbar';
import EjerciciosSkeleton from './EjerciciosSkeleton';
import { auth } from '../../../../lib/firebase'; 
// Importamos Toast
import Toast from '@/app/components/toast/Toast';
import styles from './UserExercises.module.css'; 
import { GROUP_TITLES } from './groupTitles';
import { X, ArrowLeft, Dumbbell, Target, ListChecks, Zap, Layers } from 'lucide-react';


// --- MEDIA CARD (GRILLA) ---
const MediaCard = ({ url, alt }: { url: string; alt: string }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVideo = url.includes('.mp4') || url.includes('.webm');

  const handleMouseEnter = () => {
    if (isVideo && videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    if (isVideo && videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0; 
    }
  };

  return (
    <div 
      className={styles.mediaContainer}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {isVideo ? (
        <video
          ref={videoRef}
          src={url}
          muted loop playsInline preload="metadata"
          className={styles.mediaElement}
        />
      ) : (
        <img src={url} alt={alt} className={styles.mediaElement} />
      )}
    </div>
  );
};

// --- MODAL LOCAL PERSONALIZADO ---
/** Separa la descripción en introducción y pasos numerados ("1. ...", "2. ..."). */
const parseDescription = (text: string) => {
  if (!text) return { intro: [] as string[], steps: [] as string[] };
  // Acepta "1. Paso" y "1.Paso" (sin espacio); no corta decimales como "1.5"
  const parts = text.split(/(?=(?:^|\s)\d{1,2}\.\s*[^\d\s])/);
  const intro: string[] = [];
  const steps: string[] = [];
  parts.forEach((part) => {
    const clean = part.trim();
    if (!clean) return;
    if (/^\d{1,2}\.\s*[^\d\s]/.test(clean)) steps.push(clean.replace(/^\d{1,2}\.\s*/, ''));
    else intro.push(clean);
  });
  return { intro, steps };
};

const groupName = (id?: string) =>
  id && GROUP_TITLES[id] ? GROUP_TITLES[id].replace(/^Ejercicios (de |Zona )?/i, '') : (id || 'Grupo');

const LocalExerciseModal = ({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [closing, setClosing] = useState(false);
  const isVideo = exercise.mediaUrl?.includes('.mp4') || exercise.mediaUrl?.includes('.webm');
  const { intro, steps } = parseDescription(exercise.descripcion);

  const requestClose = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 240);
  }, [onClose]);

  // Autoplay al abrir, cierre con Escape y bloqueo del scroll de fondo
  useEffect(() => {
    if (isVideo && videoRef.current) {
      videoRef.current.play().catch(e => console.log("Autoplay bloqueado", e));
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isVideo, requestClose]);

  return (
    <div
      className={`${styles.modalOverlay} ${closing ? styles.modalOverlayClosing : ''}`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-modal-title"
    >
      <div className={`${styles.modalContent} ${closing ? styles.modalContentClosing : ''}`} onClick={e => e.stopPropagation()}>

        {/* MEDIA */}
        <div className={styles.modalMediaSection}>
          <span className={styles.modalMediaGlow} aria-hidden="true" />
          <div className={styles.modalBadgeOverlay}><Dumbbell size={14} /> {exercise.equipamiento}</div>
          {exercise.mediaUrl ? (
            isVideo ? (
              <video ref={videoRef} src={exercise.mediaUrl} className={styles.modalMediaElement} muted loop playsInline />
            ) : (
              <img src={exercise.mediaUrl} className={styles.modalMediaElement} alt={exercise.nombre} />
            )
          ) : (
            <span className={styles.modalNoMedia}>Sin media</span>
          )}
        </div>

        {/* INFO */}
        <div className={styles.modalInfoSection}>
          <button className={styles.closeButton} onClick={requestClose} aria-label="Cerrar detalle">
            <X size={20} />
          </button>

          <div className={styles.modalChips}>
            <span className={styles.modalChip}><Target size={13} /> {groupName(exercise.grupoMuscular)}</span>
            <span className={`${styles.modalChip} ${styles.modalChipMuted}`}><Dumbbell size={13} /> {exercise.equipamiento}</span>
          </div>

          <h2 id="exercise-modal-title" className={styles.modalTitle}>{exercise.nombre}</h2>
          <div className={styles.subtitleBar} />

          <div className={styles.sectionLabel}>
            <ListChecks size={16} /> Técnica paso a paso
            {steps.length > 0 && <span className={styles.stepsCount}>{steps.length} pasos</span>}
          </div>

          <div className={styles.descriptionBox}>
            {intro.length === 0 && steps.length === 0 && <p className={styles.introText}>Sin descripción disponible.</p>}
            {intro.map((t, i) => (
              <p key={i} className={styles.introText}>{t}</p>
            ))}
            {steps.length > 0 && (
              <ol className={styles.stepsList}>
                {steps.map((t, i) => (
                  <li key={i} style={{ animationDelay: `${260 + i * 80}ms` }}>
                    <span className={styles.stepNum}>{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <button className={styles.actionButton} onClick={requestClose}>
            <Zap size={18} /> Entendido, ¡a entrenar!
          </button>
        </div>
      </div>
    </div>
  );
};

export default function UserExercisesPage() {
  const params = useParams();
  const router = useRouter();
  const rawGroup = params.grupo; 
  const grupoId = Array.isArray(rawGroup) ? rawGroup[0] : rawGroup;

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  // --- ESTADO PARA TOAST ---
  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success'
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  // Vuelve al atlas conservando su estado si venimos de ahí
  const goBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/wikimuscle/atlas-muscular');
  };

  const handleLogout = async () => {
    try { 
        await auth.signOut(); 
        router.push('/login'); 
    } catch (error) { 
        console.error(error);
        showToast("Error al cerrar sesión", "error"); 
    }
  };

  useEffect(() => {
    if (grupoId) {
      const fetchExercises = async () => {
        try {
          setLoading(true);
          const data = await WikiMuscleApi.getByGroup(grupoId);
          setExercises(data);
        } catch (err) {
          console.error("Error cargando ejercicios:", err);
          showToast("No se pudieron cargar los ejercicios. Intenta más tarde.", "error");
        } finally {
          setLoading(false);
        }
      };
      fetchExercises();
    }
  }, [grupoId]);

  // Pantalla de carga unificada
  if (loading) {
    return (
      <EjerciciosSkeleton title={grupoId ? GROUP_TITLES[grupoId] : undefined} />
    );
  
  }

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />
      
      {/* USAMOS EL MODAL LOCAL */}
      {selectedExercise && (
        <LocalExerciseModal 
          exercise={selectedExercise} 
          onClose={() => setSelectedExercise(null)} 
        />
      )}

      <main className={`${styles.mainContent} fg-page-enter`}>
        <nav className={styles.topBar} aria-label="Navegación">
          <button onClick={goBack} className={styles.backButton}>
            <span className={styles.backIcon}><ArrowLeft size={18} strokeWidth={2.5} /></span>
            <span className={styles.backText}>
              <small>Volver al</small>
              Atlas muscular
            </span>
          </button>
          <ol className={styles.breadcrumb}>
            <li>WikiMuscle</li>
            <li>Atlas muscular</li>
            <li aria-current="page">{groupName(grupoId)}</li>
          </ol>
        </nav>

        <div className={styles.headerSection}>
          <h1 className={styles.pageTitle}>
            {grupoId ? (GROUP_TITLES[grupoId] || `Ejercicios: ${grupoId}`) : ''}
          </h1>
          <p className={styles.pageSubtitle}>
            Descubre los mejores ejercicios seleccionados para potenciar esta zona muscular.
          </p>
          {exercises.length > 0 && (
            <span className={styles.countChip}><Layers size={14} /> {exercises.length} {exercises.length === 1 ? 'ejercicio' : 'ejercicios'}</span>
          )}
        </div>

        {exercises.length === 0 && (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>Zona en Construcción 🚧</p>
            <p>Aún no hay ejercicios registrados para esta zona.</p>
          </div>
        )}

        {exercises.length > 0 && (
          <div className={styles.grid}>
            {exercises.map((ex, idx) => (
  <div 
    key={ex.id} 
    onClick={() => setSelectedExercise(ex)} 
    className={styles.card}
    style={{ animationDelay: `${Math.min(idx, 8) * 80}ms` }}
  >
    {/* --- CAMBIO: MOVE EL BADGE AQUÍ ARRIBA (HIJO DIRECTO DE CARD) --- */}
    <div className={styles.equipBadge}>{ex.equipamiento}</div>

    {ex.mediaUrl ? (
      <MediaCard url={ex.mediaUrl} alt={ex.nombre} />
    ) : (
      <div className={styles.mediaContainer} style={{background:'#0f172a', display:'flex', alignItems:'center', justifyContent:'center'}}>
        <span style={{opacity:0.3, fontWeight:'bold', color:'white'}}>SIN MEDIA</span>
      </div>
    )}
    <div className={styles.overlayGradient} />
    
    <div className={styles.cardContent}>
      {/* --- ELIMINADO DE AQUÍ --- */}
      <h3 className={styles.cardTitle}>{ex.nombre}</h3>
      <div className={styles.titleBar} />
    </div>
  </div>
))}
          </div>
        )}
      </main>

      {/* --- TOAST --- */}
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
