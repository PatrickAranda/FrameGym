'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { getDocsCached } from '@/lib/firestoreCache';
import { WikiMuscleApi } from '@/lib/services/wiki-muscle.api';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import styles from './Progreso.module.css';

import {
  Camera,
  Plus,
  Pencil,
  Lock,
  Calendar,
  ArrowUpRight,
  ArrowRight,
  ArrowLeftRight,
  Trash2,
  X,
  Info,
  Ruler,
  MapPin,
  CheckCircle2,
  User as UserIcon,
  Dumbbell,
  Timer,
  Flame,
  Trophy,
  Search,
  Layers,
  Award,
  Pin,
} from 'lucide-react';
import ProgresoSkeleton from './ProgresoSkeleton';
import MetricBarChart from './MetricBarChart';
import FancySelect from '@/app/components/ui/FancySelect';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface ProgressRecord {
  id: string;
  fecha: string;
  timestamp: number;
  pesoEstimadoKg: number;
  masaMagraKg: number;
  masaGrasaKg: number;
  otrosKg: number;
  porcentajeMasaGrasa: number;
  userId: string;
}

interface GalleryPhoto {
  id: string;
  url: string;
  publicId: string;
  angle: 'frente' | 'perfil' | 'espalda';
  label: string;
  fecha: string;
  date: string;
  timestamp: number;
}

interface WorkoutHistorySet {
  numeroSerie: number;
  tipo: string;
  kg: number;
  reps: number;
  isPr: boolean;
}

interface WorkoutHistoryExercise {
  exerciseId: string;
  nombre: string;
  grupoMuscular: string;
  equipamiento: string;
  descansoSegundos: number;
  mediaUrl?: string;
  series: WorkoutHistorySet[];
}

interface WorkoutHistoryRecord {
  id: string;
  userId: string;
  rutinaId: string;
  rutinaNombre: string;
  fecha: string;
  timestamp: number;
  duracionSegundos: number;
  volumenTotalKg: number;
  seriesTotales: number;
  ejercicios: WorkoutHistoryExercise[];
}

type ActiveTab = 'evolucion' | 'entrenamientos' | 'galeria' | 'registros';
type ChartMetricKey =
  | 'pesoEstimadoKg'
  | 'masaMagraKg'
  | 'masaGrasaKg'
  | 'porcentajeMasaGrasa';

function normalizeExerciseKey(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function stripParentheses(str: string): string {
  return (str || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
}

function formatHevyDuration(duracionSegundos: number): string {
  const secs = Math.max(0, Math.floor(Number(duracionSegundos || 0)));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const remSecs = secs % 60;
  if (hrs > 0) return `${hrs}h ${mins}min`;
  if (mins > 0) return `${mins}min`;
  return `${remSecs}s`;
}

function formatHevyVolume(volumenTotalKg: number): string {
  const vol = Number(volumenTotalKg || 0);
  return vol % 1 === 0
    ? `${vol} kg`
    : `${vol.toFixed(1).replace('.', ',')} kg`;
}

function ExerciseGifAvatar({
  src,
  alt,
  size = 'small',
}: {
  src: string;
  alt: string;
  size?: 'small' | 'large';
}) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
  }, [src]);

  const containerClass =
    size === 'large'
      ? styles.hevyExerciseGifCircle
      : styles.miniHevyThumbCircle;
  const iconSize = size === 'large' ? 22 : 14;

  const cleanSrc = (src || '').trim();

  if (!cleanSrc || hasError) {
    return (
      <div className={`${containerClass} ${styles.gifFallbackCircle}`}>
        <Dumbbell size={iconSize} color="var(--fg-gold-text)" />
      </div>
    );
  }

  const isVideo =
    cleanSrc.toLowerCase().includes('.mp4') ||
    cleanSrc.toLowerCase().includes('.webm');

  return (
    <div className={containerClass}>
      {!isLoaded && (
        <div
          className={`${styles.gifSkeletonPulse} ${styles.gifFallbackCircle}`}
        >
          <Dumbbell size={iconSize} color="var(--fg-gold-text)" />
        </div>
      )}
      {isVideo ? (
        <video
          src={cleanSrc}
          className={styles.hevyExerciseGifImg}
          muted
          loop
          autoPlay
          playsInline
          onLoadedData={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          style={{ opacity: isLoaded ? 1 : 0 }}
        />
      ) : (
        <img
          src={cleanSrc}
          alt={alt}
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          className={styles.hevyExerciseGifImg}
          style={{ opacity: isLoaded ? 1 : 0 }}
        />
      )}
    </div>
  );
}

