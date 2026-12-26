'use client';

import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useMemo,
  useRef,
} from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { getDocsCached } from '@/lib/firestoreCache';
import { WikiMuscleApi } from '@/lib/services/wiki-muscle.api';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import FrameBotChat from '@/app/components/FrameBotRutinasChat';
import styles from './Rutinas.module.css';

import {
  Dumbbell,
  Plus,
  Trash2,
  Pencil,
  Eye,
  Search,
  Timer,
  ArrowLeft,
  RefreshCw,
  X,
  Mail,
  Download,
  Layers,
  GripVertical,
  Target,
  Loader2,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import RutinasSkeleton from './RutinasSkeleton';
import RoutineSummaryPanel from './RoutineSummaryPanel';
import { prefersReducedMotion, runExerciseFlyAnimation } from './exerciseFly';
import FancySelect from '@/app/components/ui/FancySelect';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const ATLAS_CACHE_KEY = 'fg_atlas_media_dictionary_v1';

// Caché en memoria para que ningún GIF ya cargado vuelva a mostrar el skeleton al arrastrar o reordenar
const LOADED_MEDIA_CACHE: { [url: string]: boolean } = {};

interface RutinaSerie {
  tipo: 'efectiva' | 'calentamiento' | 'drop_set' | string;
  kg: number | string;
  reps: number | string;
}

interface RutinaItem {
  localId?: string;
  exerciseId: string;
  nombre: string;
  grupoMuscular: string;
  equipamiento: string;
  mediaUrl?: string;
  descripcion?: string;
  nota?: string;
  descansoSegundos?: number;
  series: RutinaSerie[];
}

interface RutinaDoc {
  id: string;
  ownerUid?: string;
  nombre: string;
  descripcion?: string;
  items: RutinaItem[];
  createdAt?: any;
}

interface AtlasExercise {
  id: string;
  nombre: string;
  grupoMuscular: string;
  equipamiento: string;
  descripcion: string;
  mediaUrl: string;
}

const REST_OPTIONS = [
  { value: 30, label: '00:30' },
  { value: 45, label: '00:45' },
  { value: 60, label: '01:00' },
  { value: 90, label: '01:30' },
  { value: 120, label: '02:00' },
  { value: 150, label: '02:30' },
  { value: 180, label: '03:00' },
  { value: 240, label: '04:00' },
  { value: 300, label: '05:00' },
];

const MUSCLE_LABELS: { [key: string]: string } = {
  pectoral: 'Pecho',
  pecho: 'Pecho',
  lats: 'Espalda',
  espalda: 'Espalda',
  traps: 'Trapecios',
  lower_back: 'Espalda Baja',
  'lower-back': 'Espalda Baja',
  spine: 'Espalda Baja',
  shoulders: 'Hombros',
  delts: 'Hombros',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  'forearms-front': 'Antebrazos',
  abs: 'Abdominales',
  obliques: 'Oblicuos',
  quads: 'Cuádriceps',
  cuadriceps: 'Cuádriceps',
  hamstrings: 'Isquiotibiales',
  glutes: 'Glúteos',
  adductors: 'Aductores',
  calves: 'Gemelos',
  cardio: 'Cardio',
  general: 'Cuerpo Entero',
};

function makeLocalItemId(): string {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatMuscleLabel(raw?: string): string {
  if (!raw) return 'General';
  const key = raw.toLowerCase().trim();
  return MUSCLE_LABELS[key] || raw.charAt(0).toUpperCase() + raw.slice(1);
}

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

function normalizeGifUrl(rawUrl?: string): string {
  let clean = (rawUrl || '').trim();
  if (!clean) return '';

  if (clean.includes('github.com') && clean.includes('/blob/')) {
    clean = clean
      .replace('https://github.com/', 'https://raw.githubusercontent.com/')
      .replace('http://github.com/', 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }
  return clean;
}

function formatRestHuman(seconds?: number): string {
  const s = Number(seconds ?? 120);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins > 0) return `${mins}min ${rem}s`;
  return `${rem}s`;
}

function ExerciseGifAvatar({
  src,
  fallbackSrc,
  alt,
  size = 'medium',
  flyRole,
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  size?: 'small' | 'medium' | 'large';
  /** Marca el avatar como origen o destino de la animación de vuelo */
  flyRole?: 'src' | 'target';
}) {
  const flyAttrs =
    flyRole === 'src'
      ? { 'data-fly-src': '' }
      : flyRole === 'target'
      ? { 'data-fly-target': '' }
      : {};
  const candidates = useMemo(() => {
    const rawList = [normalizeGifUrl(src), normalizeGifUrl(fallbackSrc)].filter(
      Boolean,
    );
    return Array.from(new Set(rawList));
  }, [src, fallbackSrc]);

  const [candidateIdx, setCandidateIdx] = useState(0);
  const [hasError, setHasError] = useState(false);
  const activeUrl = candidates[candidateIdx] || '';

  const [isLoaded, setIsLoaded] = useState(() =>
    activeUrl ? Boolean(LOADED_MEDIA_CACHE[activeUrl]) : false,
  );
  const imgRef: any = useRef(null);

  useEffect(() => {
    setCandidateIdx(0);
    setHasError(false);
  }, [candidates.join('|')]);

  useEffect(() => {
    if (!activeUrl) {
      setIsLoaded(false);
      return;
    }
    if (LOADED_MEDIA_CACHE[activeUrl]) {
      setIsLoaded(true);
      return;
    }
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      LOADED_MEDIA_CACHE[activeUrl] = true;
      setIsLoaded(true);
    }
  }, [activeUrl]);

  const sizeClass =
    size === 'large'
      ? styles.gifCircleLarge
      : size === 'small'
      ? styles.gifCircleSmall
      : styles.gifCircleMedium;

  const iconSize = size === 'large' ? 22 : size === 'small' ? 14 : 18;

  if (!activeUrl || hasError) {
    return (
      <div className={`${sizeClass} ${styles.gifFallbackCircle}`} {...flyAttrs}>
        <Dumbbell size={iconSize} color="var(--fg-gold-text)" />
      </div>
    );
  }

  const isVideo =
    activeUrl.toLowerCase().includes('.mp4') ||
    activeUrl.toLowerCase().includes('.webm');

  const handleMediaLoad = () => {
    LOADED_MEDIA_CACHE[activeUrl] = true;
    setIsLoaded(true);
  };

  const handleMediaError = () => {
    if (candidateIdx + 1 < candidates.length) {
      setCandidateIdx((prev) => prev + 1);
    } else {
      setHasError(true);
    }
  };

  return (
    <div className={sizeClass} {...flyAttrs}>
      {!isLoaded && (
        <div
          className={`${styles.gifSkeletonPulse} ${styles.gifFallbackCircle}`}
        >
          <Dumbbell size={iconSize} color="var(--fg-gold-text)" />
        </div>
      )}
      {isVideo ? (
        <video
          src={activeUrl}
          className={styles.gifCircleImg}
          muted
          loop
          autoPlay
          playsInline
          onLoadedData={handleMediaLoad}
          onError={handleMediaError}
        />
      ) : (
        <img
          ref={imgRef}
          src={activeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={handleMediaLoad}
          onError={handleMediaError}
          className={styles.gifCircleImg}
        />
      )}
    </div>
  );
}

export default function RutinasUserPage() {
  const router = useRouter();
  const builderSectionRef: any = useRef(null);

  const [user, setUser]: any = useState(null);
  const [username, setUsername] = useState('Atleta FrameGym');
  const [userPhoto, setUserPhoto] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Datos principales
  const [myRutinas, setMyRutinas] = useState([] as RutinaDoc[]);
  const [recomendadas, setRecomendadas] = useState([] as RutinaDoc[]);
  const [catalog, setCatalog] = useState([] as AtlasExercise[]);
  const [atlasMediaMap, setAtlasMediaMap] = useState(
    (): { [key: string]: string } => {
      if (typeof window !== 'undefined') {
        try {
          const cached = sessionStorage.getItem(ATLAS_CACHE_KEY);
          if (cached) return JSON.parse(cached);
        } catch {}
      }
      return {};
    },
  );

  // Modo de vista: Creador/Editor Hevy vs Vista de Detalle Hevy
  const [viewMode, setViewMode] = useState('builder' as 'builder' | 'detail');
  const [selectedRoutineDetail, setSelectedRoutineDetail] = useState(
    null as {
      routine: RutinaDoc;
      isRecommended: boolean;
    } | null,
  );

  // Estado del Formulario Estilo Hevy
  const [editingRoutineId, setEditingRoutineId] = useState(
    null as string | null,
  );
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineItems, setRoutineItems] = useState([] as RutinaItem[]);

  // Estados y referencias para Drag & Drop con deslizamiento fluido (FLIP)
  const [draggingExIdx, setDraggingExIdx] = useState(null as number | null);
  const [dragOverExIdx, setDragOverExIdx] = useState(null as number | null);
  const dragSourceIndexRef = useRef(null as number | null);
  const cardNodesMapRef = useRef({} as { [key: string]: HTMLElement | null });
  const prevPositionsMapRef = useRef({} as { [key: string]: number });

  // Animaciones: vuelo Biblioteca → formulario, entradas/salidas y feedback
  const pendingFlyRef = useRef(
    null as null | {
      localId: string;
      sourceEl: HTMLElement;
      sourceRect: DOMRect;
    },
  );
  const bulkEnterUntilRef = useRef(0);
  const summaryBadgeRef = useRef(null as HTMLDivElement | null);
  const [removingKeys, setRemovingKeys] = useState(
    {} as { [key: string]: boolean },
  );
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [highlightRoutineId, setHighlightRoutineId] = useState(
    null as string | null,
  );
  const [deleteTarget, setDeleteTarget] = useState(
    null as null | { id: string; nombre: string },
  );
  const [deleting, setDeleting] = useState(false);
  const [sectionNonce, setSectionNonce] = useState(0);

  // Filtros de la Biblioteca Derecha (Estilo Hevy)
  const [libEquipment, setLibEquipment] = useState('ALL');
  const [libMuscle, setLibMuscle] = useState('ALL');
  const [libSearch, setLibSearch] = useState('');

  // Modal de ejercicio personalizado rápido
  const [isCustomExModalOpen, setIsCustomExModalOpen] = useState(false);
  const [customExForm, setCustomExForm] = useState({
    nombre: '',
    grupoMuscular: 'pectoral',
    equipamiento: 'Mancuerna',
  });

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success' as 'success' | 'error',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  // Animación FLIP: desliza suavemente las tarjetas hacia arriba o hacia abajo cuando cambian de posición
  useLayoutEffect(() => {
    const prevPositions = prevPositionsMapRef.current;
    const prevKeys = Object.keys(prevPositions);
    if (prevKeys.length === 0) return;

    const nodes = cardNodesMapRef.current;
    Object.keys(nodes).forEach((localKey: string) => {
      const node = nodes[localKey];
      const prevTop = prevPositions[localKey];
      if (!node || prevTop === undefined) return;

      const newTop = node.getBoundingClientRect().top;
      const deltaY = prevTop - newTop;

      if (Math.abs(deltaY) > 2) {
        node.style.transition = 'none';
        node.style.transform = `translateY(${deltaY}px)`;
        void node.offsetHeight;
        node.style.transition =
          'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, border-color 200ms ease';
        node.style.transform = 'translateY(0)';
      }
    });

    prevPositionsMapRef.current = {};
  }, [routineItems]);

  // Vuelo del ejercicio desde la Biblioteca hasta su nueva tarjeta en el formulario
  useLayoutEffect(() => {
    const fly = pendingFlyRef.current;
    if (!fly) return;
    pendingFlyRef.current = null;
    const card = cardNodesMapRef.current[fly.localId];
    if (!card) return;
    // Ocultamos la tarjeta hasta que el ejercicio "aterrice"
    card.style.animation = 'none';
    card.style.opacity = '0';
    runExerciseFlyAnimation(fly.sourceEl, fly.sourceRect, card, () => {
      summaryBadgeRef.current?.animate(
        [
          { scale: '1', rotate: '0deg' },
          { scale: '1.18', rotate: '-8deg', offset: 0.4 },
          { scale: '1', rotate: '0deg' },
        ],
        { duration: 450, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      );
    });
  }, [routineItems]);

  const markBulkEnter = () => {
    bulkEnterUntilRef.current = Date.now() + 900;
  };

  const snapshotExerciseCardPositions = () => {
    const nextPositions: { [key: string]: number } = {};
    const nodes = cardNodesMapRef.current;
    Object.keys(nodes).forEach((key: string) => {
      const node = nodes[key];
      if (node) {
        nextPositions[key] = node.getBoundingClientRect().top;
      }
    });
    prevPositionsMapRef.current = nextPositions;
  };

  const loadAtlasMediaDictionary = async () => {
    const map: { [key: string]: string } = {};
    const listById: { [key: string]: AtlasExercise } = {};

    const registerItem = (
      id: string,
      nombre: string,
      media: string,
      grupoMuscular = 'general',
      equipamiento = 'General',
      descripcion = '',
    ) => {
      const cleanName = (nombre || '').trim();
      const cleanMedia = normalizeGifUrl(media);

      if (cleanMedia) {
        if (id) {
          map[id] = cleanMedia;
          map[normalizeExerciseKey(id)] = cleanMedia;
        }
        if (cleanName) {
          map[cleanName.toLowerCase()] = cleanMedia;
          map[normalizeExerciseKey(cleanName)] = cleanMedia;
          map[normalizeExerciseKey(stripParentheses(cleanName))] = cleanMedia;
        }
      }

      if (cleanName) {
        const key = id || normalizeExerciseKey(cleanName);
        const existing = listById[key];
        if (!existing || (!existing.mediaUrl && cleanMedia)) {
          listById[key] = {
            id: key,
            nombre: cleanName,
            grupoMuscular: grupoMuscular || 'general',
            equipamiento: equipamiento || 'General',
            descripcion: descripcion || '',
            mediaUrl: cleanMedia || existing?.mediaUrl || '',
          };
        }
      }
    };

    try {
      const apiExercises = await WikiMuscleApi.getAll();
      if (Array.isArray(apiExercises)) {
        apiExercises.forEach((ex: any) => {
          const media =
            ex.mediaUrl ||
            ex.gifUrl ||
            ex.gif ||
            ex.imagenUrl ||
            ex.imageUrl ||
            ex.url ||
            '';
          registerItem(
            String(ex.id || ''),
            String(ex.nombre || ex.name || ''),
            media,
            ex.grupoMuscular,
            ex.equipamiento,
            ex.descripcion,
          );
        });
      }
    } catch {}

    try {
      const res = await apiFetch(`${API_URL}/atlasmuscular?limit=500`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          data.forEach((d: any) => {
            const media =
              d.mediaUrl ||
              d.gifUrl ||
              d.gif ||
              d.imagenUrl ||
              d.imageUrl ||
              d.url ||
              '';
            registerItem(
              String(d.id || ''),
              String(d.nombre || d.name || ''),
              media,
              d.grupoMuscular,
              d.equipamiento,
              d.descripcion,
            );
          });
        }
      }
    } catch {}

    try {
      const [snapAtlas, snapEj] = await Promise.all([
        getDocsCached('atlasmuscular').catch(() => null),
        getDocsCached('ejercicios').catch(() => null),
      ]);

      [snapAtlas, snapEj].forEach((snap: any) => {
        if (!snap) return;
        snap.forEach((docSnap: any) => {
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
          );
          registerItem(
            docSnap.id,
            String(d.nombre || d.name || d.titulo || ''),
            media,
            d.grupoMuscular,
            d.equipamiento,
            d.descripcion,
          );
        });
      });
    } catch {}

    const sortedCatalog = Object.values(listById).sort(
      (a: AtlasExercise, b: AtlasExercise) =>
        a.nombre.localeCompare(b.nombre, 'es'),
    );

    setAtlasMediaMap({ ...map });
    setCatalog(sortedCatalog);
    try {
      sessionStorage.setItem(ATLAS_CACHE_KEY, JSON.stringify(map));
    } catch {}
  };

  const resolveCatalogGif = (ex: Partial<RutinaItem>): string => {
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

    const stopWords: { [w: string]: boolean } = {
      con: true,
      de: true,
      en: true,
      el: true,
      la: true,
      los: true,
      las: true,
      al: true,
      del: true,
      o: true,
      y: true,
      a: true,
      por: true,
      para: true,
    };
    const targetWords = normBaseName
      .split('_')
      .filter((w: string) => w.length > 2 && !stopWords[w]);

    if (targetWords.length > 0) {
      let bestUrl = '';
      let bestScore = 0;

      for (const [k, url] of Object.entries(atlasMediaMap)) {
        const keyWords = k
          .split('_')
          .filter((w: string) => w.length > 2 && !stopWords[w]);
        if (keyWords.length === 0) continue;

        const matches = targetWords.filter((w: string) =>
          keyWords.includes(w),
        ).length;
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

    return normalizeGifUrl(ex.mediaUrl);
  };

  const fetchMyRutinas = async (
    currentUser = auth.currentUser,
  ): Promise<RutinaDoc[] | null> => {
    if (!currentUser) return null;
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/rutinas`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list: RutinaDoc[] = Array.isArray(data) ? data : [];
        setMyRutinas(list);
        return list;
      }
    } catch (e) {
      console.error('Error cargando mis rutinas:', e);
    }
    return null;
  };

  const fetchRecomendadas = async () => {
    try {
      const res = await apiFetch(`${API_URL}/rutinas-admin/recomendadas`);
      if (res.ok) {
        const data = await res.json();
        setRecomendadas(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Error cargando recomendadas:', e);
    }
  };

  const fetchUserProfileInfo = async (currentUser: any) => {
    try {
      const token = await currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/progress`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.profile) {
          setUsername(
            data.profile.username ||
              data.profile.nombreCompleto ||
              currentUser.email?.split('@')[0] ||
              'Atleta',
          );
          setUserPhoto(data.profile.photoUrl || '');
        }
      }
    } catch {}
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push('/login');
        return;
      }
      setUser(currentUser);
      await Promise.all([
        loadAtlasMediaDictionary(),
        fetchMyRutinas(currentUser),
        fetchRecomendadas(),
        fetchUserProfileInfo(currentUser),
      ]);
      setLoading(false);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // Cargar automáticamente la rutina enviada desde el botón Guardar (Bookmark) de Comunidad
  useEffect(() => {
    if (loading) return;
    try {
      const rawDraft = localStorage.getItem('fg_draft_routine_from_community');
      if (!rawDraft) return;

      const parsed = JSON.parse(rawDraft);
      localStorage.removeItem('fg_draft_routine_from_community');

      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        const mappedItems: RutinaItem[] = parsed.items.map((it: any) => ({
          localId: makeLocalItemId(),
          exerciseId: String(it.exerciseId || it.nombre || ''),
          nombre: String(it.nombre || 'Ejercicio'),
          grupoMuscular: String(it.grupoMuscular || 'general'),
          equipamiento: String(it.equipamiento || 'General'),
          mediaUrl:
            resolveCatalogGif(it) || normalizeGifUrl(String(it.mediaUrl || '')),
          descripcion: String(it.descripcion || ''),
          nota: String(it.nota || ''),
          descansoSegundos: Number(it.descansoSegundos ?? 180),
          series:
            Array.isArray(it.series) && it.series.length > 0
              ? it.series.map((s: any) => ({
                  tipo: String(s.tipo || 'efectiva'),
                  kg: Number(s.kg ?? 0),
                  reps: Number(s.reps ?? 10),
                }))
              : [{ tipo: 'efectiva', kg: 0, reps: 10 }],
        }));

        setEditingRoutineId(null);
        setRoutineTitle(
          String(parsed.nombre || 'Rutina de Comunidad').slice(0, 45),
        );
        markBulkEnter();
        setRoutineItems(mappedItems);
        setSelectedRoutineDetail(null);
        setViewMode('builder');

        showToast(
          'Rutina cargada desde Comunidad. Edítala a tu gusto y presiona "Guardar rutina".',
          'success',
        );

        setTimeout(() => {
          builderSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 150);
      }
    } catch (e) {
      console.error('Error importando borrador de Comunidad:', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const startNewRoutine = () => {
    setEditingRoutineId(null);
    setRoutineTitle('');
    setRoutineItems([]);
    setRemovingKeys({});
    setSelectedRoutineDetail(null);
    setViewMode('builder');
    setSectionNonce((n) => n + 1);
  };

  const startEditRoutine = (rutina: RutinaDoc) => {
    setEditingRoutineId(rutina.id);
    setRoutineTitle(rutina.nombre || '');
    const mapped: RutinaItem[] = (rutina.items || []).map((it) => ({
      localId: it.localId || makeLocalItemId(),
      exerciseId: it.exerciseId || it.nombre,
      nombre: it.nombre || 'Ejercicio',
      grupoMuscular: it.grupoMuscular || 'general',
      equipamiento: it.equipamiento || 'General',
      mediaUrl: resolveCatalogGif(it) || normalizeGifUrl(it.mediaUrl),
      descripcion: it.descripcion || '',
      nota: it.nota || '',
      descansoSegundos: Number(it.descansoSegundos ?? 180),
      series:
        Array.isArray(it.series) && it.series.length > 0
          ? it.series.map((s) => ({
              tipo: s.tipo || 'efectiva',
              kg: s.kg ?? 0,
              reps: s.reps ?? 10,
            }))
          : [{ tipo: 'efectiva', kg: 0, reps: 10 }],
    }));
    markBulkEnter();
    setRemovingKeys({});
    setRoutineItems(mapped);
    setSelectedRoutineDetail(null);
    setViewMode('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openRoutineDetailView = (rutina: RutinaDoc, isRecommended = false) => {
    setSelectedRoutineDetail({ routine: rutina, isRecommended });
    setViewMode('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddExerciseFromLibrary = (
    ex: AtlasExercise,
    sourceRow?: HTMLElement | null,
  ) => {
    const resolvedGif =
      resolveCatalogGif({ exerciseId: ex.id, nombre: ex.nombre }) ||
      normalizeGifUrl(ex.mediaUrl);
    const localId = makeLocalItemId();

    const sourceEl = sourceRow?.querySelector<HTMLElement>('[data-fly-src]');
    if (sourceEl) {
      pendingFlyRef.current = {
        localId,
        sourceEl,
        sourceRect: sourceEl.getBoundingClientRect(),
      };
      sourceRow?.animate(
        [
          { backgroundColor: 'rgba(251, 191, 36, 0.22)' },
          { backgroundColor: 'rgba(251, 191, 36, 0)' },
        ],
        { duration: 650, easing: 'ease-out' },
      );
    }

    setRoutineItems((prev) => [
      ...prev,
      {
        localId,
        exerciseId: ex.id,
        nombre: ex.nombre,
        grupoMuscular: ex.grupoMuscular || 'general',
        equipamiento: ex.equipamiento || 'General',
        mediaUrl: resolvedGif,
        descripcion: ex.descripcion || '',
        nota: '',
        descansoSegundos: 180,
        series: [
          { tipo: 'efectiva', kg: 20, reps: 12 },
          { tipo: 'efectiva', kg: 20, reps: 10 },
          { tipo: 'efectiva', kg: 20, reps: 10 },
        ],
      },
    ]);
    showToast(`"${ex.nombre}" añadido a la rutina`, 'success');
  };

  const handleCreateCustomExerciseInRoutine = (e: any) => {
    e.preventDefault();
    const cleanName = customExForm.nombre.trim();
    if (!cleanName) return;

    const newEx: AtlasExercise = {
      id: `custom_${Date.now()}`,
      nombre: cleanName,
      grupoMuscular: customExForm.grupoMuscular,
      equipamiento: customExForm.equipamiento,
      descripcion: 'Ejercicio personalizado',
      mediaUrl: '',
    };

    handleAddExerciseFromLibrary(newEx);
    setCustomExForm({
      nombre: '',
      grupoMuscular: 'pectoral',
      equipamiento: 'Mancuerna',
    });
    setIsCustomExModalOpen(false);
  };

  // Drag & Drop con detección de punto medio y animación FLIP de deslizamiento
  const handleExerciseDragStart = (e: any, idx: number) => {
    const target = e.target as HTMLElement;
    const tag = target?.tagName?.toLowerCase();
    if (
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      tag === 'button'
    ) {
      e.preventDefault();
      return;
    }

    dragSourceIndexRef.current = idx;
    setDraggingExIdx(idx);
    setDragOverExIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(idx));
    } catch {}
  };

  const handleExerciseDragOver = (e: any, targetIdx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const fromIdx = dragSourceIndexRef.current;
    if (fromIdx === null || fromIdx === targetIdx) return;

    const targetNode = e.currentTarget as HTMLElement;
    const rect = targetNode.getBoundingClientRect();
    const middleY = rect.top + rect.height / 2;

    if (fromIdx < targetIdx && e.clientY < middleY - 8) return;
    if (fromIdx > targetIdx && e.clientY > middleY + 8) return;

    snapshotExerciseCardPositions();

    setRoutineItems((prev) => {
      if (
        fromIdx < 0 ||
        fromIdx >= prev.length ||
        targetIdx < 0 ||
        targetIdx >= prev.length
      ) {
        return prev;
      }
      const updated = [...prev];
      const [movedItem] = updated.splice(fromIdx, 1);
      updated.splice(targetIdx, 0, movedItem);
      return updated;
    });

    dragSourceIndexRef.current = targetIdx;
    setDraggingExIdx(targetIdx);
    setDragOverExIdx(targetIdx);
  };

  const handleExerciseDragEnd = () => {
    dragSourceIndexRef.current = null;
    setDraggingExIdx(null);
    setDragOverExIdx(null);
  };

  const handleRemoveExerciseFromBuilder = (idx: number, itemKey?: string) => {
    const commitRemoval = () => {
      snapshotExerciseCardPositions();
      setRoutineItems((prev) =>
        itemKey
          ? prev.filter(
              (it, i) => (it.localId || `${it.exerciseId}-${i}`) !== itemKey,
            )
          : prev.filter((_, i) => i !== idx),
      );
      if (itemKey) {
        setRemovingKeys((prev) => {
          const next = { ...prev };
          delete next[itemKey];
          return next;
        });
      }
    };

    const node = itemKey ? cardNodesMapRef.current[itemKey] : null;
    if (!node || !itemKey || prefersReducedMotion()) {
      commitRemoval();
      return;
    }
    if (removingKeys[itemKey]) return;
    setRemovingKeys((prev) => ({ ...prev, [itemKey]: true }));
    const anim = node.animate(
      [
        { opacity: 1, translate: '0 0', scale: '1' },
        { opacity: 0, translate: '36px 0', scale: '0.96' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    );
    anim.onfinish = commitRemoval;
  };

  const handleUpdateExerciseField = (
    exIdx: number,
    field: 'nota' | 'descansoSegundos',
    value: any,
  ) => {
    setRoutineItems((prev) => {
      const copy = [...prev];
      copy[exIdx] = { ...copy[exIdx], [field]: value };
      return copy;
    });
  };

  const handleAddSetToExercise = (exIdx: number) => {
    setRoutineItems((prev) => {
      const copy = [...prev];
      const currentSeries = copy[exIdx].series || [];
      const lastSet = currentSeries[currentSeries.length - 1];
      copy[exIdx] = {
        ...copy[exIdx],
        series: [
          ...currentSeries,
          {
            tipo: lastSet?.tipo || 'efectiva',
            kg: lastSet?.kg ?? 0,
            reps: lastSet?.reps ?? 10,
          },
        ],
      };
      return copy;
    });
  };

  const handleRemoveSetFromExercise = (exIdx: number, setIdx: number) => {
    setRoutineItems((prev) => {
      const copy = [...prev];
      const filtered = copy[exIdx].series.filter((_, i) => i !== setIdx);
      copy[exIdx] = {
        ...copy[exIdx],
        series:
          filtered.length > 0
            ? filtered
            : [{ tipo: 'efectiva', kg: 0, reps: 10 }],
      };
      return copy;
    });
  };

  const handleSetChange = (
    exIdx: number,
    setIdx: number,
    field: keyof RutinaSerie,
    value: any,
  ) => {
    setRoutineItems((prev) => {
      const copy = [...prev];
      const seriesCopy = [...copy[exIdx].series];
      seriesCopy[setIdx] = { ...seriesCopy[setIdx], [field]: value };
      copy[exIdx] = { ...copy[exIdx], series: seriesCopy };
      return copy;
    });
  };

  const handleSaveRoutine = async () => {
    const cleanName = routineTitle.trim();
    if (cleanName.length < 3 || cleanName.length > 45) {
      showToast(
        'El título de la rutina debe tener entre 3 y 45 caracteres.',
        'error',
      );
      return;
    }
    if (routineItems.length === 0) {
      showToast(
        'Agrega al menos 1 ejercicio desde la Biblioteca derecha.',
        'error',
      );
      return;
    }
    if (!auth.currentUser) return;

    setSaving(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const payload = {
        nombre: cleanName,
        items: routineItems.map((it) => ({
          exerciseId: it.exerciseId || it.nombre,
          nombre: it.nombre,
          grupoMuscular: it.grupoMuscular || 'general',
          equipamiento: it.equipamiento || 'General',
          mediaUrl: resolveCatalogGif(it) || normalizeGifUrl(it.mediaUrl),
          descripcion: it.descripcion || '',
          nota: it.nota || '',
          descansoSegundos: Number(it.descansoSegundos ?? 180),
          series: (it.series || []).map((s) => ({
            tipo: s.tipo || 'efectiva',
            kg: Math.max(0, Math.min(500, Number(s.kg || 0))),
            reps: Math.max(1, Math.min(100, Number(s.reps || 1))),
          })),
        })),
      };

      const url = editingRoutineId
        ? `${API_URL}/rutinas/${editingRoutineId}`
        : `${API_URL}/rutinas`;
      const method = editingRoutineId ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'No se pudo guardar la rutina');
      }
      const saved = await res.json().catch(() => ({}));
      const savedId = String(saved?.id || editingRoutineId || '');

      showToast(
        editingRoutineId
          ? `¡Rutina "${cleanName}" actualizada!`
          : `¡Rutina "${cleanName}" creada con éxito!`,
        'success',
      );

      // Feedback visual en el botón antes de limpiar el formulario
      setSaving(false);
      setSaveSuccess(true);
      await Promise.all([
        fetchMyRutinas(),
        new Promise((r) => setTimeout(r, 750)),
      ]);
      setSaveSuccess(false);
      startNewRoutine();
      if (savedId) {
        setHighlightRoutineId(savedId);
        setTimeout(() => setHighlightRoutineId(null), 2200);
      }
    } catch (err: any) {
      showToast(err.message || 'Error al guardar la rutina', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoutine = (rutinaId: string, nombre: string) => {
    setDeleteTarget({ id: rutinaId, nombre });
  };

  const confirmDeleteRoutine = async () => {
    if (!auth.currentUser || !deleteTarget) return;
    const { id: rutinaId, nombre } = deleteTarget;
    setDeleting(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/rutinas/${rutinaId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('delete failed');
      setDeleteTarget(null);
      // Quitamos la tarjeta al instante para que se vea su animación de salida
      setMyRutinas((prev) => prev.filter((r) => r.id !== rutinaId));
      showToast(`Rutina "${nombre}" eliminada`, 'success');
      if (editingRoutineId === rutinaId) startNewRoutine();
      if (selectedRoutineDetail?.routine.id === rutinaId) {
        setSelectedRoutineDetail(null);
        setViewMode('builder');
      }
      await fetchMyRutinas();
    } catch {
      showToast('Error al eliminar la rutina', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleQuickRoutineAction = async (
    actionType: 'save_reco_to_my_rutinas' | 'send_pdf_email',
    targetId: string,
    sourceCollection?: 'rutinas' | 'rutinas_recomendadas',
  ) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await apiFetch(`${API_URL}/rutinas/framebot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          actionType,
          targetId,
          sourceCollection,
          userName: username,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(
          (data.reply || 'Acción completada').replace(/\*\*/g, ''),
          'success',
        );
        if (data.refreshMyRutinas) {
          const prevIds = new Set(myRutinas.map((r) => r.id));
          const list = await fetchMyRutinas();
          const added = (list || []).find((r) => !prevIds.has(r.id));
          if (added) {
            setHighlightRoutineId(added.id);
            setTimeout(() => setHighlightRoutineId(null), 2200);
          }
        }
      }
    } catch {
      showToast('Error al procesar la solicitud', 'error');
    }
  };

  const equipmentOptions = useMemo(() => {
    const map: { [eq: string]: boolean } = {};
    catalog.forEach((c) => {
      if (c.equipamiento) map[c.equipamiento] = true;
    });
    return Object.keys(map).sort();
  }, [catalog]);

  const muscleOptions = useMemo(() => {
    const map: { [m: string]: boolean } = {};
    catalog.forEach((c) => {
      if (c.grupoMuscular) map[c.grupoMuscular] = true;
    });
    return Object.keys(map).sort();
  }, [catalog]);

  const filteredLibrary = useMemo(() => {
    return catalog.filter((ex) => {
      if (libEquipment !== 'ALL' && ex.equipamiento !== libEquipment)
        return false;
      if (libMuscle !== 'ALL' && ex.grupoMuscular !== libMuscle) return false;
      if (libSearch.trim()) {
        const q = normalizeExerciseKey(libSearch);
        const matchName = normalizeExerciseKey(ex.nombre).includes(q);
        const matchMuscle = normalizeExerciseKey(
          formatMuscleLabel(ex.grupoMuscular),
        ).includes(q);
        const matchEquip = normalizeExerciseKey(ex.equipamiento).includes(q);
        if (!matchName && !matchMuscle && !matchEquip) return false;
      }
      return true;
    });
  }, [catalog, libEquipment, libMuscle, libSearch]);

  const activeItemsForSummary =
    viewMode === 'detail' && selectedRoutineDetail
      ? selectedRoutineDetail.routine.items || []
      : routineItems;

  const summaryMetrics = useMemo(() => {
    const totalExercises = activeItemsForSummary.length;
    const totalSets = activeItemsForSummary.reduce(
      (acc, it) => acc + (Array.isArray(it.series) ? it.series.length : 0),
      0,
    );

    const totalSeconds = activeItemsForSummary.reduce((acc, it) => {
      const setsCount = Array.isArray(it.series) ? it.series.length : 0;
      const rest = Number(it.descansoSegundos ?? 150);
      return acc + setsCount * (45 + rest);
    }, 0);

    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.max(1, Math.round((totalSeconds % 3600) / 60));
    const durationLabel =
      totalSets === 0 ? '0min' : hrs > 0 ? `${hrs}h ${mins}min` : `${mins}min`;

    const muscleMap: { [m: string]: number } = {};
    activeItemsForSummary.forEach((it) => {
      const mLabel = formatMuscleLabel(it.grupoMuscular);
      const count = Array.isArray(it.series) ? it.series.length : 1;
      muscleMap[mLabel] = (muscleMap[mLabel] || 0) + count;
    });

    const muscleBreakdown = Object.entries(muscleMap)
      .map(([muscle, sets]) => ({
        muscle,
        sets,
        pct: totalSets > 0 ? Math.round((sets / totalSets) * 100) : 0,
      }))
      .sort((a, b) => b.sets - a.sets);

    return { totalExercises, totalSets, durationLabel, muscleBreakdown };
  }, [activeItemsForSummary]);

  if (loading) {
    return (
      <RutinasSkeleton />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className={styles.pageContainer}>
      <Navbar onLogout={async () => auth.signOut()} />

      <main className={`${styles.mainContainer} fg-page-enter`}>
        {/* =================================================================
            1. SECCIÓN SUPERIOR: TARJETAS COMPACTAS DE "MIS RUTINAS" Y "RECOMENDADAS"
           ================================================================= */}
        <section className={styles.topRoutinesDeck} data-tour="rutinas-deck">
          <div className={styles.deckColumnCard}>
            <div className={styles.deckHeaderRow}>
              <div>
                <span className={styles.deckKicker}>PLANIFICACIÓN PERSONAL</span>
                <h2 className={styles.deckTitle}>
                  Mis Rutinas ({myRutinas.length}/5)
                </h2>
              </div>

              <button
                type="button"
                className={styles.newRoutineGoldBtn}
                data-tour="rutinas-nueva"
                onClick={startNewRoutine}
              >
                <Plus size={16} /> Nueva rutina
              </button>
            </div>

            {myRutinas.length > 0 ? (
              <motion.div className={styles.compactCardsGrid}>
                <AnimatePresence initial={false} mode="popLayout">
                {myRutinas.map((rut) => {
                  const previewNames = (rut.items || [])
                    .map((i) => i.nombre)
                    .join(', ');
                  const isBeingEdited =
                    viewMode === 'builder' && editingRoutineId === rut.id;
                  const isBeingViewed =
                    viewMode === 'detail' &&
                    selectedRoutineDetail?.routine.id === rut.id;

                  const isHighlighted = highlightRoutineId === rut.id;

                  return (
                    <motion.div
                      key={rut.id}
                      layout
                      initial={{ opacity: 0, scale: 0.85, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{
                        opacity: 0,
                        scale: 0.8,
                        x: -30,
                        filter: 'blur(3px)',
                        transition: { duration: 0.28, ease: [0.4, 0, 1, 1] },
                      }}
                      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                      className={styles.routineCardMotionWrap}
                    >
                    <div
                      className={`${styles.gradientRoutineCard} ${
                        isBeingEdited || isBeingViewed
                          ? styles.gradientRoutineCardActive
                          : ''
                      } ${isHighlighted ? styles.routineCardJustSaved : ''}`}
                      onClick={() => openRoutineDetailView(rut, false)}
                    >
                      <div className={styles.routineCardLeft}>
                        <div className={styles.yellowDumbbellBadge}>
                          <Dumbbell size={20} color="var(--fg-gold-text)" />
                        </div>
                        <div className={styles.routineCardInfo}>
                          <h4>{rut.nombre}</h4>
                          <p>
                            {previewNames ||
                              `${rut.items?.length || 0} ejercicios configurados`}
                          </p>
                        </div>
                      </div>

                      <div
                        className={styles.routineCardActions}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className={styles.circleActionBtn}
                          onClick={() => startEditRoutine(rut)}
                          title="Editar rutina"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className={styles.circleActionBtn}
                          onClick={() => openRoutineDetailView(rut, false)}
                          title="Ver desglose de rutina"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          className={styles.circleDeleteBtn}
                          onClick={() => handleDeleteRoutine(rut.id, rut.nombre)}
                          title="Eliminar rutina"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                className={styles.emptyDeckBox}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Dumbbell size={22} color="var(--fg-gold-text)" />
                <span>
                  Aún no tienes rutinas guardadas. Usa el creador estilo Hevy
                  abajo para armar la primera.
                </span>
              </motion.div>
            )}
          </div>

          <div className={styles.deckColumnCard} data-tour="rutinas-recomendadas">
            <div className={styles.deckHeaderRow}>
              <div>
                <span className={styles.deckKicker}>SELECCIÓN FRAMEGYM</span>
                <h2 className={styles.deckTitle}>
                  Recomendadas ({recomendadas.length})
                </h2>
              </div>

              <button
                type="button"
                className={styles.iconRefreshBtn}
                onClick={fetchRecomendadas}
                title="Actualizar rutinas recomendadas"
              >
                <RefreshCw size={15} />
              </button>
            </div>

            {recomendadas.length > 0 ? (
              <div className={styles.compactCardsGrid}>
                {recomendadas.map((rec) => {
                  const previewNames = (rec.items || [])
                    .map((i) => i.nombre)
                    .join(', ');
                  return (
                    <div
                      key={rec.id}
                      className={styles.gradientRoutineCard}
                      onClick={() => openRoutineDetailView(rec, true)}
                    >
                      <div className={styles.routineCardLeft}>
                        <div className={styles.yellowDumbbellBadge}>
                          <Dumbbell size={20} color="var(--fg-gold-text)" />
                        </div>
                        <div className={styles.routineCardInfo}>
                          <h4>{rec.nombre}</h4>
                          <p>
                            {`${rec.items?.length || 0} ejercicios · ${previewNames}`}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={styles.verGoldPillBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          openRoutineDetailView(rec, true);
                        }}
                      >
                        VER
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={styles.emptyDeckBox}>
                <span>No hay rutinas recomendadas disponibles.</span>
              </div>
            )}
          </div>
        </section>

        {/* =================================================================
            2. VISTA DETALLE DE RUTINA ESTILO HEVY
           ================================================================= */}
        <AnimatePresence mode="wait" initial={false}>
        {viewMode === 'detail' && selectedRoutineDetail ? (
          <motion.section
            key={`detail-${selectedRoutineDetail.routine.id}`}
            className={styles.hevyWorkspaceGrid}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14, transition: { duration: 0.18 } }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.hevyMainColumn}>
              <div className={styles.hevyTopActionHeader}>
                <div className={styles.hevyBackTitleGroup}>
                  <button
                    type="button"
                    className={styles.backIconBtn}
                    onClick={() => {
                      setViewMode('builder');
                      setSectionNonce((n) => n + 1);
                    }}
                  >
                    <ArrowLeft size={20} />
                  </button>
                  <h1>{selectedRoutineDetail.routine.nombre}</h1>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  {selectedRoutineDetail.isRecommended ? (
                    <button
                      type="button"
                      className={styles.hevyPrimaryGoldBtn}
                      onClick={() =>
                        handleQuickRoutineAction(
                          'save_reco_to_my_rutinas',
                          selectedRoutineDetail.routine.id,
                        )
                      }
                    >
                      <Download size={16} /> Importar a Mis Rutinas
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.hevyPrimaryGoldBtn}
                      onClick={() =>
                        startEditRoutine(selectedRoutineDetail.routine)
                      }
                    >
                      <Pencil size={15} /> Editar rutina
                    </button>
                  )}
                </div>
              </div>

              <motion.div
                className={styles.hevyDetailExercisesCard}
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: {
                    transition: { staggerChildren: 0.06, delayChildren: 0.1 },
                  },
                }}
              >
                {(selectedRoutineDetail.routine.items || []).map((it, idx) => {
                  const catalogGif = resolveCatalogGif(it);
                  const setsCount = Array.isArray(it.series)
                    ? it.series.length
                    : 0;
                  const repsList = (it.series || []).map((s) =>
                    Number(s.reps || 0),
                  );
                  const minReps =
                    repsList.length > 0 ? Math.min(...repsList) : 0;
                  const maxReps =
                    repsList.length > 0 ? Math.max(...repsList) : 0;
                  const repsRangeText =
                    minReps === maxReps
                      ? `${maxReps} repeticiones`
                      : `${minReps}-${maxReps} repeticiones`;

                  return (
                    <motion.div
                      key={idx}
                      className={styles.hevyDetailExerciseRow}
                      variants={{
                        hidden: { opacity: 0, x: -18 },
                        show: { opacity: 1, x: 0 },
                      }}
                      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                    >
                      <ExerciseGifAvatar
                        src={catalogGif}
                        fallbackSrc={it.mediaUrl}
                        alt={it.nombre}
                        size="large"
                      />

                      <div className={styles.hevyDetailExerciseInfo}>
                        <h3>{it.nombre}</h3>
                        <div className={styles.hevyDetailSubRow}>
                          <span>
                            {setsCount} series · {repsRangeText}
                          </span>
                          <span className={styles.hevyRestInline}>
                            <Timer size={13} /> Descansa{' '}
                            {formatRestHuman(it.descansoSegundos)}
                          </span>
                        </div>
                        {it.nota && (
                          <p className={styles.hevyPinnedNotePreview}>
                            {it.nota}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>

            <aside className={styles.hevySidebarColumn}>
              <div className={styles.hevyCreatorCard}>
                <div className={styles.hevyCreatorRow}>
                  {userPhoto ? (
                    <img
                      src={userPhoto}
                      alt={username}
                      className={styles.hevyCreatorAvatar}
                    />
                  ) : (
                    <div className={styles.hevyCreatorAvatarFallback}>
                      <Dumbbell size={18} color="var(--fg-gold-text)" />
                    </div>
                  )}
                  <div>
                    <span>Creado por</span>
                    <strong>
                      {selectedRoutineDetail.isRecommended
                        ? 'FrameGym Oficial'
                        : username}
                    </strong>
                  </div>
                </div>

                {!selectedRoutineDetail.isRecommended && (
                  <button
                    type="button"
                    className={styles.hevyFullWidthGoldBtn}
                    onClick={() =>
                      startEditRoutine(selectedRoutineDetail.routine)
                    }
                  >
                    Editar rutina
                  </button>
                )}

                <button
                  type="button"
                  className={styles.hevyFullWidthSecondaryBtn}
                  onClick={() =>
                    handleQuickRoutineAction(
                      'send_pdf_email',
                      selectedRoutineDetail.routine.id,
                      selectedRoutineDetail.isRecommended
                        ? 'rutinas_recomendadas'
                        : 'rutinas',
                    )
                  }
                >
                  <Mail size={15} /> Enviar rutina en PDF a mi correo
                </button>
              </div>

              <RoutineSummaryPanel
                key={selectedRoutineDetail.routine.id}
                items={selectedRoutineDetail.routine.items || []}
                totalExercises={summaryMetrics.totalExercises}
                totalSets={summaryMetrics.totalSets}
                durationLabel={summaryMetrics.durationLabel}
                muscleBreakdown={summaryMetrics.muscleBreakdown}
              />
            </aside>
          </motion.section>
        ) : (
          /* =================================================================
              3. FORMULARIO CREADOR / EDITOR DE RUTINAS ESTILO HEVY
             ================================================================= */
          <motion.section
            key={`builder-${editingRoutineId || 'new'}-${sectionNonce}`}
            ref={builderSectionRef}
            className={styles.hevyWorkspaceGrid}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14, transition: { duration: 0.18 } }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.hevyMainColumn}>
              <div className={styles.hevyTopActionHeader}>
                <div className={styles.hevyBackTitleGroup}>
                  {editingRoutineId && (
                    <button
                      type="button"
                      className={styles.backIconBtn}
                      onClick={startNewRoutine}
                      title="Volver a crear nueva rutina"
                    >
                      <ArrowLeft size={20} />
                    </button>
                  )}
                  <h1>
                    {editingRoutineId ? 'Editar rutina' : 'Crear nueva rutina'}
                  </h1>
                  {editingRoutineId && (
                    <span className={styles.editingModeBadge}>
                      <Pencil size={11} /> Editando
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={saving || saveSuccess}
                  onClick={handleSaveRoutine}
                  className={`${styles.hevyPrimaryGoldBtn} ${
                    saveSuccess ? styles.hevySaveBtnSuccess : ''
                  }`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={saveSuccess ? 'ok' : saving ? 'saving' : 'idle'}
                      className={styles.saveBtnLabel}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.16 }}
                    >
                      {saveSuccess ? (
                        <>
                          <Check size={16} strokeWidth={3} />
                          {editingRoutineId ? '¡Actualizada!' : '¡Guardada!'}
                        </>
                      ) : saving ? (
                        <>
                          <Loader2 size={16} className={styles.spinIcon} />
                          Guardando...
                        </>
                      ) : editingRoutineId ? (
                        'Actualizar rutina'
                      ) : (
                        'Guardar rutina'
                      )}
                    </motion.span>
                  </AnimatePresence>
                </button>
              </div>

              <div className={styles.hevyTitleBlock}>
                <div className={styles.hevyLabelRow}>
                  <label>Título de la rutina</label>
                  <span>{routineTitle.length}/45 caracteres</span>
                </div>
                <input
                  type="text"
                  maxLength={45}
                  placeholder="Ej: PUSH / Día A: Torso / Pierna Hipertrofia"
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  className={styles.hevyRoutineTitleInput}
                />
              </div>

              {routineItems.length > 0 ? (
                <div className={styles.hevyBuilderExercisesList}>
                  {routineItems.map((item, exIdx) => {
                    const catalogGif = resolveCatalogGif(item);
                    const itemKey =
                      item.localId || `${item.exerciseId}-${exIdx}`;
                    const isBeingDragged = draggingExIdx === exIdx;
                    const isDragTarget =
                      dragOverExIdx === exIdx && draggingExIdx !== exIdx;
                    const enterDelay =
                      Date.now() < bulkEnterUntilRef.current
                        ? Math.min(exIdx, 8) * 60
                        : 0;

                    return (
                      <article
                        key={itemKey}
                        ref={(el: HTMLElement | null) => {
                          if (el) {
                            cardNodesMapRef.current[itemKey] = el;
                          } else {
                            delete cardNodesMapRef.current[itemKey];
                          }
                        }}
                        draggable
                        onDragStart={(e) => handleExerciseDragStart(e, exIdx)}
                        onDragOver={(e) => handleExerciseDragOver(e, exIdx)}
                        onDrop={handleExerciseDragEnd}
                        onDragEnd={handleExerciseDragEnd}
                        className={`${styles.hevyExerciseBuilderCard} ${
                          styles.builderCardEnter
                        } ${
                          isBeingDragged
                            ? styles.hevyExerciseBuilderCardDragging
                            : ''
                        } ${
                          isDragTarget
                            ? styles.hevyExerciseBuilderCardDragOver
                            : ''
                        } ${
                          removingKeys[itemKey] ? styles.builderCardRemoving : ''
                        }`}
                        style={
                          enterDelay
                            ? ({ animationDelay: `${enterDelay}ms` } as React.CSSProperties)
                            : undefined
                        }
                      >
                        <div className={styles.hevyExCardHeader}>
                          <div className={styles.hevyExHeaderLeft}>
                            <div
                              className={styles.hevyDragGripHandle}
                              title="Arrastra hacia arriba o abajo para cambiar el orden del ejercicio"
                            >
                              <GripVertical size={19} />
                            </div>
                            <ExerciseGifAvatar
                              src={catalogGif}
                              fallbackSrc={item.mediaUrl}
                              alt={item.nombre}
                              size="medium"
                              flyRole="target"
                            />
                            <div>
                              <h3>{item.nombre}</h3>
                              <span className={styles.hevyExSubTag}>
                                {formatMuscleLabel(item.grupoMuscular)} •{' '}
                                {item.equipamiento}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            className={styles.hevyRemoveExerciseBtn}
                            onClick={() =>
                              handleRemoveExerciseFromBuilder(exIdx, itemKey)
                            }
                            title="Quitar ejercicio de la rutina"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className={styles.hevyNoteBlock}>
                          <label>Nota</label>
                          <textarea
                            rows={2}
                            placeholder="Añadir nota fijada"
                            value={item.nota || ''}
                            onChange={(e) =>
                              handleUpdateExerciseField(
                                exIdx,
                                'nota',
                                e.target.value,
                              )
                            }
                            className={styles.hevyNoteTextarea}
                          />
                        </div>

                        <div className={styles.hevyRestBlock}>
                          <label>Temporizador de descanso:</label>
                          <select
                            value={Number(item.descansoSegundos ?? 180)}
                            onChange={(e) =>
                              handleUpdateExerciseField(
                                exIdx,
                                'descansoSegundos',
                                Number(e.target.value),
                              )
                            }
                            className={styles.hevyRestSelect}
                          >
                            {REST_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={styles.hevySetsTable}>
                          <div className={styles.hevySetsHeaderRow}>
                            <span>SERIE</span>
                            <span>TIPO</span>
                            <span style={{ textAlign: 'center' }}>KG</span>
                            <span style={{ textAlign: 'center' }}>
                              REPETICIONES
                            </span>
                            <span />
                          </div>

                          {(item.series || []).map((serie, setIdx) => (
                            <div key={setIdx} className={styles.hevySetInputRow}>
                              <div className={styles.hevySetNumBadge}>
                                {serie.tipo === 'calentamiento'
                                  ? 'C'
                                  : serie.tipo === 'drop_set'
                                  ? 'D'
                                  : setIdx + 1}
                              </div>

                              <select
                                value={serie.tipo || 'efectiva'}
                                onChange={(e) =>
                                  handleSetChange(
                                    exIdx,
                                    setIdx,
                                    'tipo',
                                    e.target.value,
                                  )
                                }
                                className={styles.hevySetTypeSelect}
                              >
                                <option value="efectiva">Efectiva</option>
                                <option value="calentamiento">
                                  Calentamiento
                                </option>
                                <option value="drop_set">Drop Set</option>
                              </select>

                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={serie.kg}
                                onChange={(e) =>
                                  handleSetChange(
                                    exIdx,
                                    setIdx,
                                    'kg',
                                    e.target.value,
                                  )
                                }
                                className={styles.hevyPillNumberInput}
                              />

                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={serie.reps}
                                onChange={(e) =>
                                  handleSetChange(
                                    exIdx,
                                    setIdx,
                                    'reps',
                                    e.target.value,
                                  )
                                }
                                className={styles.hevyPillNumberInput}
                              />

                              <button
                                type="button"
                                className={styles.hevyRemoveSetCross}
                                onClick={() =>
                                  handleRemoveSetFromExercise(exIdx, setIdx)
                                }
                                title="Eliminar serie"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          className={styles.hevyAddSerieBarBtn}
                          onClick={() => handleAddSetToExercise(exIdx)}
                        >
                          <Plus size={15} /> Agregar Serie
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <motion.div
                  className={styles.hevyEmptyBuilderBox}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3 }}
                >
                  <span className={styles.emptyBuilderIconFloat}>
                    <Dumbbell size={36} color="var(--fg-gold-text)" />
                  </span>
                  <h3>Tu rutina está vacía</h3>
                  <p>
                    Haz clic en el botón <strong>+</strong> de cualquier
                    ejercicio en la <strong>Biblioteca</strong> de la derecha
                    para añadirlo a tu rutina.
                  </p>
                </motion.div>
              )}
            </div>

            {/* COLUMNA DERECHA: RESUMEN + BIBLIOTECA CON GIFS ESTILO HEVY */}
            <aside className={styles.hevySidebarColumn}>
              <div className={styles.hevySummaryCompactCard}>
                <div className={styles.hevySummaryCompactLeft}>
                  <h3>Resumen</h3>
                  <div className={styles.hevySummaryCompactMetrics}>
                    <div>
                      <span>Ejercicios</span>
                      <strong
                        key={`ex-${summaryMetrics.totalExercises}`}
                        className={styles.metricBump}
                      >
                        {summaryMetrics.totalExercises}
                      </strong>
                    </div>
                    <div>
                      <span>Series totales</span>
                      <strong
                        key={`sets-${summaryMetrics.totalSets}`}
                        className={styles.metricBump}
                      >
                        {summaryMetrics.totalSets}
                      </strong>
                    </div>
                    <div>
                      <span>Tiempo est.</span>
                      <strong
                        key={`dur-${summaryMetrics.durationLabel}`}
                        className={styles.metricBump}
                      >
                        {summaryMetrics.durationLabel}
                      </strong>
                    </div>
                  </div>
                </div>

                <div ref={summaryBadgeRef} className={styles.hevyAnatomyBadge}>
                  <Layers size={24} color="var(--fg-gold-text)" />
                </div>
              </div>

              <div className={styles.hevyLibraryCard}>
                <div className={styles.hevyLibraryHeader}>
                  <h3>Biblioteca</h3>
                  <button
                    type="button"
                    className={styles.customExLinkBtn}
                    onClick={() => setIsCustomExModalOpen(true)}
                  >
                    <Plus size={14} /> Ejercicio personalizado
                  </button>
                </div>

                <div className={styles.hevyLibraryFilters}>
                  <FancySelect
                    size="sm"
                    ariaLabel="Filtrar por equipamiento"
                    icon={<Dumbbell size={15} />}
                    value={libEquipment}
                    onChange={setLibEquipment}
                    options={[
                      { value: 'ALL', label: 'Todo el equipamiento' },
                      ...equipmentOptions.map((eq) => ({ value: eq, label: eq })),
                    ]}
                  />

                  <FancySelect
                    size="sm"
                    ariaLabel="Filtrar por músculo"
                    icon={<Target size={15} />}
                    value={libMuscle}
                    onChange={setLibMuscle}
                    options={[
                      { value: 'ALL', label: 'Todos los músculos' },
                      ...muscleOptions.map((m) => ({
                        value: m,
                        label: formatMuscleLabel(m),
                        text: formatMuscleLabel(m),
                      })),
                    ]}
                  />

                  <div className={styles.hevyLibSearchInputWrap}>
                    <Search size={15} color="var(--fg-text-muted)" />
                    <input
                      type="text"
                      placeholder="Buscar ejercicios..."
                      value={libSearch}
                      onChange={(e) => setLibSearch(e.target.value)}
                    />
                    {libSearch && (
                      <button
                        type="button"
                        onClick={() => setLibSearch('')}
                        className={styles.clearLibSearchBtn}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.hevyLibraryScrollList}>
                  {filteredLibrary.map((ex) => {
                    const catalogGif = resolveCatalogGif({
                      exerciseId: ex.id,
                      nombre: ex.nombre,
                      mediaUrl: ex.mediaUrl,
                    });
                    return (
                      <div
                        key={ex.id}
                        className={styles.hevyLibraryItemRow}
                        onClick={(e) =>
                          handleAddExerciseFromLibrary(ex, e.currentTarget)
                        }
                      >
                        <button
                          type="button"
                          className={styles.hevyLibPlusCircle}
                          title="Agregar ejercicio a la rutina"
                        >
                          <Plus size={14} strokeWidth={3} />
                        </button>

                        <ExerciseGifAvatar
                          src={catalogGif}
                          fallbackSrc={ex.mediaUrl}
                          alt={ex.nombre}
                          size="small"
                          flyRole="src"
                        />

                        <div className={styles.hevyLibItemText}>
                          <strong>{ex.nombre}</strong>
                          <span>{formatMuscleLabel(ex.grupoMuscular)}</span>
                        </div>
                      </div>
                    );
                  })}

                  {filteredLibrary.length === 0 && (
                    <p className={styles.emptyLibText}>
                      No se encontraron ejercicios con esos filtros.
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </motion.section>
        )}
        </AnimatePresence>
      </main>

      {/* MODAL PARA CREAR EJERCICIO PERSONALIZADO RÁPIDO */}
      {isCustomExModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsCustomExModalOpen(false)}
        >
          <div
            className={styles.customExModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.customExModalHeader}>
              <h3>Añadir Ejercicio Personalizado</h3>
              <button
                type="button"
                onClick={() => setIsCustomExModalOpen(false)}
                className={styles.closeModalBtn}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateCustomExerciseInRoutine}
              className={styles.customExModalForm}
            >
              <div>
                <label>Nombre del Ejercicio</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Press Francés en Polea Baja"
                  value={customExForm.nombre}
                  onChange={(e) =>
                    setCustomExForm({ ...customExForm, nombre: e.target.value })
                  }
                />
              </div>

              <div>
                <label>Grupo Muscular</label>
                <select
                  value={customExForm.grupoMuscular}
                  onChange={(e) =>
                    setCustomExForm({
                      ...customExForm,
                      grupoMuscular: e.target.value,
                    })
                  }
                >
                  {Object.entries(MUSCLE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label>Equipamiento</label>
                <select
                  value={customExForm.equipamiento}
                  onChange={(e) =>
                    setCustomExForm({
                      ...customExForm,
                      equipamiento: e.target.value,
                    })
                  }
                >
                  <option value="Mancuerna">Mancuerna</option>
                  <option value="Barra">Barra</option>
                  <option value="Máquina">Máquina</option>
                  <option value="Polea">Polea</option>
                  <option value="Peso Corporal">Peso Corporal</option>
                  <option value="Kettlebell">Kettlebell</option>
                  <option value="Banda Elástica">Banda Elástica</option>
                </select>
              </div>

              <div className={styles.customExModalFooter}>
                <button
                  type="button"
                  onClick={() => setIsCustomExModalOpen(false)}
                  className={styles.hevyFullWidthSecondaryBtn}
                >
                  Cancelar
                </button>
                <button type="submit" className={styles.hevyPrimaryGoldBtn}>
                  Añadir a la Rutina
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN PARA ELIMINAR RUTINA */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            className={styles.modalOverlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <motion.div
              className={styles.deleteConfirmModal}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-routine-title"
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <motion.div
                className={styles.deleteConfirmIcon}
                initial={{ rotate: -12, scale: 0.6 }}
                animate={{ rotate: [0, -10, 10, -6, 0], scale: 1 }}
                transition={{ duration: 0.55, delay: 0.08 }}
              >
                <Trash2 size={24} />
              </motion.div>
              <h3 id="delete-routine-title">¿Eliminar esta rutina?</h3>
              <p>
                Vas a eliminar <strong>“{deleteTarget.nombre}”</strong> de Mis
                Rutinas. Esta acción no se puede deshacer.
              </p>
              <div className={styles.deleteConfirmActions}>
                <button
                  type="button"
                  className={styles.hevyFullWidthSecondaryBtn}
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  autoFocus
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={styles.deleteConfirmDangerBtn}
                  onClick={confirmDeleteRoutine}
                  disabled={deleting}
                >
                  {deleting ? (
                    <>
                      <Loader2 size={15} className={styles.spinIcon} />{' '}
                      Eliminando...
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={15} /> Sí, eliminar
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TU COMPONENTE ORIGINAL DE FRAMEBOT SIN MODIFICAR */}
      <FrameBotChat userName={username} />

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      <Footer />
    </div>
    </MotionConfig>
  );
}