export default function ProgressPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState<any>(null);
  const [realtimeWorkouts, setRealtimeWorkouts] = useState<
    WorkoutHistoryRecord[] | null
  >(null);
  const [atlasMediaMap, setAtlasMediaMap] = useState<Record<string, string>>(
    {},
  );

  // Navegación de secciones
  const [activeTab, setActiveTab] = useState<ActiveTab>('evolucion');
  const [timePeriod, setTimePeriod] = useState<
    '1m' | '3m' | '6m' | '1y' | 'all'
  >('6m');
  const [selectedMetric, setSelectedMetric] =
    useState<ChartMetricKey>('pesoEstimadoKg');
  // KPI fijado con clic: mientras esté fijado, pasar el cursor por otros KPIs no cambia el gráfico.
  const [pinnedMetric, setPinnedMetric] = useState<ChartMetricKey | null>(null);

  // Estados de la sección de Entrenamientos
  const [workoutSearch, setWorkoutSearch] = useState('');
  const [selectedWorkoutDetail, setSelectedWorkoutDetail] =
    useState<WorkoutHistoryRecord | null>(null);

  // Comparador de fotos
  const [galleryMode, setGalleryMode] = useState<'comparar' | 'todas'>(
    'comparar',
  );
  const [selectedAngle, setSelectedAngle] = useState<
    'all' | 'frente' | 'perfil' | 'espalda'
  >('all');
  const [beforePhotoId, setBeforePhotoId] = useState<string>('');
  const [afterPhotoId, setAfterPhotoId] = useState<string>('');
  const [sliderPos, setSliderPos] = useState<number>(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState<boolean>(false);
  const compareContainerRef = useRef<HTMLDivElement | null>(null);

  // Modales
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAddRecordOpen, setIsAddRecordOpen] = useState(false);
  const [isUploadPhotoOpen, setIsUploadPhotoOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Formulario Editar Perfil
  const [profileForm, setProfileForm] = useState({
    nombre: '',
    apellido: '',
    username: '',
    biografia: '',
    estatura: '',
    objetivo: '',
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');

  // Formulario Nuevo Registro
  const [recordForm, setRecordForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    pesoEstimadoKg: '',
    porcentajeMasaGrasa: '',
    masaMagraKg: '',
    masaGrasaKg: '',
    otrosKg: '2.1',
  });

  // Formulario Subir Foto a `gallery`
  const [photoForm, setPhotoForm] = useState<{
    file: File | null;
    preview: string;
    angle: 'frente' | 'perfil' | 'espalda';
    fecha: string;
    label: string;
  }>({
    file: null,
    preview: '',
    angle: 'frente',
    fecha: new Date().toISOString().split('T')[0],
    label: 'Sesión de seguimiento',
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

  const loadAtlasMediaDictionary = async () => {
    const map: Record<string, string> = {};

    const registerItem = (id: string, nombre: string, media: string) => {
      const cleanMedia = (media || '').trim();
      if (!cleanMedia) return;
      if (id) {
        map[id] = cleanMedia;
        map[normalizeExerciseKey(id)] = cleanMedia;
      }
      if (nombre) {
        map[nombre.trim().toLowerCase()] = cleanMedia;
        map[normalizeExerciseKey(nombre)] = cleanMedia;
        map[normalizeExerciseKey(stripParentheses(nombre))] = cleanMedia;
      }
    };

    try {
      const apiExercises = await WikiMuscleApi.getAll();
      if (Array.isArray(apiExercises)) {
        apiExercises.forEach((ex: any) => {
          const media =
            ex.mediaUrl ||
            ex.gifUrl ||
            ex.imagenUrl ||
            ex.imageUrl ||
            ex.url ||
            '';
          registerItem(String(ex.id || ''), String(ex.nombre || ''), media);
        });
      }
    } catch (err) {
      console.warn('Fallback a Firestore para catálogo de ejercicios:', err);
    }

    try {
      const snap = await getDocsCached('atlasmuscular');
      snap.forEach((docSnap) => {
        const d = docSnap.data() || {};
        const media = String(
          d.mediaUrl ||
            d.gifUrl ||
            d.gif ||
            d.imagenUrl ||
            d.imageUrl ||
            d.imagen ||
            d.url ||
            d.videoUrl ||
            '',
        ).trim();
        registerItem(
          docSnap.id,
          String(d.nombre || d.name || d.titulo || ''),
          media,
        );
      });
    } catch (e) {
      console.error('Error leyendo colección atlasmuscular:', e);
    }

    setAtlasMediaMap({ ...map });
  };

  const resolveExerciseGif = (ex: WorkoutHistoryExercise): string => {
    if (ex.mediaUrl && ex.mediaUrl.trim()) return ex.mediaUrl.trim();

    const rawId = (ex.exerciseId || '').trim();
    const rawName = (ex.nombre || '').trim();
    const normId = normalizeExerciseKey(rawId);
    const normName = normalizeExerciseKey(rawName);
    const normBaseName = normalizeExerciseKey(stripParentheses(rawName));

    const direct =
      atlasMediaMap[rawId] ||
      atlasMediaMap[rawName.toLowerCase()] ||
      atlasMediaMap[normId] ||
      atlasMediaMap[normName] ||
      atlasMediaMap[normBaseName];

    if (direct) return direct;

    for (const [k, url] of Object.entries(atlasMediaMap)) {
      if (
        k.length > 4 &&
        (normName.includes(k) ||
          k.includes(normName) ||
          (normBaseName.length > 4 &&
            (normBaseName.includes(k) || k.includes(normBaseName))))
      ) {
        return url;
      }
    }

    const stopWords = new Set([
      'con',
      'de',
      'en',
      'el',
      'la',
      'los',
      'las',
      'al',
      'del',
      'o',
      'y',
      'a',
      'por',
      'para',
    ]);
    const targetWords = normBaseName
      .split('_')
      .filter((w) => w.length > 2 && !stopWords.has(w));

    if (targetWords.length > 0) {
      let bestUrl = '';
      let bestScore = 0;

      for (const [k, url] of Object.entries(atlasMediaMap)) {
        const keyWords = k
          .split('_')
          .filter((w) => w.length > 2 && !stopWords.has(w));
        if (keyWords.length === 0) continue;

        const matches = targetWords.filter((w) => keyWords.includes(w)).length;
        const score = matches / Math.max(targetWords.length, keyWords.length);

        if (matches >= 1 && score > bestScore) {
          bestScore = score;
          bestUrl = url;
        }
      }

      if (bestScore >= 0.45 && bestUrl) {
        return bestUrl;
      }
    }

    return '';
  };

  const fetchProgressData = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/progress`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUserData(data);

        setProfileForm({
          nombre: data.profile?.nombre || '',
          apellido: data.profile?.apellido || '',
          username: data.profile?.username || '',
          biografia:
            data.profile?.biografia || 'Mi espacio de seguimiento personal',
          estatura: data.profile?.estatura ? String(data.profile.estatura) : '',
          objetivo: data.profile?.objetivo || 'Transformación física',
        });
        setAvatarPreview(data.profile?.photoUrl || '');

        if (Array.isArray(data.gallery) && data.gallery.length > 0) {
          setAfterPhotoId(data.gallery[0].id);
          setBeforePhotoId(data.gallery[data.gallery.length - 1].id);
        }
      }
    } catch (err) {
      console.error(err);
      showToast('Error al cargar tus datos de progreso', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Listener en tiempo real apuntando directamente a la colección `workoutHistory`
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }
      await Promise.all([loadAtlasMediaDictionary(), fetchProgressData()]);

      try {
        const workoutsQuery = query(
          collection(db, 'workoutHistory'),
          where('userId', '==', user.uid),
        );

        unsubscribeSnapshot = onSnapshot(workoutsQuery, (snap) => {
          const parsed: WorkoutHistoryRecord[] = snap.docs
            .map((docSnap) => {
              const item = docSnap.data() || {};
              const ejercicios: WorkoutHistoryExercise[] = (
                Array.isArray(item.ejercicios) ? item.ejercicios : []
              ).map((ex: any) => ({
                exerciseId: String(ex?.exerciseId || ''),
                nombre: String(ex?.nombre || 'Ejercicio'),
                grupoMuscular: String(ex?.grupoMuscular || 'general'),
                equipamiento: String(ex?.equipamiento || 'General'),
                descansoSegundos: Number(ex?.descansoSegundos ?? 60),
                mediaUrl: String(
                  ex?.mediaUrl || ex?.gifUrl || ex?.imagenUrl || '',
                ),
                series: (Array.isArray(ex?.series) ? ex.series : []).map(
                  (s: any, idx: number) => ({
                    numeroSerie: Number(s?.numeroSerie ?? idx + 1),
                    tipo: String(s?.tipo || 'efectiva'),
                    kg: Number(s?.kg ?? 0),
                    reps: Number(s?.reps ?? 0),
                    isPr: Boolean(s?.isPr),
                  }),
                ),
              }));

              const createdAtMs =
                typeof item.createdAt?.toMillis === 'function'
                  ? item.createdAt.toMillis()
                  : item.createdAt?.seconds
                  ? item.createdAt.seconds * 1000
                  : 0;

              const effectiveTimestamp = Number(
                item.timestamp || createdAtMs || Date.now(),
              );

              const defaultFecha =
                createdAtMs > 0
                  ? new Date(createdAtMs).toLocaleDateString('es-CL', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Sesión completada';

              const calculatedVolume = ejercicios.reduce(
                (acc, ex) =>
                  acc +
                  ex.series.reduce(
                    (sAcc, s) => sAcc + Number(s.kg || 0) * Number(s.reps || 0),
                    0,
                  ),
                0,
              );

              const rawVol = Number(item.volumenTotalKg || 0);

              return {
                id: String(item.id || docSnap.id),
                userId: String(item.userId || user.uid),
                rutinaId: String(item.rutinaId || ''),
                rutinaNombre: String(item.rutinaNombre || 'Entrenamiento'),
                fecha: String(item.fecha || defaultFecha),
                timestamp: effectiveTimestamp,
                duracionSegundos: Number(item.duracionSegundos || 0),
                volumenTotalKg: Number(
                  (rawVol > 0 ? rawVol : calculatedVolume).toFixed(1),
                ),
                seriesTotales: Number(
                  item.seriesTotales ||
                    ejercicios.reduce((a, e) => a + e.series.length, 0),
                ),
                ejercicios,
              };
            })
            .sort((a, b) => b.timestamp - a.timestamp);

          setRealtimeWorkouts(parsed);
        });
      } catch (e) {
        console.error('Error escuchando la colección workoutHistory en vivo:', e);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    const peso = parseFloat(recordForm.pesoEstimadoKg);
    const pct = parseFloat(recordForm.porcentajeMasaGrasa);
    const otros = parseFloat(recordForm.otrosKg) || 2.1;

    if (!isNaN(peso) && peso > 0 && !isNaN(pct) && pct >= 0 && pct < 100) {
      const grasaKg = Number(((peso * pct) / 100).toFixed(2));
      const magraKg = Number(Math.max(0, peso - grasaKg - otros).toFixed(1));
      setRecordForm((prev) => ({
        ...prev,
        masaGrasaKg: String(grasaKg),
        masaMagraKg: String(magraKg),
      }));
    }
  }, [
    recordForm.pesoEstimadoKg,
    recordForm.porcentajeMasaGrasa,
    recordForm.otrosKg,
  ]);

  const workoutHistoryList = useMemo<WorkoutHistoryRecord[]>(() => {
    const backendList: WorkoutHistoryRecord[] = Array.isArray(
      userData?.workoutHistory,
    )
      ? userData.workoutHistory
      : [];

    if (realtimeWorkouts === null) return backendList;

    const backendMediaById = new Map<string, string>();
    backendList.forEach((w) => {
      (w.ejercicios || []).forEach((ex) => {
        if (ex.mediaUrl) {
          backendMediaById.set(normalizeExerciseKey(ex.nombre), ex.mediaUrl);
        }
      });
    });

    return realtimeWorkouts.map((w) => ({
      ...w,
      ejercicios: (w.ejercicios || []).map((ex) => ({
        ...ex,
        mediaUrl:
          ex.mediaUrl ||
          backendMediaById.get(normalizeExerciseKey(ex.nombre)) ||
          '',
      })),
    }));
  }, [realtimeWorkouts, userData]);

  const filteredWorkouts = useMemo<WorkoutHistoryRecord[]>(() => {
    const q = workoutSearch.trim().toLowerCase();
    if (!q) return workoutHistoryList;
    return workoutHistoryList.filter((w) => {
      const matchRoutine = (w.rutinaNombre || '').toLowerCase().includes(q);
      const matchDate = (w.fecha || '').toLowerCase().includes(q);
      const matchExercise = (w.ejercicios || []).some(
        (ex) =>
          (ex.nombre || '').toLowerCase().includes(q) ||
          (ex.grupoMuscular || '').toLowerCase().includes(q),
      );
      return matchRoutine || matchDate || matchExercise;
    });
  }, [workoutHistoryList, workoutSearch]);

  const workoutSummaryStats = useMemo(() => {
    const totalSessions = workoutHistoryList.length;
    const totalVolume = workoutHistoryList.reduce(
      (acc, w) => acc + Number(w.volumenTotalKg || 0),
      0,
    );
    const totalSets = workoutHistoryList.reduce(
      (acc, w) => acc + Number(w.seriesTotales || 0),
      0,
    );
    const totalPrs = workoutHistoryList.reduce(
      (acc, w) =>
        acc +
        (w.ejercicios || []).reduce(
          (eAcc, ex) =>
            eAcc + (ex.series || []).filter((s) => Boolean(s.isPr)).length,
          0,
        ),
      0,
    );
    return { totalSessions, totalVolume, totalSets, totalPrs };
  }, [workoutHistoryList]);

  const filteredRecords = useMemo<ProgressRecord[]>(() => {
    const all: ProgressRecord[] = userData?.records || [];
    if (all.length === 0) return [];
    if (timePeriod === 'all') return all;

    const now = Date.now();
    const daysMap = { '1m': 31, '3m': 93, '6m': 185, '1y': 366 };
    const cutoff = now - daysMap[timePeriod] * 24 * 60 * 60 * 1000;

    const filtered = all.filter((r) => r.timestamp >= cutoff);
    return filtered.length > 0 ? filtered : all;
  }, [userData, timePeriod]);

  const chronologicalRecords = useMemo<ProgressRecord[]>(() => {
    return [...filteredRecords].sort((a, b) => a.timestamp - b.timestamp);
  }, [filteredRecords]);

  const filteredGallery = useMemo<GalleryPhoto[]>(() => {
    const list: GalleryPhoto[] = userData?.gallery || [];
    if (selectedAngle === 'all') return list;
    return list.filter((p) => (p.angle || 'frente') === selectedAngle);
  }, [userData, selectedAngle]);

  const beforePhoto = useMemo(() => {
    return (
      filteredGallery.find((p) => p.id === beforePhotoId) ||
      filteredGallery[filteredGallery.length - 1] ||
      null
    );
  }, [filteredGallery, beforePhotoId]);

  const afterPhoto = useMemo(() => {
    return (
      filteredGallery.find((p) => p.id === afterPhotoId) ||
      filteredGallery[0] ||
      null
    );
  }, [filteredGallery, afterPhotoId]);

  const handleSliderMove = (clientX: number) => {
    if (!compareContainerRef.current) return;
    const rect = compareContainerRef.current.getBoundingClientRect();
    const offsetX = clientX - rect.left;
    const pct = Math.max(2, Math.min(98, (offsetX / rect.width) * 100));
    setSliderPos(pct);
  };

  useEffect(() => {
    const handleMouseUp = () => setIsDraggingSlider(false);
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingSlider) handleSliderMove(e.clientX);
    };
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [isDraggingSlider]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setSubmitting(true);

    try {
      const token = await auth.currentUser.getIdToken();

      if (avatarFile) {
        const fd = new FormData();
        fd.append('file', avatarFile);
        const avRes = await apiFetch(`${API_URL}/progress/avatar`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        if (!avRes.ok) throw new Error('Error subiendo foto de perfil');
      }

      const res = await apiFetch(`${API_URL}/progress/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nombre: profileForm.nombre,
          apellido: profileForm.apellido,
          username: profileForm.username,
          biografia: profileForm.biografia,
          estatura: Number(profileForm.estatura || 0),
          objetivo: profileForm.objetivo,
        }),
      });

      if (!res.ok) throw new Error('Error actualizando perfil');

      showToast('Perfil actualizado con éxito', 'success');
      setIsEditProfileOpen(false);
      setAvatarFile(null);
      await fetchProgressData();
    } catch (err) {
      console.error(err);
      showToast('No se pudo actualizar el perfil', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setSubmitting(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const [yyyy, mm, dd] = recordForm.fecha.split('-');
      const formattedShortDate = `${dd}/${mm}/${yyyy.slice(-2)}`;

      const res = await apiFetch(`${API_URL}/progress/record`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fecha: formattedShortDate,
          pesoEstimadoKg: Number(recordForm.pesoEstimadoKg),
          porcentajeMasaGrasa: Number(recordForm.porcentajeMasaGrasa),
          masaMagraKg: Number(recordForm.masaMagraKg),
          masaGrasaKg: Number(recordForm.masaGrasaKg),
          otrosKg: Number(recordForm.otrosKg || 2.1),
        }),
      });

      if (!res.ok) throw new Error('Error guardando registro');

      showToast('Registro corporal añadido a tu historial', 'success');
      setIsAddRecordOpen(false);
      setRecordForm({
        fecha: new Date().toISOString().split('T')[0],
        pesoEstimadoKg: '',
        porcentajeMasaGrasa: '',
        masaMagraKg: '',
        masaGrasaKg: '',
        otrosKg: '2.1',
      });
      await fetchProgressData();
    } catch {
      showToast('Verifica los datos del registro', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/progress/record/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast('Registro eliminado', 'success');
        await fetchProgressData();
      }
    } catch {
      showToast('Error al eliminar registro', 'error');
    }
  };

  const handleUploadGalleryPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoForm.file || !auth.currentUser) return;
    setSubmitting(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const fd = new FormData();
      fd.append('file', photoForm.file);
      fd.append('angle', photoForm.angle);
      fd.append('fecha', photoForm.fecha);
      fd.append('label', photoForm.label);

      const res = await apiFetch(`${API_URL}/progress/gallery`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      if (!res.ok) throw new Error('Error subiendo foto a Cloudinary');

      showToast('Foto guardada en tu galería de sesiones', 'success');
      setIsUploadPhotoOpen(false);
      setPhotoForm({
        file: null,
        preview: '',
        angle: 'frente',
        fecha: new Date().toISOString().split('T')[0],
        label: 'Sesión de seguimiento',
      });
      await fetchProgressData();
    } catch {
      showToast('Error al subir la foto a Cloudinary', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/progress/gallery/${photoId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast('Fotografía eliminada de la galería', 'success');
        await fetchProgressData();
      }
    } catch {
      showToast('No se pudo eliminar la fotografía', 'error');
    }
  };

  // Interacción de las tarjetas KPI con el gráfico:
  // - hover: el gráfico muestra esa métrica (si no hay ninguna fijada)
  // - clic: fija la métrica; otro clic en la misma la desfija
  const kpiInteraction = (key: ChartMetricKey) => ({
    onMouseEnter: () => {
      if (!pinnedMetric) setSelectedMetric(key);
    },
    onClick: () => {
      if (pinnedMetric === key) {
        setPinnedMetric(null);
      } else {
        setPinnedMetric(key);
        setSelectedMetric(key);
      }
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (pinnedMetric === key) {
          setPinnedMetric(null);
        } else {
          setPinnedMetric(key);
          setSelectedMetric(key);
        }
      }
    },
    role: 'button' as const,
    tabIndex: 0,
    'aria-pressed': pinnedMetric === key,
    title:
      pinnedMetric === key
        ? 'Fijado en el gráfico. Haz clic para soltar.'
        : 'Haz clic para fijar esta métrica en el gráfico',
  });

  const renderKpiCornerIcon = (key: ChartMetricKey) =>
    pinnedMetric === key ? (
      <span className={styles.kpiPinBadge}>
        <Pin size={12} /> Fijado
      </span>
    ) : (
      <ArrowUpRight size={15} />
    );

  const renderSparkline = (key: ChartMetricKey, isHighlighted: boolean) => {
    const pts = chronologicalRecords.map((r) => Number(r[key] || 0));
    if (pts.length < 2) {
      return (
        <svg width="88" height="32" viewBox="0 0 88 32">
          <line
            x1="4"
            y1="16"
            x2="84"
            y2="16"
            stroke={isHighlighted ? 'var(--fg-gold-text)' : 'var(--fg-text-dim)'}
            strokeWidth="2"
            strokeDasharray="4 4"
          />
        </svg>
      );
    }
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const range = max - min || 1;
    const coords = pts
      .map((val, idx) => {
        const x = 4 + (idx / (pts.length - 1)) * 80;
        const y = 26 - ((val - min) / range) * 20;
        return `${x},${y}`;
      })
      .join(' ');

    return (
      <svg width="88" height="32" viewBox="0 0 88 32">
        <polyline
          fill="none"
          stroke={isHighlighted ? 'var(--fg-gold-text)' : 'var(--fg-text-muted)'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords}
        />
      </svg>
    );
  };

  const formatDelta = (val: number, unit: string) => {
    const num = Number(val || 0);
    const sign = num > 0 ? '+' : '';
    return `${sign}${num.toFixed(1).replace('.', ',')} ${unit}`;
  };

  const profile = userData?.profile || {};
  const kpis = userData?.kpis || {};

  const renderWorkoutCard = (workout: WorkoutHistoryRecord) => {
    const prCount = (workout.ejercicios || []).reduce(
      (acc, ex) =>
        acc + (ex.series || []).filter((s) => Boolean(s.isPr)).length,
      0,
    );

    return (
      <article
        key={workout.id}
        className={styles.workoutCard}
        onClick={() => setSelectedWorkoutDetail(workout)}
      >
        <div className={styles.workoutCardTop}>
          <div className={styles.workoutTitleWrap}>
            <span className={styles.workoutDateChip}>
              <Calendar size={12} /> {workout.fecha}
            </span>
            <h4 className={styles.workoutRoutineName}>
              {workout.rutinaNombre || 'Entrenamiento'}
            </h4>
          </div>

          {prCount > 0 && (
            <span className={styles.prBadge}>
              <Award size={13} /> {prCount}
            </span>
          )}
        </div>

        <div className={styles.workoutMetricsStrip}>
          <div className={styles.workoutMetricBox}>
            <span>Duración</span>
            <strong>{formatHevyDuration(workout.duracionSegundos)}</strong>
          </div>
          <div className={styles.workoutMetricBox}>
            <span>Volumen</span>
            <strong>{formatHevyVolume(workout.volumenTotalKg)}</strong>
          </div>
          <div className={styles.workoutMetricBox}>
            <span>Récords</span>
            <strong className={styles.hevyRecordInline}>
              <Award size={14} color="var(--fg-gold-text)" /> {prCount}
            </strong>
          </div>
        </div>

        <div className={styles.workoutExercisesPreview}>
          {(workout.ejercicios || []).slice(0, 3).map((ex, idx) => {
            const gifUrl = resolveExerciseGif(ex);
            return (
              <div key={idx} className={styles.workoutExercisePreviewRow}>
                <div className={styles.previewExLeft}>
                  <ExerciseGifAvatar
                    src={gifUrl}
                    alt={ex.nombre}
                    size="small"
                  />
                  <span className={styles.workoutExName}>
                    {ex.series?.length || 0} series · {ex.nombre}
                  </span>
                </div>
              </div>
            );
          })}
          {(workout.ejercicios?.length || 0) > 3 && (
            <span className={styles.moreExercisesHint}>
              Ver {workout.ejercicios.length - 3} ejercicios más...
            </span>
          )}
        </div>

        <div className={styles.workoutCardFooter}>
          <span>Ver desglose completo</span>
          <ArrowUpRight size={15} />
        </div>
      </article>
    );
  };

  if (loading) {
    return (
      <ProgresoSkeleton />
    );
  }

  const metricLabels: Record<ChartMetricKey, { title: string; unit: string }> =
    {
      pesoEstimadoKg: { title: 'Peso (kg)', unit: 'kg' },
      masaMagraKg: { title: 'Masa Magra (kg)', unit: 'kg' },
      masaGrasaKg: { title: 'Masa Grasa (kg)', unit: 'kg' },
      porcentajeMasaGrasa: { title: 'Porcentaje de Grasa (%)', unit: '%' },
    };

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={async () => auth.signOut()} />

      <div className={`${styles.mainContainer} fg-page-enter`}>
        {/* 1. TOP BAR EDITORIAL */}
        <header className={styles.editorialTopHeader}>
          <div>
            <h1 className={styles.editorialTitle}>
              Tu progreso, en perspectiva.
            </h1>
            <p className={styles.editorialSubtitle}>
              Cada registro cuenta. Observa tu evolución y compara tus cambios.
            </p>
          </div>
          <button
            type="button"
            className={styles.primaryGoldBtn}
            data-tour="progreso-registro"
            onClick={() => setIsAddRecordOpen(true)}
          >
            <Plus size={18} /> Añadir registro
          </button>
        </header>

        {/* 2. TARJETA DE PERFIL SOFISTICADA */}
        <section className={styles.sophisticatedProfileCard} data-tour="progreso-perfil">
          <div className={styles.profileCardLeft}>
            <div className={styles.avatarContainer}>
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.nombreCompleto}
                  className={styles.avatarImg}
                />
              ) : (
                <div className={styles.avatarFallback}>
                  <UserIcon size={38} color="var(--fg-gold-text)" />
                </div>
              )}
              <button
                type="button"
                className={styles.avatarQuickEdit}
                onClick={() => setIsEditProfileOpen(true)}
                title="Cambiar foto de perfil"
              >
                <Camera size={14} />
              </button>
            </div>

            <div className={styles.profileIdentity}>
              <div className={styles.nameRow}>
                <h2 className={styles.fullNameText}>
                  {profile.nombre} {profile.apellido}
                </h2>
                {profile.username && (
                  <span className={styles.usernameBadge}>
                    @{profile.username}
                  </span>
                )}
                <span className={styles.objectivePill}>{profile.objetivo}</span>
              </div>

              <p className={styles.bioDescription}>{profile.biografia}</p>

              <div className={styles.profileMetaRow}>
                <span>
                  <Ruler size={13} />{' '}
                  {profile.estatura
                    ? `${profile.estatura} cm de altura`
                    : 'Altura sin definir'}
                </span>
                <span className={styles.metaDot}>·</span>
                <span>Dato actual del perfil</span>
                {profile.sucursal && (
                  <>
                    <span className={styles.metaDot}>·</span>
                    <span>
                      <MapPin size={13} /> {profile.sucursal.nombre}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className={styles.profileCardRight}>
            <button
              type="button"
              className={styles.editProfileBtn}
              onClick={() => setIsEditProfileOpen(true)}
            >
              <Pencil size={15} /> Editar perfil
            </button>
            <span className={styles.privateProfileNote}>
              <Lock size={12} /> Perfil privado
            </span>
          </div>
        </section>

        {/* 3. NAVEGACIÓN DE SECCIONES */}
        <nav className={styles.tabsNavigation} data-tour="progreso-tabs">
          <button
            type="button"
            className={`${styles.tabButton} ${
              activeTab === 'evolucion' ? styles.tabActive : ''
            }`}
            onClick={() => setActiveTab('evolucion')}
          >
            Evolución corporal
          </button>
          <button
            type="button"
            className={`${styles.tabButton} ${
              activeTab === 'entrenamientos' ? styles.tabActive : ''
            }`}
            onClick={() => setActiveTab('entrenamientos')}
          >
            Entrenamientos ({workoutHistoryList.length})
          </button>
          <button
            type="button"
            className={`${styles.tabButton} ${
              activeTab === 'galeria' ? styles.tabActive : ''
            }`}
            onClick={() => setActiveTab('galeria')}
          >
            Galería de progreso ({userData?.gallery?.length || 0})
          </button>
          <button
            type="button"
            className={`${styles.tabButton} ${
              activeTab === 'registros' ? styles.tabActive : ''
            }`}
            onClick={() => setActiveTab('registros')}
          >
            Registros ({userData?.records?.length || 0})
          </button>
        </nav>

        {/* SECCIÓN A: EVOLUCIÓN CORPORAL */}
        {activeTab === 'evolucion' && (
          <div className={styles.sectionBlock}>
            {/* CUADRÍCULA DE ENTRENAMIENTOS SOBRE LOS KPIS */}
            <div className={styles.workoutsPreviewAboveKpis}>
              <div className={styles.sectionHeaderBar}>
                <div className={styles.sectionTitleGroup}>
                  <Dumbbell size={20} color="var(--fg-gold-text)" />
                  <h2>Entrenamientos recientes</h2>
                  <span className={styles.goldTagBadge}>
                    {workoutHistoryList.length} sesiones registradas
                  </span>
                </div>

                <button
                  type="button"
                  className={styles.seeMoreWorkoutsBtn}
                  onClick={() => setActiveTab('entrenamientos')}
                >
                  <span>Ver más</span>
                  <ArrowRight size={15} />
                </button>
              </div>

              {workoutHistoryList.length > 0 ? (
                <div className={styles.workoutsPreviewGrid}>
                  {workoutHistoryList
                    .slice(0, 3)
                    .map((workout) => renderWorkoutCard(workout))}
                </div>
              ) : (
                <div className={styles.emptyWorkoutsBanner}>
                  <Dumbbell size={24} color="var(--fg-gold-text)" />
                  <div>
                    <strong>
                      Aún no tienes entrenamientos finalizados en tu historial
                    </strong>
                    <p>
                      Completa una sesión desde la pestaña Rutinas o desde la
                      App móvil FrameGym para ver tu desglose estilo Hevy.
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.secondaryGoldBtn}
                    onClick={() => router.push('/rutinas')}
                  >
                    Ir a Rutinas <ArrowRight size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className={styles.sectionHeaderBar}>
              <div className={styles.sectionTitleGroup}>
                <h2>Evolución corporal</h2>
                <span className={styles.goldTagBadge}>
                  {chronologicalRecords.length > 0
                    ? `${chronologicalRecords.length} registros activos`
                    : 'Perfil inicial'}
                </span>
              </div>

              <div className={styles.periodSpinnerWrap}>
                <FancySelect
                  size="sm"
                  align="right"
                  menuMinWidth={200}
                  ariaLabel="Periodo de los indicadores"
                  icon={<Calendar size={14} />}
                  value={timePeriod}
                  onChange={(v) => setTimePeriod(v as typeof timePeriod)}
                  options={[
                    { value: '1m', label: 'Último mes' },
                    { value: '3m', label: 'Últimos 3 meses' },
                    { value: '6m', label: 'Últimos 6 meses' },
                    { value: '1y', label: 'Último año' },
                    { value: 'all', label: 'Todo el historial' },
                  ]}
                />
              </div>
            </div>

            {/* 4 TARJETAS KPI */}
            <div className={styles.kpiCardsGrid}>
              <div
                className={`${styles.kpiCard} ${
                  selectedMetric === 'masaMagraKg'
                    ? styles.kpiCardHighlighted
                    : ''
                } ${pinnedMetric === 'masaMagraKg' ? styles.kpiCardPinned : ''}`}
                {...kpiInteraction('masaMagraKg')}
              >
                <div className={styles.kpiCardTop}>
                  <span>Masa Magra</span>
                  {renderKpiCornerIcon('masaMagraKg')}
                </div>
                <div className={styles.kpiValueBig}>
                  {Number(kpis.masaMagraKg || 0)
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  <small>kg</small>
                </div>
                <div className={styles.kpiCardBottom}>
                  <div>
                    <strong className={styles.kpiDeltaText}>
                      {formatDelta(kpis.deltas?.masaMagra, 'kg')}
                    </strong>
                    <span className={styles.kpiVsLabel}>
                      vs. inicio del periodo
                    </span>
                    <small className={styles.kpiFootLabel}>
                      Estimación actual¹
                    </small>
                  </div>
                  {renderSparkline(
                    'masaMagraKg',
                    selectedMetric === 'masaMagraKg',
                  )}
                </div>
              </div>

              <div
                className={`${styles.kpiCard} ${
                  selectedMetric === 'masaGrasaKg'
                    ? styles.kpiCardHighlighted
                    : ''
                } ${pinnedMetric === 'masaGrasaKg' ? styles.kpiCardPinned : ''}`}
                {...kpiInteraction('masaGrasaKg')}
              >
                <div className={styles.kpiCardTop}>
                  <span>Masa Grasa</span>
                  {renderKpiCornerIcon('masaGrasaKg')}
                </div>
                <div className={styles.kpiValueBig}>
                  {Number(kpis.masaGrasaKg || 0)
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  <small>kg</small>
                </div>
                <div className={styles.kpiCardBottom}>
                  <div>
                    <strong className={styles.kpiDeltaText}>
                      {formatDelta(kpis.deltas?.masaGrasa, 'kg')}
                    </strong>
                    <span className={styles.kpiVsLabel}>
                      vs. inicio del periodo
                    </span>
                    <small className={styles.kpiFootLabel}>
                      Estimación actual¹
                    </small>
                  </div>
                  {renderSparkline(
                    'masaGrasaKg',
                    selectedMetric === 'masaGrasaKg',
                  )}
                </div>
              </div>

              <div
                className={`${styles.kpiCard} ${
                  selectedMetric === 'pesoEstimadoKg'
                    ? styles.kpiCardHighlighted
                    : ''
                } ${pinnedMetric === 'pesoEstimadoKg' ? styles.kpiCardPinned : ''}`}
                {...kpiInteraction('pesoEstimadoKg')}
              >
                <div className={styles.kpiCardTop}>
                  <span>Peso</span>
                  {renderKpiCornerIcon('pesoEstimadoKg')}
                </div>
                <div className={styles.kpiValueBig}>
                  {Number(kpis.pesoEstimadoKg || 0)
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  <small>kg</small>
                </div>
                <div className={styles.kpiCardBottom}>
                  <div>
                    <strong className={styles.kpiDeltaText}>
                      {formatDelta(kpis.deltas?.peso, 'kg')}
                    </strong>
                    <span className={styles.kpiVsLabel}>
                      vs. inicio del periodo
                    </span>
                    <small className={styles.kpiFootLabel}>
                      Otros (balance): {Number(kpis.otrosKg ?? 2.1).toFixed(1)}{' '}
                      kg
                    </small>
                  </div>
                  {renderSparkline(
                    'pesoEstimadoKg',
                    selectedMetric === 'pesoEstimadoKg',
                  )}
                </div>
              </div>

              <div
                className={`${styles.kpiCard} ${
                  selectedMetric === 'porcentajeMasaGrasa'
                    ? styles.kpiCardHighlighted
                    : ''
                } ${pinnedMetric === 'porcentajeMasaGrasa' ? styles.kpiCardPinned : ''}`}
                {...kpiInteraction('porcentajeMasaGrasa')}
              >
                <div className={styles.kpiCardTop}>
                  <span>Porcentaje de grasa</span>
                  {renderKpiCornerIcon('porcentajeMasaGrasa')}
                </div>
                <div className={styles.kpiValueBig}>
                  {Number(kpis.porcentajeMasaGrasa || 0)
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  <small>%</small>
                </div>
                <div className={styles.kpiCardBottom}>
                  <div>
                    <strong className={styles.kpiDeltaText}>
                      {formatDelta(kpis.deltas?.porcentajeGrasa, 'pp')}
                    </strong>
                    <span className={styles.kpiVsLabel}>
                      vs. inicio del periodo
                    </span>
                    <small className={styles.kpiFootLabel}>
                      Actual · referencia
                    </small>
                  </div>
                  {renderSparkline(
                    'porcentajeMasaGrasa',
                    selectedMetric === 'porcentajeMasaGrasa',
                  )}
                </div>
              </div>
            </div>

            <p className={styles.kpiFootnote}>
              Peso y % de grasa: valores registrados en la colección{' '}
              <strong>progress</strong>. ¹ Masa magra, masa grasa y balance
              residual (<strong>otrosKg</strong>) calculados a partir de tu
              composición corporal.
            </p>

            {/* GRÁFICO HISTÓRICO + ÚLTIMOS REGISTROS */}
            <div className={styles.chartAndRecordsGrid}>
              <div className={styles.chartPanelCard}>
                <div className={styles.chartCardHeader}>
                  <div>
                    <h3>Evolución del peso y composición</h3>
                    <span>
                      {chronologicalRecords.length} registros en el periodo
                      seleccionado
                    </span>
                  </div>

                  <FancySelect
                    size="sm"
                    align="right"
                    menuMinWidth={220}
                    className={styles.metricFancySelect}
                    ariaLabel="Métrica del gráfico"
                    icon={<span className={styles.metricDot} />}
                    value={selectedMetric}
                    onChange={(v) => {
                      const key = v as ChartMetricKey;
                      setSelectedMetric(key);
                      if (pinnedMetric) setPinnedMetric(key);
                    }}
                    options={(
                      Object.keys(metricLabels) as ChartMetricKey[]
                    ).map((k) => ({
                      value: k,
                      label: metricLabels[k].title,
                      text: metricLabels[k].title,
                    }))}
                  />
                </div>

                <div className={styles.barChartWrapper}>
                  {chronologicalRecords.length > 0 ? (
                    <MetricBarChart
                      metricKey={selectedMetric}
                      metricTitle={metricLabels[selectedMetric].title}
                      unit={metricLabels[selectedMetric].unit}
                      data={chronologicalRecords.map((r) => ({
                        id: r.id,
                        fecha: r.fecha,
                        value: Number(r[selectedMetric] || 0),
                      }))}
                    />
                  ) : (
                    <div className={styles.emptyChartState}>
                      <p>Aún no tienes registros en la colección progress.</p>
                      <button
                        type="button"
                        className={styles.primaryGoldBtn}
                        onClick={() => setIsAddRecordOpen(true)}
                      >
                        <Plus size={16} /> Crear primer registro
                      </button>
                    </div>
                  )}
                </div>

                <div className={styles.chartFooterHint}>
                  <Info size={13} />
                  <span>
                    {pinnedMetric
                      ? `${metricLabels[pinnedMetric].title} está fijado. Haz clic de nuevo en su tarjeta para soltarlo.`
                      : 'Pasa el cursor por los KPIs para cambiar el gráfico, haz clic en uno para fijarlo y pasa el cursor por las barras para ver cada registro.'}
                  </span>
                </div>
              </div>

              <div className={styles.recentRecordsCard}>
                <div className={styles.recentRecordsHeader}>
                  <h3>Últimos registros</h3>
                  <span className={styles.goldTagBadge}>Historial</span>
                </div>

                <div className={styles.recordsMiniTableHead}>
                  <span>FECHA</span>
                  <span style={{ textAlign: 'right' }}>PESO / kg</span>
                  <span style={{ textAlign: 'right' }}>GRASA / %</span>
                </div>

                <div className={styles.recordsMiniList}>
                  {filteredRecords.slice(0, 6).map((rec, idx) => (
                    <div key={rec.id} className={styles.recordsMiniRow}>
                      <span className={styles.recDateText}>{rec.fecha}</span>
                      <strong
                        className={
                          idx === 0
                            ? styles.recWeightHighlight
                            : styles.recWeightNormal
                        }
                      >
                        {rec.pesoEstimadoKg.toFixed(1).replace('.', ',')}
                      </strong>
                      <span className={styles.recFatText}>
                        {rec.porcentajeMasaGrasa.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                  ))}

                  {filteredRecords.length === 0 && (
                    <p className={styles.emptyMiniText}>
                      Sin registros guardados.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className={styles.viewAllRecordsLink}
                  onClick={() => setActiveTab('registros')}
                >
                  <span>Ver todos los registros</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SECCIÓN ENTRENAMIENTOS */}
        {activeTab === 'entrenamientos' && (
          <section className={styles.sectionBlock}>
            <div className={styles.sectionHeaderBar}>
              <div>
                <div className={styles.sectionTitleGroup}>
                  <Dumbbell size={22} color="var(--fg-gold-text)" />
                  <h2>Historial de Entrenamientos</h2>
                  <span className={styles.goldTagBadge}>
                    {workoutHistoryList.length} sesiones completadas
                  </span>
                </div>
                <p
                  className={styles.editorialSubtitle}
                  style={{ marginTop: 4 }}
                >
                  Haz clic en cualquier sesión para abrir su desglose completo
                  con GIFs de cada ejercicio, series y medallas de récord.
                </p>
              </div>

              <div className={styles.workoutSearchBox}>
                <Search size={15} color="var(--fg-gold-text)" />
                <input
                  type="text"
                  placeholder="Buscar por rutina, ejercicio o músculo..."
                  value={workoutSearch}
                  onChange={(e) => setWorkoutSearch(e.target.value)}
                />
                {workoutSearch && (
                  <button
                    type="button"
                    onClick={() => setWorkoutSearch('')}
                    className={styles.clearWorkoutSearchBtn}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className={styles.kpiCardsGrid}>
              <div className={styles.kpiCard}>
                <div className={styles.kpiCardTop}>
                  <span>Sesiones Completadas</span>
                  <Dumbbell size={15} color="var(--fg-gold-text)" />
                </div>
                <div className={styles.kpiValueBig}>
                  {workoutSummaryStats.totalSessions} <small>entrenos</small>
                </div>
                <small className={styles.kpiFootLabel}>
                  Extraído de la colección workoutHistory
                </small>
              </div>

              <div className={styles.kpiCard}>
                <div className={styles.kpiCardTop}>
                  <span>Volumen Total Movilizado</span>
                  <Flame size={15} color="var(--fg-gold-text)" />
                </div>
                <div className={styles.kpiValueBig}>
                  {Math.round(workoutSummaryStats.totalVolume).toLocaleString(
                    'es-CL',
                  )}{' '}
                  <small>kg</small>
                </div>
                <small className={styles.kpiFootLabel}>
                  Suma acumulada de peso × repeticiones
                </small>
              </div>

              <div className={styles.kpiCard}>
                <div className={styles.kpiCardTop}>
                  <span>Series Efectivas Totales</span>
                  <Layers size={15} color="var(--fg-gold-text)" />
                </div>
                <div className={styles.kpiValueBig}>
                  {workoutSummaryStats.totalSets} <small>series</small>
                </div>
                <small className={styles.kpiFootLabel}>
                  Trabajo acumulado por grupo muscular
                </small>
              </div>

              <div className={styles.kpiCard}>
                <div className={styles.kpiCardTop}>
                  <span>Récords Personales (PR)</span>
                  <Trophy size={15} color="var(--fg-gold-text)" />
                </div>
                <div className={styles.kpiValueBig}>
                  {workoutSummaryStats.totalPrs} <small>récords</small>
                </div>
                <small className={styles.kpiFootLabel}>
                  Medallas de récord desbloqueadas
                </small>
              </div>
            </div>

            {filteredWorkouts.length > 0 ? (
              <div className={styles.workoutsFullGrid}>
                {filteredWorkouts.map((workout) => renderWorkoutCard(workout))}
              </div>
            ) : (
              <div className={styles.emptyGalleryBox}>
                <Dumbbell size={38} color="var(--fg-gold-text)" />
                <p>
                  {workoutSearch
                    ? 'No se encontraron entrenamientos con ese criterio de búsqueda.'
                    : 'Todavía no tienes entrenamientos guardados en la colección workoutHistory.'}
                </p>
              </div>
            )}
          </section>
        )}

        {/* SECCIÓN B: COMPARADOR ANTES / DESPUÉS Y GALERÍA CLOUDINARY */}
        {(activeTab === 'evolucion' || activeTab === 'galeria') && (
          <section className={styles.comparisonSection}>
            <div className={styles.sectionHeaderBar}>
              <div>
                <h2 className={styles.comparisonTitle}>
                  Tu cambio, más allá de los números.
                </h2>
                <p className={styles.editorialSubtitle}>
                  Organiza tus fotos por fecha y compara una misma perspectiva
                  con el deslizador.
                </p>
              </div>

              <button
                type="button"
                className={styles.primaryGoldBtn}
                onClick={() => setIsUploadPhotoOpen(true)}
              >
                <Camera size={17} /> Subir fotos
              </button>
            </div>

            <div className={styles.galleryContainerCard}>
              <div className={styles.galleryTopControls}>
                <div className={styles.modeTogglePills}>
                  <button
                    type="button"
                    className={
                      galleryMode === 'comparar'
                        ? styles.modePillActive
                        : styles.modePill
                    }
                    onClick={() => setGalleryMode('comparar')}
                  >
                    Comparar
                  </button>
                  <button
                    type="button"
                    className={
                      galleryMode === 'todas'
                        ? styles.modePillActive
                        : styles.modePill
                    }
                    onClick={() => setGalleryMode('todas')}
                  >
                    Todas las fotos ({filteredGallery.length})
                  </button>
                </div>

                <div className={styles.privacyStatusRight}>
                  <span className={styles.goldTagBadge}>Galería</span>
                  <span className={styles.privateProfileNote}>
                    <Lock size={12} /> Solo tú
                  </span>
                </div>
              </div>

              {galleryMode === 'comparar' ? (
                <div className={styles.comparatorLayoutGrid}>
                  <div className={styles.comparatorLeftColumn}>
                    <div className={styles.dateSelectorsRow}>
                      <select
                        value={beforePhoto?.id || ''}
                        onChange={(e) => setBeforePhotoId(e.target.value)}
                        className={styles.photoDateSelect}
                      >
                        {filteredGallery.map((p) => (
                          <option key={p.id} value={p.id}>
                            Inicio: {p.fecha} — {p.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className={styles.swapPhotosBtn}
                        onClick={() => {
                          if (!beforePhoto || !afterPhoto) return;
                          const temp = beforePhoto.id;
                          setBeforePhotoId(afterPhoto.id);
                          setAfterPhotoId(temp);
                        }}
                        title="Intercambiar fotos"
                      >
                        <ArrowLeftRight size={15} />
                      </button>

                      <select
                        value={afterPhoto?.id || ''}
                        onChange={(e) => setAfterPhotoId(e.target.value)}
                        className={styles.photoDateSelect}
                      >
                        {filteredGallery.map((p) => (
                          <option key={p.id} value={p.id}>
                            Reciente: {p.fecha} — {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {beforePhoto && afterPhoto ? (
                      <div
                        ref={compareContainerRef}
                        className={styles.interactiveSliderViewport}
                        onMouseDown={(e) => {
                          setIsDraggingSlider(true);
                          handleSliderMove(e.clientX);
                        }}
                        onTouchMove={(e) => {
                          if (e.touches[0])
                            handleSliderMove(e.touches[0].clientX);
                        }}
                      >
                        <img
                          src={afterPhoto.url}
                          alt="Reciente"
                          className={styles.sliderBaseImage}
                          draggable={false}
                        />
                        <span className={styles.badgeAfterOverlay}>
                          RECIENTE · {afterPhoto.fecha}
                        </span>

                        <div
                          className={styles.sliderClippedLayer}
                          style={{
                            clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                          }}
                        >
                          <img
                            src={beforePhoto.url}
                            alt="Inicio"
                            className={styles.sliderBaseImage}
                            draggable={false}
                          />
                          <span className={styles.badgeBeforeOverlay}>
                            INICIO · {beforePhoto.fecha}
                          </span>
                        </div>

                        <div
                          className={styles.sliderDividerLine}
                          style={{ left: `${sliderPos}%` }}
                        >
                          <div className={styles.sliderHandleCircle}>
                            <ArrowLeftRight size={16} color="#050a18" />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className={styles.emptyGalleryBox}>
                        <Camera size={38} color="var(--fg-gold-text)" />
                        <p>
                          Sube al menos una foto de tus sesiones para usar el
                          comparador visual.
                        </p>
                        <button
                          type="button"
                          className={styles.primaryGoldBtn}
                          onClick={() => setIsUploadPhotoOpen(true)}
                        >
                          Subir primera foto
                        </button>
                      </div>
                    )}

                    <div className={styles.angleFilterBar}>
                      <div className={styles.angleButtonsGroup}>
                        {(['all', 'frente', 'perfil', 'espalda'] as const).map(
                          (ang) => (
                            <button
                              key={ang}
                              type="button"
                              onClick={() => setSelectedAngle(ang)}
                              className={
                                selectedAngle === ang
                                  ? styles.angleBtnActive
                                  : styles.angleBtnInactive
                              }
                            >
                              {ang === 'all'
                                ? 'Todas las vistas'
                                : ang.charAt(0).toUpperCase() + ang.slice(1)}
                            </button>
                          ),
                        )}
                      </div>
                      <span className={styles.DragInstructionText}>
                        Arrastra el círculo central hacia los lados para
                        evidenciar tu cambio
                      </span>
                    </div>
                  </div>

                  <div className={styles.sessionsSidebar}>
                    <div className={styles.sessionsSidebarHeader}>
                      <h4>Sesiones guardadas</h4>
                      <span>{new Date().getFullYear()}</span>
                    </div>

                    <div className={styles.sessionsTimelineList}>
                      {filteredGallery.map((photo, index) => {
                        const isSelected =
                          photo.id === beforePhoto?.id ||
                          photo.id === afterPhoto?.id;
                        return (
                          <div
                            key={photo.id}
                            className={`${styles.sessionCardItem} ${
                              isSelected ? styles.sessionCardActive : ''
                            }`}
                            onClick={() => {
                              if (photo.id !== afterPhotoId) {
                                setAfterPhotoId(photo.id);
                              } else {
                                setBeforePhotoId(photo.id);
                              }
                            }}
                          >
                            <img
                              src={photo.url}
                              alt={photo.fecha}
                              className={styles.sessionThumb}
                            />
                            <div className={styles.sessionCardInfo}>
                              <strong>{photo.fecha}</strong>
                              <span>
                                {index === 0 ? 'Más reciente' : photo.label} ·
                                Vista {photo.angle}
                              </span>
                            </div>
                            <CheckCircle2
                              size={17}
                              color={isSelected ? 'var(--fg-gold-text)' : 'var(--fg-text-faint)'}
                            />
                          </div>
                        );
                      })}
                    </div>

                    {filteredGallery.length > 0 && (
                      <button
                        type="button"
                        className={styles.viewAllRecordsLink}
                        onClick={() => setGalleryMode('todas')}
                      >
                        <span>Ver archivo completo</span>
                        <ArrowUpRight size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className={styles.allPhotosGrid}>
                  {filteredGallery.map((photo) => (
                    <div key={photo.id} className={styles.galleryGridCard}>
                      <div className={styles.galleryGridImgWrap}>
                        <img src={photo.url} alt={photo.fecha} />
                        <span className={styles.galleryAngleTag}>
                          {photo.angle}
                        </span>
                        <button
                          type="button"
                          className={styles.deletePhotoIconBtn}
                          onClick={() => handleDeletePhoto(photo.id)}
                          title="Eliminar foto"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div className={styles.galleryGridMeta}>
                        <strong>{photo.fecha}</strong>
                        <span>{photo.label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className={styles.comparatorFooterNote}>
                <Camera size={14} />
                <span>
                  Para una comparación útil, mantén la misma luz, postura y
                  distancia en cada sesión.
                </span>
              </div>
            </div>
          </section>
        )}

        {/* SECCIÓN C: TABLA HISTÓRICA COMPLETA DE LA COLECCIÓN `progress` */}
        {activeTab === 'registros' && (
          <section className={styles.recordsFullSection}>
            <div className={styles.sectionHeaderBar}>
              <div>
                <h2>Historial de Registros Antropométricos</h2>
                <p className={styles.editorialSubtitle}>
                  Registros almacenados en la colección{' '}
                  <strong>progress</strong> por fecha.
                </p>
              </div>
            </div>

            <div className={styles.fullTableCard}>
              <table className={styles.progressTable}>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Peso Estimado (kg)</th>
                    <th>Masa Magra (kg)</th>
                    <th>Masa Grasa (kg)</th>
                    <th>% Grasa Corporal</th>
                    <th>Otros (Balance kg)</th>
                    <th style={{ textAlign: 'right' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {(userData?.records || []).map((r: ProgressRecord) => (
                    <tr key={r.id}>
                      <td>
                        <strong style={{ color: 'var(--fg-text)' }}>{r.fecha}</strong>
                      </td>
                      <td>
                        <span className={styles.goldTableText}>
                          {r.pesoEstimadoKg.toFixed(1)} kg
                        </span>
                      </td>
                      <td>{r.masaMagraKg.toFixed(1)} kg</td>
                      <td>{r.masaGrasaKg.toFixed(2)} kg</td>
                      <td>{r.porcentajeMasaGrasa.toFixed(1)}%</td>
                      <td>{Number(r.otrosKg ?? 2.1).toFixed(1)} kg</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={styles.tableDeleteBtn}
                          onClick={() => handleDeleteRecord(r.id)}
                        >
                          <Trash2 size={14} /> Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!userData?.records || userData.records.length === 0) && (
                    <tr>
                      <td
                        colSpan={7}
                        style={{ textAlign: 'center', padding: '32px' }}
                      >
                        No hay registros guardados todavía. Haz clic en "+
                        Añadir registro" arriba a la derecha.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* =================================================================
          MODAL DESGLOSE DEL ENTRENAMIENTO ESTILO HEVY
         ================================================================= */}
      {selectedWorkoutDetail && (
        <div
          className={styles.modalOverlay}
          onClick={() => setSelectedWorkoutDetail(null)}
        >
          <div
            className={styles.hevyWorkoutModal}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={styles.hevyFloatingCloseBtn}
              onClick={() => setSelectedWorkoutDetail(null)}
              title="Cerrar desglose"
            >
              <X size={18} />
            </button>

            <div className={styles.hevyScrollContainer}>
              <div className={styles.hevyUserHeader}>
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt={profile.username || profile.nombre}
                    className={styles.hevyUserAvatar}
                  />
                ) : (
                  <div className={styles.hevyUserAvatarFallback}>
                    <UserIcon size={22} color="var(--fg-gold-text)" />
                  </div>
                )}

                <div className={styles.hevyUserMeta}>
                  <strong>
                    {profile.username ||
                      profile.nombreCompleto ||
                      'Atleta FrameGym'}
                  </strong>
                  <span>{selectedWorkoutDetail.fecha}</span>
                </div>
              </div>

              <h2 className={styles.hevyRoutineTitle}>
                {selectedWorkoutDetail.rutinaNombre || 'ENTRENAMIENTO'}
              </h2>

              {(() => {
                const totalPrsInSession = (
                  selectedWorkoutDetail.ejercicios || []
                ).reduce(
                  (acc, ex) =>
                    acc +
                    (ex.series || []).filter((s) => Boolean(s.isPr)).length,
                  0,
                );

                return (
                  <div className={styles.hevySummaryStatsRow}>
                    <div className={styles.hevyStatItem}>
                      <span>Duración</span>
                      <strong>
                        {formatHevyDuration(
                          selectedWorkoutDetail.duracionSegundos,
                        )}
                      </strong>
                    </div>

                    <div className={styles.hevyStatItem}>
                      <span>Volumen</span>
                      <strong>
                        {formatHevyVolume(selectedWorkoutDetail.volumenTotalKg)}
                      </strong>
                    </div>

                    <div className={styles.hevyStatItem}>
                      <span>Récords</span>
                      <strong className={styles.hevyGoldRecordCount}>
                        <Award size={16} color="var(--fg-gold-text)" />
                        {totalPrsInSession}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              <div className={styles.hevyDivider} />

              <div className={styles.hevyExercisesStack}>
                {(selectedWorkoutDetail.ejercicios || []).map((ex, exIdx) => {
                  const gifUrl = resolveExerciseGif(ex);

                  let bestVolumeIdx = -1;
                  let maxVol = 0;
                  (ex.series || []).forEach((s, idx) => {
                    const v = Number(s.kg || 0) * Number(s.reps || 0);
                    if (v > maxVol) {
                      maxVol = v;
                      bestVolumeIdx = idx;
                    }
                  });

                  return (
                    <div key={exIdx} className={styles.hevyExerciseBlock}>
                      <div className={styles.hevyExerciseHeaderRow}>
                        <ExerciseGifAvatar
                          src={gifUrl}
                          alt={ex.nombre}
                          size="large"
                        />
                        <h3 className={styles.hevyExerciseTitle}>
                          {ex.nombre}
                        </h3>
                      </div>

                      <div className={styles.hevySetsHeadRow}>
                        <span className={styles.hevyColSeries}>SERIES</span>
                        <span className={styles.hevyColWeightReps}>
                          PESO Y REPETICIONES
                        </span>
                      </div>

                      <div className={styles.hevySetsList}>
                        {(ex.series || []).map((s, sIdx) => {
                          const isEvenRow = (sIdx + 1) % 2 === 0;
                          const tipoNorm = String(s.tipo || '').toLowerCase();
                          const serieLabel = tipoNorm.includes('calentamiento')
                            ? 'C'
                            : tipoNorm.includes('drop')
                            ? 'D'
                            : String(s.numeroSerie || sIdx + 1);

                          const showPrMedals =
                            Boolean(s.isPr) ||
                            (sIdx === bestVolumeIdx &&
                              Number(s.kg || 0) > 0 &&
                              Boolean(s.isPr));

                          return (
                            <div
                              key={sIdx}
                              className={`${styles.hevySetRow} ${
                                isEvenRow ? styles.hevySetRowAlt : ''
                              }`}
                            >
                              <div className={styles.hevySetNumberCell}>
                                {serieLabel}
                              </div>

                              <div className={styles.hevySetValueCell}>
                                <strong className={styles.hevySetMainText}>
                                  {s.kg}kg x {s.reps} repeticiones
                                </strong>

                                {showPrMedals && (
                                  <div className={styles.hevyMedalsRow}>
                                    <span className={styles.hevyMedalItem}>
                                      <Award size={14} color="var(--fg-gold-text)" />
                                      Mejor volumen
                                    </span>
                                    <span className={styles.hevyMedalItem}>
                                      <Award size={14} color="var(--fg-gold-text)" />
                                      Mejor repetición máxima
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALES DE PERFIL, REGISTRO Y GALERÍA */}
      {isEditProfileOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsEditProfileOpen(false)}
        >
          <div
            className={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3>Editar Perfil y Datos Físicos</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsEditProfileOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className={styles.modalForm}>
              <div className={styles.avatarUploadRow}>
                <img
                  src={avatarPreview || 'https://via.placeholder.com/100'}
                  alt="Vista previa"
                  className={styles.avatarModalPreview}
                />
                <div>
                  <label className={styles.secondaryGoldBtn}>
                    <Camera size={15} /> Cambiar foto
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setAvatarFile(f);
                          setAvatarPreview(URL.createObjectURL(f));
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className={styles.formGrid2}>
                <div className={styles.formField}>
                  <label>Nombre</label>
                  <input
                    type="text"
                    required
                    value={profileForm.nombre}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, nombre: e.target.value })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Apellido</label>
                  <input
                    type="text"
                    value={profileForm.apellido}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        apellido: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Nombre de Usuario</label>
                  <input
                    type="text"
                    placeholder="ej: pattowrld"
                    value={profileForm.username}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        username: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Estatura (cm)</label>
                  <input
                    type="number"
                    value={profileForm.estatura}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        estatura: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <label>Objetivo Principal</label>
                <input
                  type="text"
                  value={profileForm.objetivo}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, objetivo: e.target.value })
                  }
                />
              </div>

              <div className={styles.formField}>
                <label>Biografía</label>
                <textarea
                  rows={2}
                  value={profileForm.biografia}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      biografia: e.target.value,
                    })
                  }
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => setIsEditProfileOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={styles.primaryGoldBtn}
                >
                  {submitting ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAddRecordOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsAddRecordOpen(false)}
        >
          <div
            className={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3>Añadir Registro Corporal</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsAddRecordOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className={styles.modalForm}>
              <div className={styles.formGrid2}>
                <div className={styles.formField}>
                  <label>Fecha del Registro</label>
                  <input
                    type="date"
                    required
                    value={recordForm.fecha}
                    onChange={(e) =>
                      setRecordForm({ ...recordForm, fecha: e.target.value })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Peso Estimado</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder="Ej: 104.5"
                    value={recordForm.pesoEstimadoKg}
                    onChange={(e) =>
                      setRecordForm({
                        ...recordForm,
                        pesoEstimadoKg: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>% Grasa Total</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder="Ej: 30.8"
                    value={recordForm.porcentajeMasaGrasa}
                    onChange={(e) =>
                      setRecordForm({
                        ...recordForm,
                        porcentajeMasaGrasa: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Balance Residual</label>
                  <input
                    type="number"
                    step="0.1"
                    value={recordForm.otrosKg}
                    onChange={(e) =>
                      setRecordForm({ ...recordForm, otrosKg: e.target.value })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Masa Magra</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={recordForm.masaMagraKg}
                    onChange={(e) =>
                      setRecordForm({
                        ...recordForm,
                        masaMagraKg: e.target.value,
                      })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Masa Grasa</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={recordForm.masaGrasaKg}
                    onChange={(e) =>
                      setRecordForm({
                        ...recordForm,
                        masaGrasaKg: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => setIsAddRecordOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={styles.primaryGoldBtn}
                >
                  {submitting ? 'Guardando...' : 'Guardar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isUploadPhotoOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsUploadPhotoOpen(false)}
        >
          <div
            className={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3>Subir Foto de Sesión a Galería</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsUploadPhotoOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleUploadGalleryPhoto}
              className={styles.modalForm}
            >
              <label className={styles.dropzoneUpload}>
                {photoForm.preview ? (
                  <img
                    src={photoForm.preview}
                    alt="Preview"
                    className={styles.uploadPreviewImg}
                  />
                ) : (
                  <div className={styles.dropzonePlaceholder}>
                    <Camera size={32} color="var(--fg-gold-text)" />
                    <strong>
                      Haz clic para elegir una foto de tu sesión
                    </strong>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPhotoForm({
                        ...photoForm,
                        file: f,
                        preview: URL.createObjectURL(f),
                      });
                    }
                  }}
                />
              </label>

              <div className={styles.formGrid2}>
                <div className={styles.formField}>
                  <label>Fecha de la Sesión</label>
                  <input
                    type="date"
                    value={photoForm.fecha}
                    onChange={(e) =>
                      setPhotoForm({ ...photoForm, fecha: e.target.value })
                    }
                  />
                </div>
                <div className={styles.formField}>
                  <label>Perspectiva / Ángulo</label>
                  <select
                    value={photoForm.angle}
                    onChange={(e) =>
                      setPhotoForm({
                        ...photoForm,
                        angle: e.target.value as any,
                      })
                    }
                  >
                    <option value="frente">Frente</option>
                    <option value="perfil">Perfil</option>
                    <option value="espalda">Espalda</option>
                  </select>
                </div>
              </div>

              <div className={styles.formField}>
                <label>Nota / Etiqueta de la Sesión</label>
                <input
                  type="text"
                  placeholder="Ej: Punto de partida / Fin de volumen"
                  value={photoForm.label}
                  onChange={(e) =>
                    setPhotoForm({ ...photoForm, label: e.target.value })
                  }
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => setIsUploadPhotoOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !photoForm.file}
                  className={styles.primaryGoldBtn}
                >
                  {submitting ? 'Subiendo ...' : 'Subir a Galería'}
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

      <Footer />
    </div>
  );
}