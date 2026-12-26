'use client';

import React, {
  useEffect,
  useState,
  useMemo,
  Suspense,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { watchDirectory } from '@/lib/services/directory.api';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDocsCached } from '@/lib/firestoreCache';
import { WikiMuscleApi } from '@/lib/services/wiki-muscle.api';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import styles from './Comunidad.module.css';

import {
  Dumbbell,
  ThumbsUp,
  Heart,
  MessageCircle,
  Share,
  Bookmark,
  Search,
  ArrowLeft,
  Trash2,
  Plus,
  User as UserIcon,
  Award,
  X,
  MoreHorizontal,
  CornerDownRight,
  Calendar,
  Camera,
  Timer,
  BookmarkCheck,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import ComunidadSkeleton from './ComunidadSkeleton';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const COL_PROFILES = 'community_profiles';
const COL_POSTS = 'community_posts';
const COL_FOLLOWS = 'community_follows';
const COL_NOTIFICATIONS = 'community_notifications';
const SUBCOL_COMMENTS = 'comments';
const COL_RUTINAS = 'rutinas';

interface WorkoutSet {
  numeroSerie: number;
  tipo: string;
  kg: number;
  reps: number;
  isPr?: boolean;
}

interface WorkoutExercise {
  exerciseId: string;
  nombre: string;
  grupoMuscular: string;
  equipamiento: string;
  descansoSegundos: number;
  mediaUrl?: string;
  nota?: string;
  series: WorkoutSet[];
}

interface CommunityRoutineDoc {
  id: string;
  ownerUid: string;
  nombre: string;
  descripcion: string;
  items: WorkoutExercise[];
  createdAtMs: number;
}

interface CommunityComment {
  id: string;
  postId: string;
  userId: string;
  userFullName: string;
  userUsername: string;
  displayUsername: string;
  userPhotoUrl: string;
  text: string;
  parentId: string;
  replyToUsername: string;
  likesUserIds: string[];
  createdAtMs: number;
}

interface CommunityPost {
  id: string;
  userId: string;
  userFullName: string;
  userUsername: string;
  displayUsername: string;
  userPhotoUrl: string;
  sucursalNombre: string;
  title: string;
  customPhotoUrl: string;
  duracionSegundos: number;
  volumenTotalKg: number;
  seriesTotales: number;
  ejercicios: WorkoutExercise[];
  likesUserIds: string[];
  commentsCount: number;
  createdAtMs: number;
}

interface CommunityProfile {
  uid: string;
  nombre: string;
  apellido: string;
  displayName: string;
  username: string;
  displayUsername: string;
  biografia: string;
  photoUrl: string;
  sucursalNombre: string;
  workoutsCount: number;
}

interface EnrichedCommunityProfile extends CommunityProfile {
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  followsMe: boolean;
}

interface FollowRelation {
  id: string;
  followerUid: string;
  followedUid: string;
  createdAtMs: number;
}

function normalizeSearchText(str?: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function normalizeExerciseKey(str?: string): string {
  return normalizeSearchText(str)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function stripParentheses(str?: string): string {
  return String(str || '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();
}

function normalizeGifUrl(rawUrl?: string): string {
  let clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (clean.includes('github.com') && clean.includes('/blob/')) {
    clean = clean
      .replace('https://github.com/', 'https://raw.githubusercontent.com/')
      .replace('http://github.com/', 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }
  return clean;
}

function parseTimestampMs(raw: any): number {
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?._seconds === 'number') return raw._seconds * 1000;
  const parsed = new Date(raw).getTime();
  return isNaN(parsed) ? 0 : parsed;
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

function formatHevyRelativeDate(ms: number): string {
  if (!ms) return 'Reciente';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'hace unos segundos';
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)} minutos`;

  const d = new Date(ms);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  const timeStr = d.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (d.toDateString() === now.toDateString()) {
    return `hace ${Math.floor(diffSec / 3600)} horas`;
  }
  if (d.toDateString() === yesterday.toDateString()) {
    return `Ayer a las ${timeStr}`;
  }
  return `${d.toLocaleDateString('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}, ${timeStr}`;
}

async function compressFileToDataUrl(file: File): Promise<string> {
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
        if (!ctx) return reject(new Error('Error procesando imagen'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// URLs de GIF que ya terminaron de cargar en esta sesión (evita volver a mostrar el skeleton)
const LOADED_GIF_CACHE: Record<string, boolean> = {};

function ExerciseGifAvatar({
  src,
  fallbackSrc,
  alt,
  size = 'small',
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  size?: 'small' | 'large';
}) {
  const candidates = useMemo(() => {
    const list = [normalizeGifUrl(src), normalizeGifUrl(fallbackSrc)].filter(
      Boolean,
    );
    return Array.from(new Set(list));
  }, [src, fallbackSrc]);
  const candidatesKey = candidates.join('|');

  // El estado se guarda junto a la lista de URLs a la que pertenece. Así, cuando
  // el diccionario del Atlas termina de cargar y cambia el src, el estado se
  // reinicia en el mismo render (sin un useEffect que pueda pisar un onLoad ya
  // disparado, que era lo que dejaba los GIF invisibles en la primera visita).
  const [state, setState] = useState({
    key: candidatesKey,
    idx: 0,
    failed: false,
  });
  if (state.key !== candidatesKey) {
    setState({ key: candidatesKey, idx: 0, failed: false });
  }
  const candidateIdx = state.key === candidatesKey ? state.idx : 0;
  const hasError = state.key === candidatesKey ? state.failed : false;
  const activeUrl = candidates[candidateIdx] || '';

  const [loadedUrl, setLoadedUrl] = useState('');
  const isLoaded = Boolean(
    activeUrl && (loadedUrl === activeUrl || LOADED_GIF_CACHE[activeUrl]),
  );
  const markLoaded = (url: string) => {
    LOADED_GIF_CACHE[url] = true;
    setLoadedUrl(url);
  };

  // Imágenes servidas desde caché pueden completar antes de que React enganche
  // onLoad: al montar el <img> comprobamos su estado real.
  const imgRef = (el: HTMLImageElement | null) => {
    if (
      el &&
      activeUrl &&
      !LOADED_GIF_CACHE[activeUrl] &&
      el.complete &&
      el.naturalWidth > 0
    ) {
      LOADED_GIF_CACHE[activeUrl] = true;
      queueMicrotask(() => setLoadedUrl(activeUrl));
    }
  };

  const containerClass =
    size === 'large'
      ? styles.hevyExerciseGifCircle
      : styles.miniHevyThumbCircle;
  const iconSize = size === 'large' ? 22 : 16;

  if (!activeUrl || hasError) {
    return (
      <div className={`${containerClass} ${styles.gifFallbackCircle}`}>
        <Dumbbell size={iconSize} color="var(--fg-gold-text)" />
      </div>
    );
  }

  const isVideo =
    activeUrl.toLowerCase().includes('.mp4') ||
    activeUrl.toLowerCase().includes('.webm');

  const handleMediaError = () => {
    setState((prev) =>
      prev.idx + 1 < candidates.length
        ? { ...prev, idx: prev.idx + 1 }
        : { ...prev, failed: true },
    );
  };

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
          key={activeUrl}
          src={activeUrl}
          className={styles.hevyExerciseGifImg}
          muted
          loop
          autoPlay
          playsInline
          onLoadedData={() => markLoaded(activeUrl)}
          onError={handleMediaError}
        />
      ) : (
        <img
          key={activeUrl}
          ref={imgRef}
          src={activeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={() => markLoaded(activeUrl)}
          onError={handleMediaError}
          className={styles.hevyExerciseGifImg}
        />
      )}
    </div>
  );
}

/**
 * Envuelve un icono y lo hace "estallar" (pop + anillo + partículas) cada vez
 * que `active` pasa de false a true (me gusta, guardar, etc.).
 */
function BurstIcon({
  active,
  color = 'var(--fg-gold-text)',
  children,
}: {
  active: boolean;
  color?: string;
  children: React.ReactNode;
}) {
  // Estado derivado: detectamos el paso false → true durante el render
  const [prevActive, setPrevActive] = useState(active);
  const [burst, setBurst] = useState(0);
  if (active !== prevActive) {
    setPrevActive(active);
    if (active) setBurst((b) => b + 1);
  }

  return (
    <span
      className={styles.burstIconWrap}
      style={{ '--burst-color': color } as React.CSSProperties}
    >
      <motion.span
        key={burst}
        className={styles.burstIconInner}
        initial={false}
        animate={
          burst > 0
            ? { scale: [1, 1.45, 0.88, 1], rotate: [0, -14, 8, 0] }
            : { scale: 1, rotate: 0 }
        }
        transition={{ duration: 0.5, ease: 'easeOut' }}
      >
        {children}
      </motion.span>
      {burst > 0 && (
        <span key={`fx-${burst}`} className={styles.burstFx} aria-hidden>
          <span className={styles.burstRing} />
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className={styles.burstParticle}
              style={{ '--angle': `${i * 60}deg` } as React.CSSProperties}
            />
          ))}
        </span>
      )}
    </span>
  );
}

/** Número que se desliza al cambiar (contadores de likes / comentarios). */
function AnimatedCount({ value }: { value: number }) {
  return (
    <span className={styles.animatedCountWrap}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 10, opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function UserAvatarCircle({
  photoUrl,
  name,
  size = 44,
  onClick,
}: {
  photoUrl?: string;
  name?: string;
  size?: number;
  onClick?: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  const cleanPhoto = String(photoUrl || '').trim();

  useEffect(() => {
    setImgErr(false);
  }, [cleanPhoto]);

  return (
    <div
      onClick={onClick}
      className={styles.userAvatarCircle}
      style={{
        width: size,
        height: size,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      {cleanPhoto && !imgErr ? (
        <img
          src={cleanPhoto}
          alt={name || 'Atleta'}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
        />
      ) : (
        <UserIcon size={Math.round(size * 0.48)} color="var(--fg-gold-text)" />
      )}
    </div>
  );
}

function FollowActionButton({
  isFollowing,
  followsMe,
  variant = 'pill',
  onClick,
}: {
  isFollowing: boolean;
  followsMe: boolean;
  variant?: 'pill' | 'fullWidth' | 'inline';
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  const label = isFollowing
    ? hovered
      ? 'Dejar de seguir'
      : 'Siguiendo'
    : followsMe
    ? 'Seguir también'
    : 'Seguir';

  if (variant === 'fullWidth') {
    return (
      <button
        type="button"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={onClick}
        className={
          isFollowing
            ? hovered
              ? styles.unfollowFullWidthBtn
              : styles.darkFullWidthBtn
            : styles.goldFullWidthBtn
        }
      >
        {label}
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={onClick}
        className={
          isFollowing
            ? hovered
              ? styles.unfollowInlineBtn
              : styles.followingInlineBtn
            : styles.followLinkBtn
        }
      >
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
      className={
        isFollowing
          ? hovered
            ? styles.modalUnfollowPillBtn
            : styles.modalFollowingPillBtn
          : styles.modalFollowGoldPillBtn
      }
    >
      {label}
    </button>
  );
}

function ComunidadContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // uids del directorio público (backend). El backend ya excluye admins y cuentas
  // eliminadas, así que un perfil de comunidad que no esté aquí no se sugiere ni se busca.
  const [directoryUids, setDirectoryUids] = useState<Set<string> | null>(null);
  const [profilesMap, setProfilesMap] = useState<
    Record<string, CommunityProfile>
  >({});
  const [followsList, setFollowsList] = useState<FollowRelation[]>([]);
  const [rawPosts, setRawPosts] = useState<CommunityPost[]>([]);
  const [allRoutines, setAllRoutines] = useState<CommunityRoutineDoc[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, CommunityComment[]>
  >({});
  const [myWorkouts, setMyWorkouts] = useState<any[]>([]);
  const [atlasMediaMap, setAtlasMediaMap] = useState<Record<string, string>>(
    {},
  );

  // Buscador y navegación de vistas
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedRoutine, setSelectedRoutine] =
    useState<CommunityRoutineDoc | null>(null);
  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(
    null,
  );

  // Modal de Seguidores / Seguidos estilo Instagram
  const [connectionsModal, setConnectionsModal] = useState<{
    uid: string;
    mode: 'followers' | 'following';
  } | null>(null);
  const [connectionsSearch, setConnectionsSearch] = useState('');

  // Comentarios, Hilos, Autocompletado de @menciones y Menú de eliminar
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {},
  );
  const [replyTargets, setReplyTargets] = useState<
    Record<
      string,
      {
        comment: CommunityComment;
        rootId: string;
        mentionUsername: string;
      } | null
    >
  >({});
  const [expandedThreads, setExpandedThreads] = useState<
    Record<string, boolean>
  >({});
  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(
    null,
  );
  const [mentionPickerState, setMentionPickerState] = useState<{
    postId: string;
    query: string;
  } | null>(null);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const [mentionFlashPostId, setMentionFlashPostId] = useState<string | null>(
    null,
  );
  // Comentarios plegados por defecto en el feed: solo se abren con el botón
  const [openCommentsByPost, setOpenCommentsByPost] = useState<
    Record<string, boolean>
  >({});
  const [publishPulse, setPublishPulse] = useState<Record<string, number>>({});
  const [savingRoutineKey, setSavingRoutineKey] = useState<string | null>(
    null,
  );

  // Visor Lightbox y Modal de compartir
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareCustomPhoto, setShareCustomPhoto] = useState<string>('');
  const [sharingWorkout, setSharingWorkout] = useState(false);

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

  useEffect(() => {
    const closeMenu = () => setOpenCommentMenuId(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const loadAtlasMediaDictionary = async () => {
    const map: Record<string, string> = {};
    const registerItem = (id: string, nombre: string, media: string) => {
      const cleanMedia = normalizeGifUrl(media);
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
        apiExercises.forEach((ex: any) =>
          registerItem(
            String(ex.id || ''),
            String(ex.nombre || ''),
            ex.mediaUrl || ex.gifUrl || ex.imagenUrl || '',
          ),
        );
      }
    } catch {}

    try {
      const snap = await getDocsCached('atlasmuscular');
      snap.forEach((d) => {
        const data = d.data() || {};
        registerItem(
          d.id,
          String(data.nombre || data.name || ''),
          data.mediaUrl || data.gifUrl || data.imagenUrl || '',
        );
      });
    } catch {}

    setAtlasMediaMap({ ...map });
  };

  const resolveExerciseGif = (ex: Partial<WorkoutExercise>): string => {
    const rawId = String(ex.exerciseId || '').trim();
    const rawName = String(ex.nombre || '').trim();
    const normId = normalizeExerciseKey(rawId);
    const normName = normalizeExerciseKey(rawName);
    const normBase = normalizeExerciseKey(stripParentheses(rawName));

    const direct =
      atlasMediaMap[rawId] ||
      atlasMediaMap[rawName.toLowerCase()] ||
      atlasMediaMap[normId] ||
      atlasMediaMap[normName] ||
      atlasMediaMap[normBase];

    if (direct) return direct;

    for (const [k, url] of Object.entries(atlasMediaMap)) {
      if (
        k.length > 4 &&
        (normName.includes(k) ||
          k.includes(normName) ||
          (normBase.length > 4 &&
            (normBase.includes(k) || k.includes(normBase))))
      ) {
        return url;
      }
    }
    return normalizeGifUrl(ex.mediaUrl);
  };

  const syncMyPublicProfileInFirestore = async (user: any) => {
    const uid = user.uid;
    try {
      const [userDocSnap, myWorkoutsSnap] = await Promise.all([
        getDoc(doc(db, 'users', uid)).catch(() => null),
        getDocs(
          query(collection(db, 'workoutHistory'), where('userId', '==', uid)),
        ).catch(() => null),
      ]);

      let nombre = '';
      let apellido = '';
      let username = '';
      let biografia = '';
      let photoUrl = '';
      let sucursalNombre = '';
      let legacyWorkoutsCount = 0;

      if (userDocSnap && userDocSnap.exists()) {
        const u = userDocSnap.data() || {};
        const pers = u.personalizacion || {};
        nombre = String(u.nombre || '').trim();
        apellido = String(u.apellido || '').trim();
        username = String(u.username || pers.username || '')
          .trim()
          .replace(/^@/, '');
        biografia = String(
          u.biografia || pers.biografia || u.profile?.biografia || '',
        ).trim();
        photoUrl = String(u.photoUrl || u.profile?.photoUrl || '').trim();
        legacyWorkoutsCount = Array.isArray(u.workoutHistory)
          ? u.workoutHistory.length
          : 0;
      }

      if (!nombre || !photoUrl || !username || !biografia) {
        try {
          const token = await user.getIdToken();
          const res = await apiFetch(`${API_URL}/progress`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const pData = await res.json();
            if (pData?.profile) {
              nombre = nombre || String(pData.profile.nombre || '').trim();
              apellido =
                apellido || String(pData.profile.apellido || '').trim();
              username =
                username ||
                String(pData.profile.username || '')
                  .trim()
                  .replace(/^@/, '');
              biografia =
                biografia || String(pData.profile.biografia || '').trim();
              photoUrl =
                photoUrl || String(pData.profile.photoUrl || '').trim();
              sucursalNombre =
                sucursalNombre ||
                String(pData.profile.sucursal?.nombre || '').trim();
            }
          }
        } catch {}
      }

      const displayName =
        `${nombre} ${apellido}`.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Atleta FrameGym';

      const finalUsername = username || displayName;

      const workoutsCount = Math.max(
        myWorkoutsSnap ? myWorkoutsSnap.size : 0,
        legacyWorkoutsCount,
      );

      const myProfilePayload: CommunityProfile = {
        uid,
        nombre: nombre || displayName,
        apellido,
        displayName,
        username: finalUsername,
        displayUsername: `@${finalUsername}`,
        biografia,
        photoUrl,
        sucursalNombre,
        workoutsCount,
      };

      setProfilesMap((prev) => ({
        ...prev,
        [uid]: { ...(prev[uid] || {}), ...myProfilePayload },
      }));

      await setDoc(
        doc(db, COL_PROFILES, uid),
        {
          ...myProfilePayload,
          updatedAtMs: Date.now(),
        },
        { merge: true },
      ).catch(() => {});
    } catch (e) {
      console.error('Error sincronizando perfil propio en comunidad:', e);
    }
  };

  useEffect(() => {
    let unsubProfiles: (() => void) | null = null;
    let unsubUsers: (() => void) | null = null;
    let unsubFollows: (() => void) | null = null;
    let unsubPosts: (() => void) | null = null;
    let unsubRoutines: (() => void) | null = null;
    let unsubMyWorkouts: (() => void) | null = null;
    // Un listener de comentarios por post, que se mantiene mientras el post
    // exista. Antes se cerraban y recreaban TODOS cada vez que cambiaba
    // cualquier post (por ejemplo un like), releyendo todos los comentarios.
    const commentUnsubs = new Map<string, () => void>();

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }
      setCurrentUser(user);
      loadAtlasMediaDictionary();
      await syncMyPublicProfileInFirestore(user);

      unsubProfiles = onSnapshot(
        collection(db, COL_PROFILES),
        (snap) => {
          setProfilesMap((prev) => {
            const next = { ...prev };
            snap.docs.forEach((d) => {
              const data = d.data() || {};
              const pUid = String(data.uid || d.id);
              const existing = next[pUid];
              const nombre = String(
                data.nombre || existing?.nombre || '',
              ).trim();
              const apellido = String(
                data.apellido || existing?.apellido || '',
              ).trim();
              const displayName = String(
                data.displayName ||
                  existing?.displayName ||
                  `${nombre} ${apellido}`.trim() ||
                  data.username ||
                  'Atleta FrameGym',
              );
              const cleanUsername = String(
                data.username || existing?.username || displayName,
              )
                .trim()
                .replace(/^@/, '');

              next[pUid] = {
                uid: pUid,
                nombre: nombre || displayName,
                apellido,
                displayName,
                username: cleanUsername,
                displayUsername: cleanUsername ? `@${cleanUsername}` : '',
                biografia: String(
                  existing?.biografia || data.biografia || '',
                ).trim(),
                photoUrl: String(
                  data.photoUrl || existing?.photoUrl || '',
                ).trim(),
                sucursalNombre: String(
                  data.sucursalNombre || existing?.sucursalNombre || '',
                ),
                workoutsCount: Number(
                  data.workoutsCount ?? existing?.workoutsCount ?? 0,
                ),
              };
            });
            return next;
          });
          setLoading(false);
        },
        () => setLoading(false),
      );

      // Escuchar la colección `users` en tiempo real priorizando `biografia` de `users`
      // Directorio público desde el backend: ya no se lee `users` completo
      // (antes cualquier socio podía recibir correo, RUT o tarjeta de otros).
      unsubUsers = watchDirectory((list) => {
          setDirectoryUids(new Set(list.map((u) => u.uid)));
          setProfilesMap((prev) => {
            const next = { ...prev };
            list.forEach((u) => {
              const pUid = u.uid;
              const existing = next[pUid];
              const pers = { username: '', biografia: '' };
              const nombre = String(
                u.nombre || existing?.nombre || '',
              ).trim();
              const apellido = String(
                u.apellido || existing?.apellido || '',
              ).trim();
              const displayName =
                `${nombre} ${apellido}`.trim() ||
                existing?.displayName ||
                'Atleta FrameGym';

              const userFromUsersDoc = String(
                u.username || pers.username || '',
              )
                .trim()
                .replace(/^@/, '');

              const cleanUsername =
                userFromUsersDoc || existing?.username || displayName;

              const bioFromUsersDoc = String(
                u.biografia || pers.biografia || '',
              ).trim();

              next[pUid] = {
                uid: pUid,
                nombre: nombre || displayName,
                apellido,
                displayName,
                username: cleanUsername,
                displayUsername: cleanUsername ? `@${cleanUsername}` : '',
                biografia:
                  bioFromUsersDoc || String(existing?.biografia || '').trim(),
                photoUrl: String(
                  u.photoUrl || existing?.photoUrl || '',
                ).trim(),
                sucursalNombre: String(existing?.sucursalNombre || ''),
                workoutsCount: Math.max(
                  Number(existing?.workoutsCount || 0),
                  Number(u.workoutsCount || 0),
                ),
              };
            });
            return next;
          });
      });

      unsubFollows = onSnapshot(
        collection(db, COL_FOLLOWS),
        (snap) => {
          const parsedFollows: FollowRelation[] = snap.docs
            .map((d) => {
              const data = d.data() || {};
              return {
                id: d.id,
                followerUid: String(data.followerUid || ''),
                followedUid: String(data.followedUid || ''),
                createdAtMs: parseTimestampMs(
                  data.createdAtMs || data.createdAt,
                ),
              };
            })
            .filter((f) => f.followerUid && f.followedUid);
          setFollowsList(parsedFollows);
        },
        () => {},
      );

      unsubRoutines = onSnapshot(
        collection(db, COL_RUTINAS),
        (snap) => {
          const list: CommunityRoutineDoc[] = snap.docs
            .map((docSnap) => {
              const d = docSnap.data() || {};
              const ownerUid = String(d.ownerUid || d.userId || '').trim();
              if (!ownerUid) return null;

              const rawItems = Array.isArray(d.items) ? d.items : [];
              const items: WorkoutExercise[] = rawItems.map((it: any) => ({
                exerciseId: String(it?.exerciseId || it?.nombre || ''),
                nombre: String(it?.nombre || 'Ejercicio'),
                grupoMuscular: String(it?.grupoMuscular || 'general'),
                equipamiento: String(it?.equipamiento || 'General'),
                descansoSegundos: Number(it?.descansoSegundos ?? 120),
                mediaUrl: normalizeGifUrl(it?.mediaUrl || it?.gifUrl),
                nota: String(it?.nota || ''),
                series: (Array.isArray(it?.series) ? it.series : []).map(
                  (s: any, idx: number) => ({
                    numeroSerie: Number(s?.numeroSerie ?? idx + 1),
                    tipo: String(s?.tipo || 'efectiva'),
                    kg: Number(s?.kg ?? 0),
                    reps: Number(s?.reps ?? 10),
                    isPr: Boolean(s?.isPr),
                  }),
                ),
              }));

              return {
                id: docSnap.id,
                ownerUid,
                nombre: String(d.nombre || 'Rutina').trim() || 'Rutina',
                descripcion: String(d.descripcion || ''),
                items,
                createdAtMs:
                  parseTimestampMs(d.createdAt) ||
                  parseTimestampMs(d.updatedAt) ||
                  0,
              };
            })
            .filter(Boolean) as CommunityRoutineDoc[];

          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setAllRoutines(list);
        },
        () => {},
      );

      unsubPosts = onSnapshot(
        collection(db, COL_POSTS),
        (snap) => {
          const currentIds = new Set(snap.docs.map((d) => d.id));
          commentUnsubs.forEach((fn, postId) => {
            if (!currentIds.has(postId)) {
              fn();
              commentUnsubs.delete(postId);
            }
          });

          const loadedPosts: CommunityPost[] = snap.docs.map((docSnap) => {
            const d = docSnap.data() || {};
            const rawExercises = Array.isArray(d.ejercicios)
              ? d.ejercicios
              : [];

            const ejercicios: WorkoutExercise[] = rawExercises.map(
              (ex: any) => ({
                exerciseId: String(ex?.exerciseId || ''),
                nombre: String(ex?.nombre || 'Ejercicio'),
                grupoMuscular: String(ex?.grupoMuscular || 'general'),
                equipamiento: String(ex?.equipamiento || 'General'),
                descansoSegundos: Number(ex?.descansoSegundos ?? 60),
                mediaUrl: normalizeGifUrl(ex?.mediaUrl || ex?.gifUrl),
                series: (Array.isArray(ex?.series) ? ex.series : []).map(
                  (s: any, idx: number) => ({
                    numeroSerie: Number(s?.numeroSerie ?? idx + 1),
                    tipo: String(s?.tipo || 'efectiva'),
                    kg: Number(s?.kg ?? 0),
                    reps: Number(s?.reps ?? 0),
                    isPr: Boolean(s?.isPr),
                  }),
                ),
              }),
            );

            const cleanUsername = String(
              d.userUsername || d.username || d.displayUsername || '',
            )
              .trim()
              .replace(/^@/, '');

            const createdAtMs =
              parseTimestampMs(d.createdAtMs) ||
              parseTimestampMs(d.timestamp) ||
              parseTimestampMs(d.createdAt) ||
              Date.now();

            const customPhotoUrl = String(
              d.customPhotoUrl || d.photoUrl || d.imageUrl || '',
            ).trim();

            return {
              id: docSnap.id,
              userId: String(d.userId || d.ownerUid || ''),
              userFullName: String(
                d.userFullName || d.userName || 'Atleta FrameGym',
              ),
              userUsername: cleanUsername,
              displayUsername: cleanUsername ? `@${cleanUsername}` : '',
              userPhotoUrl: String(d.userPhotoUrl || ''),
              sucursalNombre: String(d.sucursalNombre || ''),
              title: String(d.title || d.rutinaNombre || 'Entrenamiento'),
              customPhotoUrl,
              duracionSegundos: Number(d.duracionSegundos || 0),
              volumenTotalKg: Number(d.volumenTotalKg || 0),
              seriesTotales: Number(
                d.seriesTotales ||
                  ejercicios.reduce((acc, e) => acc + e.series.length, 0),
              ),
              ejercicios,
              likesUserIds: Array.isArray(d.likesUserIds)
                ? d.likesUserIds.map(String)
                : [],
              commentsCount: Number(d.commentsCount || 0),
              createdAtMs,
            };
          });

          loadedPosts.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawPosts(loadedPosts);
          setLoading(false);

          loadedPosts.forEach((p) => {
            if (commentUnsubs.has(p.id)) return;
            const unsubC = onSnapshot(
              collection(db, COL_POSTS, p.id, SUBCOL_COMMENTS),
              (cSnap) => {
                const list: CommunityComment[] = cSnap.docs
                  .map((cDoc) => {
                    const c = cDoc.data() || {};
                    const cUser = String(
                      c.userUsername || c.username || '',
                    )
                      .trim()
                      .replace(/^@/, '');
                    return {
                      id: cDoc.id,
                      postId: p.id,
                      userId: String(c.userId || ''),
                      userFullName: String(
                        c.userFullName || 'Atleta FrameGym',
                      ),
                      userUsername: cUser,
                      displayUsername: cUser ? `@${cUser}` : '',
                      userPhotoUrl: String(c.userPhotoUrl || ''),
                      text: String(c.text || ''),
                      parentId: String(c.parentId || ''),
                      replyToUsername: String(c.replyToUsername || '')
                        .trim()
                        .replace(/^@/, ''),
                      likesUserIds: Array.isArray(c.likesUserIds)
                        ? c.likesUserIds.map(String)
                        : [],
                      createdAtMs:
                        parseTimestampMs(c.createdAtMs || c.createdAt) ||
                        Date.now(),
                    };
                  })
                  .sort((a, b) => a.createdAtMs - b.createdAtMs);

                setCommentsByPost((prev) => ({
                  ...prev,
                  [p.id]: list,
                }));
              },
              () => {},
            );
            commentUnsubs.set(p.id, unsubC);
          });
        },
        () => setLoading(false),
      );

      const myWorkoutsQ = query(
        collection(db, 'workoutHistory'),
        where('userId', '==', user.uid),
      );
      unsubMyWorkouts = onSnapshot(
        myWorkoutsQ,
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data() || {};
              const ts =
                parseTimestampMs(data.timestamp) ||
                parseTimestampMs(data.createdAt) ||
                Date.now();
              const rawEx = Array.isArray(data.ejercicios)
                ? data.ejercicios
                : [];
              return {
                id: d.id,
                rutinaNombre: String(data.rutinaNombre || 'Entrenamiento'),
                fecha: String(data.fecha || ''),
                timestamp: ts,
                duracionSegundos: Number(data.duracionSegundos || 0),
                volumenTotalKg: Number(data.volumenTotalKg || 0),
                seriesTotales: Number(
                  data.seriesTotales ||
                    rawEx.reduce(
                      (acc: number, e: any) =>
                        acc + (Array.isArray(e?.series) ? e.series.length : 0),
                      0,
                    ),
                ),
                ejercicios: rawEx,
              };
            })
            .sort((a, b) => b.timestamp - a.timestamp);

          setMyWorkouts(list);
        },
        () => {},
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubProfiles) unsubProfiles();
      if (unsubUsers) unsubUsers();
      if (unsubFollows) unsubFollows();
      if (unsubPosts) unsubPosts();
      if (unsubRoutines) unsubRoutines();
      if (unsubMyWorkouts) unsubMyWorkouts();
      commentUnsubs.forEach((fn) => fn());
      commentUnsubs.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    const qPostId = searchParams.get('postId');
    const qProfileUid = searchParams.get('profileUid');

    if (qPostId) {
      setSelectedProfileUid(null);
      setSelectedRoutine(null);
      setSelectedPostId(qPostId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (qProfileUid) {
      setSelectedPostId(null);
      setSelectedRoutine(null);
      setSelectedProfileUid(qProfileUid);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [searchParams]);

  const enrichedProfiles = useMemo<EnrichedCommunityProfile[]>(() => {
    const myUid = currentUser?.uid || '';
    const iFollowSet = new Set(
      followsList
        .filter((f) => f.followerUid === myUid)
        .map((f) => f.followedUid),
    );
    const followsMeSet = new Set(
      followsList
        .filter((f) => f.followedUid === myUid)
        .map((f) => f.followerUid),
    );

    return Object.values(profilesMap).map((p) => {
      const followersCount = followsList.filter(
        (f) => f.followedUid === p.uid,
      ).length;
      const followingCount = followsList.filter(
        (f) => f.followerUid === p.uid,
      ).length;
      const workoutsCount =
        p.uid === myUid
          ? Math.max(p.workoutsCount || 0, myWorkouts.length)
          : p.workoutsCount || 0;

      return {
        ...p,
        workoutsCount,
        followersCount,
        followingCount,
        isFollowing: iFollowSet.has(p.uid),
        followsMe: followsMeSet.has(p.uid),
      };
    });
  }, [profilesMap, followsList, currentUser, myWorkouts]);

  const profilesByUid = useMemo(() => {
    const map: Record<string, EnrichedCommunityProfile> = {};
    enrichedProfiles.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [enrichedProfiles]);

  const mentionUserLookup = useMemo(() => {
    const map: Record<string, { username: string; uid: string }> = {};
    enrichedProfiles.forEach((p) => {
      const uName = p.username || p.displayName;
      if (!uName) return;
      const entry = { username: uName, uid: p.uid };
      map[normalizeSearchText(uName)] = entry;
      if (p.displayName) map[normalizeSearchText(p.displayName)] = entry;
      if (p.nombre) map[normalizeSearchText(p.nombre)] = entry;
      const full = `${p.nombre} ${p.apellido}`.trim();
      if (full) map[normalizeSearchText(full)] = entry;
    });
    return map;
  }, [enrichedProfiles]);

  const resolveMentionUsername = (rawMention?: string): string => {
    const clean = String(rawMention || '')
      .trim()
      .replace(/^@/, '');
    if (!clean) return '';
    const mapped = mentionUserLookup[normalizeSearchText(clean)];
    return mapped ? mapped.username : clean;
  };

  const openProfileByMentionText = (rawMention: string) => {
    const clean = rawMention.trim().replace(/^@/, '');
    const found = mentionUserLookup[normalizeSearchText(clean)];
    if (found?.uid) {
      setSelectedPostId(null);
      setSelectedRoutine(null);
      setSelectedProfileUid(found.uid);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const myProfile = useMemo<EnrichedCommunityProfile | null>(() => {
    const uid = currentUser?.uid || '';
    if (!uid) return null;
    if (profilesByUid[uid]) return profilesByUid[uid];
    const fallbackName =
      currentUser?.displayName ||
      currentUser?.email?.split('@')[0] ||
      'Atleta FrameGym';
    return {
      uid,
      nombre: fallbackName,
      apellido: '',
      displayName: fallbackName,
      username: fallbackName,
      displayUsername: `@${fallbackName}`,
      biografia: '',
      photoUrl: currentUser?.photoURL || '',
      sucursalNombre: '',
      workoutsCount: myWorkouts.length,
      followersCount: followsList.filter((f) => f.followedUid === uid).length,
      followingCount: followsList.filter((f) => f.followerUid === uid).length,
      isFollowing: false,
      followsMe: false,
    };
  }, [currentUser, profilesByUid, myWorkouts, followsList]);

  const posts = useMemo(() => {
    return rawPosts.map((post) => {
      const author = profilesByUid[post.userId];
      const comments = (commentsByPost[post.id] || []).map((c) => {
        const cAuthor = profilesByUid[c.userId];
        return {
          ...c,
          userUsername:
            cAuthor?.username || c.userUsername || c.userFullName,
          userPhotoUrl: cAuthor?.photoUrl || c.userPhotoUrl,
          replyToUsername: resolveMentionUsername(c.replyToUsername),
        };
      });
      return {
        ...post,
        userFullName:
          author?.displayName || post.userFullName || 'Atleta FrameGym',
        userUsername:
          author?.username || post.userUsername || post.userFullName,
        userPhotoUrl: author?.photoUrl || post.userPhotoUrl || '',
        comments,
        commentsCount: Math.max(post.commentsCount || 0, comments.length),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawPosts, profilesByUid, commentsByPost, mentionUserLookup]);

  // Perfiles que no se sugieren ni aparecen en la búsqueda: el usuario actual (por uid,
  // usuario o nombre, por si quedan perfiles propios antiguos con otro id) y quien no
  // esté en el directorio público (administradores y cuentas eliminadas).
  const isHiddenProfile = useMemo(() => {
    const myUid = currentUser?.uid || '';
    // Se ignora el nombre genérico para no ocultar a otros atletas sin nombre.
    const norm = (v: unknown) => {
      const n = normalizeSearchText(String(v || '').replace(/^@/, '').trim());
      return n === 'atleta framegym' ? '' : n;
    };
    const myKeys = new Set(
      [
        myProfile?.username,
        currentUser?.email ? String(currentUser.email).split('@')[0] : '',
      ]
        .map(norm)
        .filter(Boolean),
    );
    const myNames = new Set(
      [myProfile?.displayName, currentUser?.displayName].map(norm).filter(Boolean),
    );
    return (p: { uid: string; username?: string; displayName?: string }) =>
      p.uid === myUid ||
      // Fuera del directorio = admin o cuenta eliminada: no se muestra
      (directoryUids !== null && !directoryUids.has(p.uid)) ||
      (!!p.username && myKeys.has(norm(p.username))) ||
      (!!p.displayName && myNames.has(norm(p.displayName)));
  }, [currentUser, myProfile, directoryUids]);

  const suggestedAthletes = useMemo(() => {
    const seen = new Set<string>();
    return enrichedProfiles
      .filter((p) => !isHiddenProfile(p) && !p.isFollowing)
      .filter((p) => {
        const key = normalizeSearchText(p.username || p.displayName || p.uid);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.workoutsCount - a.workoutsCount)
      .slice(0, 6);
  }, [enrichedProfiles, isHiddenProfile]);

  const searchedAthletes = useMemo(() => {
    const rawQ = searchQuery.trim().replace(/^@/, '');
    const q = normalizeSearchText(rawQ);
    if (!q) return [];

    return enrichedProfiles
      .filter((p) => !isHiddenProfile(p))
      .filter((p) => {
        const haystack = normalizeSearchText(
          `${p.displayName} ${p.nombre} ${p.apellido} ${p.username} ${p.displayUsername} ${p.sucursalNombre}`,
        );
        return haystack.includes(q);
      })
      .slice(0, 8);
  }, [enrichedProfiles, searchQuery, isHiddenProfile]);

  const filteredPosts = useMemo(() => {
    const rawQ = searchQuery.trim().replace(/^@/, '');
    const q = normalizeSearchText(rawQ);
    if (!q) return posts;

    return posts.filter((p) => {
      const haystack = normalizeSearchText(
        `${p.title} ${p.userFullName} ${p.userUsername} ${p.ejercicios
          .map((e) => e.nombre)
          .join(' ')}`,
      );
      return haystack.includes(q);
    });
  }, [posts, searchQuery]);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId],
  );

  const selectedAthleteProfile = useMemo(
    () =>
      selectedProfileUid ? profilesByUid[selectedProfileUid] || null : null,
    [profilesByUid, selectedProfileUid],
  );

  const connectionsModalPeople = useMemo<EnrichedCommunityProfile[]>(() => {
    if (!connectionsModal) return [];
    const targetUid = connectionsModal.uid;
    const rawUids =
      connectionsModal.mode === 'followers'
        ? followsList
            .filter((f) => f.followedUid === targetUid)
            .map((f) => f.followerUid)
        : followsList
            .filter((f) => f.followerUid === targetUid)
            .map((f) => f.followedUid);

    const uniqueUids = Array.from(new Set(rawUids));
    const list = uniqueUids.map(
      (id) =>
        profilesByUid[id] || {
          uid: id,
          nombre: 'Atleta',
          apellido: '',
          displayName: 'Atleta FrameGym',
          username: 'atleta',
          displayUsername: '@atleta',
          biografia: '',
          photoUrl: '',
          sucursalNombre: '',
          workoutsCount: 0,
          followersCount: 0,
          followingCount: 0,
          isFollowing: false,
          followsMe: false,
        },
    );

    const q = normalizeSearchText(connectionsSearch.replace(/^@/, ''));
    if (!q) return list;
    return list.filter((p) =>
      normalizeSearchText(`${p.username} ${p.displayName}`).includes(q),
    );
  }, [connectionsModal, followsList, profilesByUid, connectionsSearch]);

  const handleCopyItemsToRoutineCreator = (
    title: string,
    authorName: string,
    exercises: WorkoutExercise[],
    animKey?: string,
  ) => {
    if (savingRoutineKey) return;
    const draftPayload = {
      nombre: title || 'Rutina de Comunidad',
      items: (exercises || []).map((ex) => ({
        exerciseId: ex.exerciseId || ex.nombre,
        nombre: ex.nombre || 'Ejercicio',
        grupoMuscular: ex.grupoMuscular || 'general',
        equipamiento: ex.equipamiento || 'General',
        mediaUrl: resolveExerciseGif(ex) || normalizeGifUrl(ex.mediaUrl),
        descripcion: '',
        nota: ex.nota || `Copiada de @${authorName}`,
        descansoSegundos: Number(ex.descansoSegundos ?? 180),
        series:
          Array.isArray(ex.series) && ex.series.length > 0
            ? ex.series.map((s) => ({
                tipo: s.tipo || 'efectiva',
                kg: Number(s.kg ?? 0),
                reps: Number(s.reps ?? 10),
              }))
            : [{ tipo: 'efectiva', kg: 0, reps: 10 }],
      })),
    };

    try {
      localStorage.setItem(
        'fg_draft_routine_from_community',
        JSON.stringify(draftPayload),
      );
      showToast('Abriendo en el Creador de Rutinas...', 'success');
      // Dejamos que se vea la animación del marcador antes de navegar
      setSavingRoutineKey(animKey || 'default');
      window.setTimeout(() => {
        router.push('/rutinas?fromCommunity=1');
      }, 650);
    } catch {
      showToast('No se pudo cargar la rutina en el creador', 'error');
    }
  };

  const handleToggleFollow = async (targetUid: string) => {
    if (!currentUser || !targetUid || targetUid === currentUser.uid) return;
    const myUid = currentUser.uid;

    try {
      const existingFollows = followsList.filter(
        (f) => f.followerUid === myUid && f.followedUid === targetUid,
      );

      if (existingFollows.length > 0) {
        await Promise.all(
          existingFollows.map((f) => deleteDoc(doc(db, COL_FOLLOWS, f.id))),
        );
        showToast('Dejaste de seguir a este atleta', 'success');
      } else {
        const docId = `${myUid}_${targetUid}`;
        const nowMs = Date.now();
        await setDoc(doc(db, COL_FOLLOWS, docId), {
          followerUid: myUid,
          followedUid: targetUid,
          createdAtMs: nowMs,
        });

        await addDoc(collection(db, COL_NOTIFICATIONS), {
          type: 'follow',
          targetUid,
          actorUid: myUid,
          actorName:
            myProfile?.username || myProfile?.displayName || 'Atleta FrameGym',
          actorPhotoUrl: myProfile?.photoUrl || '',
          postId: '',
          postTitle: '',
          commentText: '',
          createdAtMs: nowMs,
          read: false,
        });
        showToast('Ahora sigues a este atleta', 'success');
      }
    } catch {
      showToast('No se pudo actualizar el seguimiento', 'error');
    }
  };

  const handleTogglePostLike = async (post: CommunityPost) => {
    if (!currentUser) return;
    const myUid = currentUser.uid;
    const alreadyLiked = post.likesUserIds.includes(myUid);
    const updatedLikes = alreadyLiked
      ? post.likesUserIds.filter((id) => id !== myUid)
      : [...post.likesUserIds, myUid];

    try {
      await updateDoc(doc(db, COL_POSTS, post.id), {
        likesUserIds: updatedLikes,
      });

      if (!alreadyLiked && post.userId && post.userId !== myUid) {
        await addDoc(collection(db, COL_NOTIFICATIONS), {
          type: 'like',
          targetUid: post.userId,
          actorUid: myUid,
          actorName:
            myProfile?.username || myProfile?.displayName || 'Atleta FrameGym',
          actorPhotoUrl: myProfile?.photoUrl || '',
          postId: post.id,
          postTitle: post.title || 'Entrenamiento',
          commentText: '',
          createdAtMs: Date.now(),
          read: false,
        });
      }
    } catch {
      showToast('No se pudo registrar el me gusta', 'error');
    }
  };

  const handleToggleCommentLike = async (
    post: CommunityPost,
    comment: CommunityComment,
  ) => {
    if (!currentUser) return;
    const myUid = currentUser.uid;
    const currentLikes = Array.isArray(comment.likesUserIds)
      ? comment.likesUserIds
      : [];
    const alreadyLiked = currentLikes.includes(myUid);
    const updatedLikes = alreadyLiked
      ? currentLikes.filter((id) => id !== myUid)
      : [...currentLikes, myUid];

    try {
      await updateDoc(
        doc(db, COL_POSTS, post.id, SUBCOL_COMMENTS, comment.id),
        {
          likesUserIds: updatedLikes,
        },
      );

      if (!alreadyLiked && comment.userId && comment.userId !== myUid) {
        await addDoc(collection(db, COL_NOTIFICATIONS), {
          type: 'comment_like',
          targetUid: comment.userId,
          actorUid: myUid,
          actorName:
            myProfile?.username || myProfile?.displayName || 'Atleta FrameGym',
          actorPhotoUrl: myProfile?.photoUrl || '',
          postId: post.id,
          postTitle: post.title || 'Entrenamiento',
          commentText: comment.text.slice(0, 100),
          createdAtMs: Date.now(),
          read: false,
        });
      }
    } catch {
      showToast('No se pudo registrar el me gusta en el comentario', 'error');
    }
  };

  const handleCommentInputChange = (postId: string, val: string) => {
    setCommentDrafts((prev) => ({ ...prev, [postId]: val }));

    const match = val.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      if (
        mentionPickerState?.postId !== postId ||
        mentionPickerState?.query !== (match[1] || '')
      ) {
        setMentionActiveIdx(0);
      }
      setMentionPickerState({ postId, query: match[1] || '' });
    } else if (mentionPickerState?.postId === postId) {
      setMentionPickerState(null);
    }
  };

  const handleSelectMentionUser = (
    postId: string,
    selectedAthlete: EnrichedCommunityProfile,
  ) => {
    const currentText = commentDrafts[postId] || '';
    const cleanUsername =
      selectedAthlete.username || selectedAthlete.displayName;
    const updatedText = currentText.replace(
      /(?:^|\s)@([^\s@]*)$/,
      (fullMatch) => {
        const leadingSpace = fullMatch.startsWith(' ') ? ' ' : '';
        return `${leadingSpace}@${cleanUsername} `;
      },
    );

    setCommentDrafts((prev) => ({ ...prev, [postId]: updatedText }));
    setMentionPickerState(null);
    setMentionActiveIdx(0);
    setMentionFlashPostId(postId);
    window.setTimeout(
      () => setMentionFlashPostId((cur) => (cur === postId ? null : cur)),
      700,
    );
  };

  const handlePublishComment = async (post: CommunityPost) => {
    const text = String(commentDrafts[post.id] || '').trim();
    if (!text || !currentUser) return;

    const myUid = currentUser.uid;
    const replyInfo = replyTargets[post.id] || null;
    const nowMs = Date.now();
    setMentionPickerState(null);

    try {
      const newCommentData = {
        postId: post.id,
        userId: myUid,
        userFullName: myProfile?.displayName || 'Atleta FrameGym',
        userUsername: myProfile?.username || myProfile?.displayName || '',
        userPhotoUrl: myProfile?.photoUrl || '',
        text: text.slice(0, 500),
        parentId: replyInfo ? replyInfo.rootId : '',
        replyToUsername: replyInfo ? replyInfo.mentionUsername : '',
        likesUserIds: [],
        createdAtMs: nowMs,
      };

      await addDoc(
        collection(db, COL_POSTS, post.id, SUBCOL_COMMENTS),
        newCommentData,
      );

      const currentComments = commentsByPost[post.id] || [];
      await updateDoc(doc(db, COL_POSTS, post.id), {
        commentsCount: currentComments.length + 1,
      }).catch(() => {});

      if (replyInfo && replyInfo.rootId) {
        setExpandedThreads((prev) => ({
          ...prev,
          [replyInfo.rootId]: true,
        }));
      }

      const notifiedUids = new Set<string>();

      if (replyInfo && replyInfo.comment.userId !== myUid) {
        notifiedUids.add(replyInfo.comment.userId);
        await addDoc(collection(db, COL_NOTIFICATIONS), {
          type: 'reply',
          targetUid: replyInfo.comment.userId,
          actorUid: myUid,
          actorName:
            myProfile?.username || myProfile?.displayName || 'Atleta FrameGym',
          actorPhotoUrl: myProfile?.photoUrl || '',
          postId: post.id,
          postTitle: post.title || 'Entrenamiento',
          commentText: text.slice(0, 120),
          createdAtMs: nowMs,
          read: false,
        });
      } else if (post.userId && post.userId !== myUid) {
        notifiedUids.add(post.userId);
        await addDoc(collection(db, COL_NOTIFICATIONS), {
          type: 'comment',
          targetUid: post.userId,
          actorUid: myUid,
          actorName:
            myProfile?.username || myProfile?.displayName || 'Atleta FrameGym',
          actorPhotoUrl: myProfile?.photoUrl || '',
          postId: post.id,
          postTitle: post.title || 'Entrenamiento',
          commentText: text.slice(0, 120),
          createdAtMs: nowMs,
          read: false,
        });
      }

      const loweredText = normalizeSearchText(text);
      for (const prof of enrichedProfiles) {
        if (prof.uid === myUid || notifiedUids.has(prof.uid)) continue;
        const uNorm = normalizeSearchText(prof.username);
        const dNorm = normalizeSearchText(prof.displayName);
        if (
          (uNorm && loweredText.includes(`@${uNorm}`)) ||
          (dNorm && loweredText.includes(`@${dNorm}`))
        ) {
          notifiedUids.add(prof.uid);
          await addDoc(collection(db, COL_NOTIFICATIONS), {
            type: 'mention',
            targetUid: prof.uid,
            actorUid: myUid,
            actorName:
              myProfile?.username ||
              myProfile?.displayName ||
              'Atleta FrameGym',
            actorPhotoUrl: myProfile?.photoUrl || '',
            postId: post.id,
            postTitle: post.title || 'Entrenamiento',
            commentText: text.slice(0, 120),
            createdAtMs: nowMs,
            read: false,
          });
        }
      }

      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
      setPublishPulse((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || 0) + 1,
      }));
      setOpenCommentsByPost((prev) => ({ ...prev, [post.id]: true }));
      setReplyTargets((prev) => ({ ...prev, [post.id]: null }));
    } catch {
      showToast('No se pudo publicar el comentario', 'error');
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!currentUser) return;
    setOpenCommentMenuId(null);

    try {
      await deleteDoc(doc(db, COL_POSTS, postId, SUBCOL_COMMENTS, commentId));
      const remaining = (commentsByPost[postId] || []).filter(
        (c) => c.id !== commentId && c.parentId !== commentId,
      );
      await updateDoc(doc(db, COL_POSTS, postId), {
        commentsCount: remaining.length,
      }).catch(() => {});
      showToast('Comentario eliminado', 'success');
    } catch {
      showToast('No se pudo eliminar el comentario', 'error');
    }
  };

  const handleShareWorkout = async (workout: any) => {
    if (!currentUser) return;
    setSharingWorkout(true);

    try {
      const nowMs = Date.now();
      const rawExercises = Array.isArray(workout.ejercicios)
        ? workout.ejercicios
        : [];
      const ejercicios = rawExercises.map((ex: any) => ({
        exerciseId: String(ex?.exerciseId || ''),
        nombre: String(ex?.nombre || 'Ejercicio'),
        grupoMuscular: String(ex?.grupoMuscular || 'general'),
        equipamiento: String(ex?.equipamiento || 'General'),
        descansoSegundos: Number(ex?.descansoSegundos ?? 60),
        mediaUrl: resolveExerciseGif(ex) || normalizeGifUrl(ex?.mediaUrl),
        series: Array.isArray(ex?.series) ? ex.series : [],
      }));

      await addDoc(collection(db, COL_POSTS), {
        userId: currentUser.uid,
        userFullName: myProfile?.displayName || 'Atleta FrameGym',
        userUsername: myProfile?.username || '',
        userPhotoUrl: myProfile?.photoUrl || '',
        sucursalNombre: myProfile?.sucursalNombre || '',
        title: String(workout.rutinaNombre || 'Entrenamiento').trim(),
        customPhotoUrl: shareCustomPhoto || '',
        duracionSegundos: Number(workout.duracionSegundos || 0),
        volumenTotalKg: Number(workout.volumenTotalKg || 0),
        seriesTotales: Number(
          workout.seriesTotales ||
            ejercicios.reduce((acc: number, e: any) => acc + e.series.length, 0),
        ),
        ejercicios,
        likesUserIds: [],
        commentsCount: 0,
        createdAtMs: nowMs,
      });

      showToast('Entrenamiento publicado en la Comunidad', 'success');
      setShareCustomPhoto('');
      setIsShareModalOpen(false);
    } catch {
      showToast('No se pudo publicar el entrenamiento', 'error');
    } finally {
      setSharingWorkout(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!currentUser) return;
    if (!confirm('¿Eliminar esta publicación de la Comunidad?')) return;
    try {
      await deleteDoc(doc(db, COL_POSTS, postId));
      if (selectedPostId === postId) setSelectedPostId(null);
      showToast('Publicación eliminada', 'success');
    } catch {
      showToast('Error al eliminar la publicación', 'error');
    }
  };

  const renderSavedRoutinesDeckCard = (
    ownerUid: string,
    headingTitle: string,
  ) => {
    const userRoutines = allRoutines.filter((r) => r.ownerUid === ownerUid);

    return (
      <div className={styles.savedRoutinesSideCard}>
        <div className={styles.savedRoutinesHeader}>
          <div>
            <span className={styles.deckKicker}>PLANIFICACIÓN ACTIVA</span>
            <h3>
              {headingTitle} ({userRoutines.length})
            </h3>
          </div>
        </div>

        {userRoutines.length > 0 ? (
          <div className={styles.compactCardsGrid}>
            {userRoutines.map((rut) => {
              const isSelected = selectedRoutine?.id === rut.id;

              return (
                <div
                  key={rut.id}
                  className={`${styles.gradientRoutineCard} ${
                    isSelected ? styles.gradientRoutineCardActive : ''
                  }`}
                  onClick={() => {
                    setSelectedPostId(null);
                    setSelectedRoutine(rut);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <div className={styles.routineCardLeft}>
                    <div className={styles.yellowDumbbellBadge}>
                      <Dumbbell size={18} color="var(--fg-gold-text)" />
                    </div>
                    <div className={styles.routineCardInfo}>
                      <h4>{rut.nombre}</h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.verGoldPillBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPostId(null);
                      setSelectedRoutine(rut);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    VER
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className={styles.emptySuggestedText}>
            Aún no tiene rutinas guardadas.
          </p>
        )}
      </div>
    );
  };

  const renderCommentTextWithClickableMentions = (rawText: string) => {
    if (!rawText) return null;

    const knownProfiles = [...enrichedProfiles].sort(
      (a, b) => (b.username?.length || 0) - (a.username?.length || 0),
    );

    const parts: React.ReactNode[] = [];
    let remaining = rawText;
    let keyIdx = 0;

    while (remaining.length > 0) {
      const atIndex = remaining.indexOf('@');
      if (atIndex === -1) {
        parts.push(remaining);
        break;
      }

      if (atIndex > 0) {
        parts.push(remaining.slice(0, atIndex));
      }

      const afterAt = remaining.slice(atIndex + 1);
      let matchedProf: EnrichedCommunityProfile | undefined;
      let matchedLength = 0;

      for (const p of knownProfiles) {
        const candidates = [p.username, p.displayName].filter(Boolean);
        for (const cand of candidates) {
          if (
            afterAt.toLowerCase().startsWith(cand.toLowerCase()) &&
            cand.length > matchedLength
          ) {
            matchedProf = p;
            matchedLength = cand.length;
          }
        }
      }

      if (matchedProf && matchedLength > 0) {
        const displayMention =
          matchedProf.username || afterAt.slice(0, matchedLength);
        const targetUid = matchedProf.uid;
        parts.push(
          <button
            key={`m_${keyIdx++}`}
            type="button"
            className={styles.clickableMentionBtn}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedPostId(null);
              setSelectedRoutine(null);
              setSelectedProfileUid(targetUid);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            @{displayMention}
          </button>,
        );
        remaining = afterAt.slice(matchedLength);
      } else {
        const tokenMatch = afterAt.match(/^([a-zA-Z0-9_.-]+)/);
        if (tokenMatch) {
          const token = tokenMatch[1];
          parts.push(
            <button
              key={`m_${keyIdx++}`}
              type="button"
              className={styles.clickableMentionBtn}
              onClick={(e) => {
                e.stopPropagation();
                openProfileByMentionText(token);
              }}
            >
              @{token}
            </button>,
          );
          remaining = afterAt.slice(token.length);
        } else {
          parts.push('@');
          remaining = afterAt;
        }
      }
    }

    return parts;
  };

  const renderSingleCommentNode = (
    c: CommunityComment,
    post: CommunityPost,
    rootId: string,
    isReplyNode = false,
  ) => {
    const canDelete =
      c.userId === currentUser?.uid || post.userId === currentUser?.uid;
    const isMenuOpen = openCommentMenuId === c.id;
    const authorUsername =
      profilesByUid[c.userId]?.username || c.userUsername || c.userFullName;
    const mentionUsername = resolveMentionUsername(c.replyToUsername);
    const likedByMe = Array.isArray(c.likesUserIds)
      ? c.likesUserIds.includes(currentUser?.uid || '')
      : false;
    const likesCount = Array.isArray(c.likesUserIds)
      ? c.likesUserIds.length
      : 0;

    return (
      <motion.div
        key={c.id}
        layout="position"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{
          opacity: 0,
          x: -24,
          scale: 0.96,
          transition: { duration: 0.2 },
        }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className={`${styles.inlineCommentItem} ${
          isReplyNode ? styles.replyCommentItem : ''
        }`}
      >
        <UserAvatarCircle
          photoUrl={c.userPhotoUrl}
          name={authorUsername}
          size={isReplyNode ? 28 : 34}
          onClick={() => {
            setSelectedPostId(null);
            setSelectedRoutine(null);
            setSelectedProfileUid(c.userId);
          }}
        />

        <div className={styles.inlineCommentContent}>
          <div className={styles.inlineCommentHeaderLine}>
            <strong
              onClick={() => {
                setSelectedPostId(null);
                setSelectedRoutine(null);
                setSelectedProfileUid(c.userId);
              }}
            >
              {authorUsername}
            </strong>
            <span>· {formatHevyRelativeDate(c.createdAtMs)}</span>
          </div>

          <p className={styles.inlineCommentText}>
            {mentionUsername && (
              <>
                <button
                  type="button"
                  className={styles.clickableMentionBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfileByMentionText(mentionUsername);
                  }}
                >
                  @{mentionUsername}
                </button>{' '}
              </>
            )}
            {renderCommentTextWithClickableMentions(c.text)}
          </p>

          <div className={styles.inlineCommentReplyRow}>
            <button
              type="button"
              onClick={() =>
                setReplyTargets((prev) => ({
                  ...prev,
                  [post.id]: {
                    comment: c,
                    rootId,
                    mentionUsername: authorUsername,
                  },
                }))
              }
            >
              Responder
            </button>
          </div>
        </div>

        <div className={styles.commentRightActions}>
          <button
            type="button"
            onClick={() => handleToggleCommentLike(post, c)}
            className={`${styles.commentLikeHeartBtn} ${
              likedByMe ? styles.commentLikeHeartActive : ''
            }`}
            title="Me gusta al comentario"
          >
            <BurstIcon active={likedByMe} color="var(--fgt-text-ef4444)">
              <Heart
                size={14}
                fill={likedByMe ? 'var(--fgt-text-ef4444)' : 'none'}
                color={likedByMe ? 'var(--fgt-text-ef4444)' : 'var(--fg-text-dim)'}
              />
            </BurstIcon>
            {likesCount > 0 && <AnimatedCount value={likesCount} />}
          </button>

          {canDelete && (
            <div
              className={styles.commentMenuWrapper}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={styles.commentDotsBtn}
                onClick={() => setOpenCommentMenuId(isMenuOpen ? null : c.id)}
                aria-label="Opciones del comentario"
              >
                <MoreHorizontal size={16} />
              </button>

              <AnimatePresence>
                {isMenuOpen && (
                  <motion.button
                    type="button"
                    className={styles.deleteCommentPopoverBtn}
                    onClick={() => handleDeleteComment(post.id, c.id)}
                    initial={{ opacity: 0, y: -4, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.95 }}
                    transition={{ duration: 0.14 }}
                  >
                    <Trash2 size={15} />
                    <span>Eliminar comentario</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </motion.div>
    );
  };

  const renderCommentsAndInputBlock = (
    post: CommunityPost & { comments?: CommunityComment[] },
    options: { collapsible?: boolean } = {},
  ) => {
    const postComments = Array.isArray(post.comments) ? post.comments : [];
    const draft = commentDrafts[post.id] || '';
    const replyInfo = replyTargets[post.id] || null;

    const roots: CommunityComment[] = [];
    const repliesByRoot: Record<string, CommunityComment[]> = {};
    const commentById: Record<string, CommunityComment> = {};
    postComments.forEach((c) => {
      commentById[c.id] = c;
    });

    let lastRootId = '';
    postComments.forEach((c) => {
      const hasValidParent = Boolean(c.parentId && commentById[c.parentId]);
      const isImplicitReply = Boolean(
        !c.parentId && c.replyToUsername && lastRootId,
      );

      if (hasValidParent) {
        let rootCandidate = c.parentId;
        while (
          commentById[rootCandidate]?.parentId &&
          commentById[commentById[rootCandidate].parentId]
        ) {
          rootCandidate = commentById[rootCandidate].parentId;
        }
        if (!repliesByRoot[rootCandidate]) repliesByRoot[rootCandidate] = [];
        repliesByRoot[rootCandidate].push(c);
      } else if (isImplicitReply) {
        if (!repliesByRoot[lastRootId]) repliesByRoot[lastRootId] = [];
        repliesByRoot[lastRootId].push(c);
      } else {
        roots.push(c);
        lastRootId = c.id;
      }
    });

    const isMentionOpenForPost = mentionPickerState?.postId === post.id;
    const mentionCandidates = isMentionOpenForPost
      ? enrichedProfiles
          .filter((p) => {
            const q = normalizeSearchText(mentionPickerState?.query || '');
            if (!q) return true;
            return normalizeSearchText(`${p.username} ${p.displayName}`).includes(
              q,
            );
          })
          .slice(0, 12)
      : [];
    const showMentionPopup =
      isMentionOpenForPost && mentionCandidates.length > 0;
    const safeMentionIdx = Math.min(
      mentionActiveIdx,
      Math.max(0, mentionCandidates.length - 1),
    );

    const moveMentionActive = (next: number, popupEl: HTMLElement | null) => {
      const clamped = Math.max(
        0,
        Math.min(mentionCandidates.length - 1, next),
      );
      setMentionActiveIdx(clamped);
      popupEl
        ?.querySelector<HTMLElement>(`[data-idx="${clamped}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    };

    const body = (
      <div className={styles.commentsContainer}>
        {roots.length > 0 && (
          <div className={styles.inlineCommentsList}>
            <AnimatePresence initial={false}>
            {roots.map((root) => {
              const replies = repliesByRoot[root.id] || [];
              const isExpanded = Boolean(expandedThreads[root.id]);
              const hiddenCount = Math.max(0, replies.length - 1);
              const visibleReplies = isExpanded
                ? replies
                : replies.slice(0, 1);

              return (
                <motion.div
                  key={root.id}
                  layout="position"
                  className={styles.commentThreadGroup}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                >
                  {renderSingleCommentNode(root, post, root.id, false)}

                  {replies.length > 0 && (
                    <div className={styles.repliesThreadBlock}>
                      <AnimatePresence initial={false}>
                        {visibleReplies.map((rep) =>
                          renderSingleCommentNode(rep, post, root.id, true),
                        )}
                      </AnimatePresence>

                      {replies.length > 1 && (
                        <button
                          type="button"
                          className={styles.toggleMoreRepliesBtn}
                          onClick={() =>
                            setExpandedThreads((prev) => ({
                              ...prev,
                              [root.id]: !isExpanded,
                            }))
                          }
                        >
                          <span className={styles.threadDashLine} />
                          <span>
                            {isExpanded
                              ? 'Ocultar respuestas'
                              : `Ver ${hiddenCount} ${
                                  hiddenCount === 1
                                    ? 'respuesta más'
                                    : 'respuestas más'
                                }`}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>
        )}

        {replyInfo && (
          <div className={styles.replyingIndicatorRow}>
            <CornerDownRight size={13} color="var(--fg-gold-text)" />
            <span>
              Respondiendo a <strong>@{replyInfo.mentionUsername}</strong>
            </span>
            <button
              type="button"
              onClick={() =>
                setReplyTargets((prev) => ({ ...prev, [post.id]: null }))
              }
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div className={styles.writeCommentWrapper}>
          <AnimatePresence>
            {showMentionPopup && (
              <motion.div
                key="mention-popup"
                id={`mention-list-${post.id}`}
                role="listbox"
                aria-label="Mencionar a un atleta"
                className={styles.mentionAutocompletePopup}
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {mentionCandidates.map((cand, idx) => (
                  <motion.button
                    key={cand.uid}
                    type="button"
                    role="option"
                    aria-selected={idx === safeMentionIdx}
                    data-idx={idx}
                    tabIndex={-1}
                    className={`${styles.mentionOptionRow} ${
                      idx === safeMentionIdx ? styles.mentionOptionActive : ''
                    }`}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(idx, 6) * 0.025 }}
                    onMouseEnter={() => setMentionActiveIdx(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectMentionUser(post.id, cand)}
                  >
                    <UserAvatarCircle
                      photoUrl={cand.photoUrl}
                      name={cand.username}
                      size={34}
                    />
                    <div className={styles.mentionOptionNames}>
                      <strong>{cand.username || cand.displayName}</strong>
                      <span>{cand.displayName}</span>
                    </div>
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <div className={styles.writeCommentRow}>
            <UserAvatarCircle
              photoUrl={myProfile?.photoUrl}
              name={myProfile?.username || myProfile?.displayName}
              size={32}
            />
            <input
              type="text"
              placeholder={
                replyInfo
                  ? `Responder a @${replyInfo.mentionUsername}... (usa @ para mencionar)`
                  : 'Escribe un comentario... (usa @ para mencionar)'
              }
              value={draft}
              onChange={(e) =>
                handleCommentInputChange(post.id, e.target.value)
              }
              onKeyDown={(e) => {
                if (showMentionPopup) {
                  const popupEl = document.getElementById(
                    `mention-list-${post.id}`,
                  );
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    moveMentionActive(safeMentionIdx + 1, popupEl);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    moveMentionActive(safeMentionIdx - 1, popupEl);
                    return;
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    const cand = mentionCandidates[safeMentionIdx];
                    if (cand) handleSelectMentionUser(post.id, cand);
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setMentionPickerState(null);
                    return;
                  }
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handlePublishComment(post);
                }
              }}
              data-comment-input={post.id}
              aria-autocomplete="list"
              aria-expanded={showMentionPopup}
              aria-controls={
                showMentionPopup ? `mention-list-${post.id}` : undefined
              }
              className={`${styles.writeCommentInput} ${
                mentionFlashPostId === post.id ? styles.mentionFlashInput : ''
              }`}
            />
            <button
              key={`publish-${publishPulse[post.id] || 0}`}
              type="button"
              disabled={!draft.trim()}
              onClick={() => handlePublishComment(post)}
              className={`${styles.publishTextBtn} ${
                publishPulse[post.id] ? styles.publishLaunched : ''
              }`}
            >
              Publicar
            </button>
          </div>
        </div>
      </div>
    );

    if (!options.collapsible) return body;

    const isOpen = Boolean(openCommentsByPost[post.id]);
    const totalComments = postComments.length;

    return (
      <>
        <AnimatePresence initial={false}>
          {!isOpen && totalComments > 0 && (
            <motion.button
              key="teaser"
              type="button"
              className={styles.viewCommentsTeaser}
              onClick={() =>
                setOpenCommentsByPost((prev) => ({ ...prev, [post.id]: true }))
              }
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              {totalComments === 1
                ? 'Ver el comentario'
                : `Ver los ${totalComments} comentarios`}
            </motion.button>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              key="comments"
              className={styles.commentsCollapse}
              initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
              animate={{
                height: 'auto',
                opacity: 1,
                transitionEnd: { overflow: 'visible' },
              }}
              exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              {body}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  };

  if (loading) {
    return (
      <ComunidadSkeleton />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className={styles.pageContainer}>
      <Navbar onLogout={async () => auth.signOut()} />

      <main className={`${styles.mainContainer} fg-page-enter`}>
        {/* =================================================================
            VISTA 0: DESGLOSE COMPLETO DE UNA RUTINA GUARDADA
           ================================================================= */}
        {selectedRoutine ? (
          <div className={styles.hevyTwoColLayout}>
            <div className={styles.leftFeedColumn}>
              <button
                type="button"
                className={styles.backNavBtn}
                onClick={() => setSelectedRoutine(null)}
              >
                <ArrowLeft size={17} />
                <span>Volver</span>
              </button>

              {(() => {
                const routineOwner = profilesByUid[
                  selectedRoutine.ownerUid
                ] || {
                  uid: selectedRoutine.ownerUid,
                  username: 'Atleta FrameGym',
                  displayName: 'Atleta FrameGym',
                  biografia: '',
                  photoUrl: '',
                  workoutsCount: 0,
                  followersCount: 0,
                  followingCount: 0,
                  isFollowing: false,
                  followsMe: false,
                };
                const totalSets = selectedRoutine.items.reduce(
                  (acc, it) => acc + (it.series?.length || 0),
                  0,
                );
                const totalVol = selectedRoutine.items.reduce(
                  (acc, it) =>
                    acc +
                    (it.series || []).reduce(
                      (sAcc, s) =>
                        sAcc + Number(s.kg || 0) * Number(s.reps || 0),
                      0,
                    ),
                  0,
                );

                return (
                  <article className={styles.hevyPostCard}>
                    <div className={styles.postAuthorHeader}>
                      <div
                        className={styles.authorClickGroup}
                        onClick={() => {
                          setSelectedRoutine(null);
                          setSelectedProfileUid(routineOwner.uid);
                        }}
                      >
                        <UserAvatarCircle
                          photoUrl={routineOwner.photoUrl}
                          name={routineOwner.username}
                          size={44}
                        />
                        <div className={styles.authorTextMeta}>
                          <strong>
                            {routineOwner.username || routineOwner.displayName}
                          </strong>
                          <span>Rutina guardada</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyItemsToRoutineCreator(
                            selectedRoutine.nombre,
                            routineOwner.username || routineOwner.displayName,
                            selectedRoutine.items,
                            `routine-${selectedRoutine.id}`,
                          )
                        }
                        className={`${styles.saveRoutineBookmarkBtn} ${
                          savingRoutineKey === `routine-${selectedRoutine.id}`
                            ? styles.saveRoutineBookmarkSaved
                            : ''
                        }`}
                        title="Guardar y editar esta rutina en el Creador de Rutinas"
                      >
                        <BurstIcon
                          active={
                            savingRoutineKey === `routine-${selectedRoutine.id}`
                          }
                        >
                          {savingRoutineKey ===
                          `routine-${selectedRoutine.id}` ? (
                            <BookmarkCheck size={17} />
                          ) : (
                            <Bookmark size={17} />
                          )}
                        </BurstIcon>
                        <span>
                          {savingRoutineKey === `routine-${selectedRoutine.id}`
                            ? '¡Guardada! Abriendo...'
                            : 'Guardar y editar rutina'}
                        </span>
                      </button>
                    </div>

                    <h1 className={styles.postWorkoutTitle}>
                      {selectedRoutine.nombre}
                    </h1>

                    <div className={styles.postStatsStrip}>
                      <div>
                        <span>Ejercicios</span>
                        <strong>{selectedRoutine.items.length}</strong>
                      </div>
                      <div>
                        <span>Series totales</span>
                        <strong>{totalSets} series</strong>
                      </div>
                      {totalVol > 0 && (
                        <div>
                          <span>Volumen base</span>
                          <strong>{formatHevyVolume(totalVol)}</strong>
                        </div>
                      )}
                    </div>

                    <div className={styles.cardDivider} />

                    <div className={styles.detailExercisesList}>
                      {selectedRoutine.items.map((ex, exIdx) => {
                        const catalogGif = resolveExerciseGif(ex);
                        return (
                          <div
                            key={exIdx}
                            className={styles.detailExerciseItem}
                          >
                            <div className={styles.detailExHeaderRow}>
                              <ExerciseGifAvatar
                                src={catalogGif}
                                fallbackSrc={ex.mediaUrl}
                                alt={ex.nombre}
                                size="large"
                              />
                              <div>
                                <h3>{ex.nombre}</h3>
                                <span className={styles.routineExRestTag}>
                                  <Timer size={12} /> Descanso:{' '}
                                  {formatHevyDuration(
                                    ex.descansoSegundos || 120,
                                  )}
                                </span>
                              </div>
                            </div>

                            <div className={styles.detailSetsTableHead}>
                              <span style={{ textAlign: 'center' }}>
                                SERIES
                              </span>
                              <span>PESO Y REPETICIONES</span>
                            </div>

                            <div className={styles.detailSetsRows}>
                              {(ex.series || []).map((s, sIdx) => {
                                const isEven = (sIdx + 1) % 2 === 0;
                                const tNorm = String(
                                  s.tipo || '',
                                ).toLowerCase();
                                const serieLabel = tNorm.includes(
                                  'calentamiento',
                                )
                                  ? 'C'
                                  : tNorm.includes('drop')
                                  ? 'D'
                                  : String(s.numeroSerie || sIdx + 1);

                                return (
                                  <div
                                    key={sIdx}
                                    className={`${styles.detailSetRow} ${
                                      isEven ? styles.detailSetRowAlt : ''
                                    }`}
                                  >
                                    <span className={styles.detailSetNum}>
                                      {serieLabel}
                                    </span>
                                    <div className={styles.detailSetValCol}>
                                      <strong>
                                        {s.kg}kg x {s.reps} repeticiones
                                      </strong>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })()}
            </div>

            <aside className={styles.rightSideColumn}>
              {(() => {
                const routineOwner = profilesByUid[
                  selectedRoutine.ownerUid
                ] || {
                  uid: selectedRoutine.ownerUid,
                  displayName: 'Atleta FrameGym',
                  username: 'Atleta FrameGym',
                  biografia: '',
                  photoUrl: '',
                  workoutsCount: 0,
                  followersCount: 0,
                  followingCount: 0,
                  isFollowing: false,
                  followsMe: false,
                };
                const isMe = routineOwner.uid === currentUser?.uid;

                return (
                  <>
                    <div className={styles.detailAuthorSideCard}>
                      <div className={styles.detailAuthorTopRow}>
                        <UserAvatarCircle
                          photoUrl={routineOwner.photoUrl}
                          name={routineOwner.username}
                          size={64}
                          onClick={() => {
                            setSelectedRoutine(null);
                            setSelectedProfileUid(routineOwner.uid);
                          }}
                        />

                        <div className={styles.detailAuthorRightCol}>
                          <strong
                            className={styles.detailAuthorUsername}
                            onClick={() => {
                              setSelectedRoutine(null);
                              setSelectedProfileUid(routineOwner.uid);
                            }}
                          >
                            {routineOwner.username || routineOwner.displayName}
                          </strong>

                          {routineOwner.biografia && (
                            <p className={styles.detailAuthorBioText}>
                              {routineOwner.biografia}
                            </p>
                          )}

                          <div className={styles.detailAuthorCounters}>
                            <div>
                              <span>Entrenamientos</span>
                              <strong>{routineOwner.workoutsCount}</strong>
                            </div>
                            <div
                              className={styles.clickableCounterBox}
                              onClick={() => {
                                setConnectionsSearch('');
                                setConnectionsModal({
                                  uid: routineOwner.uid,
                                  mode: 'followers',
                                });
                              }}
                            >
                              <span>Seguidores</span>
                              <strong>{routineOwner.followersCount}</strong>
                            </div>
                            <div
                              className={styles.clickableCounterBox}
                              onClick={() => {
                                setConnectionsSearch('');
                                setConnectionsModal({
                                  uid: routineOwner.uid,
                                  mode: 'following',
                                });
                              }}
                            >
                              <span>Siguiendo</span>
                              <strong>{routineOwner.followingCount}</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {!isMe ? (
                        <FollowActionButton
                          isFollowing={routineOwner.isFollowing}
                          followsMe={routineOwner.followsMe}
                          variant="fullWidth"
                          onClick={() => handleToggleFollow(routineOwner.uid)}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => router.push('/rutinas')}
                          className={styles.darkFullWidthBtn}
                        >
                          Ir a Mis Rutinas
                        </button>
                      )}
                    </div>

                    {renderSavedRoutinesDeckCard(
                      routineOwner.uid,
                      isMe
                        ? 'Mis Rutinas'
                        : `Rutinas de ${routineOwner.username}`,
                    )}
                  </>
                );
              })()}
            </aside>
          </div>
        ) : selectedPost ? (
          /* =================================================================
              VISTA 1: DESGLOSE COMPLETO DEL ENTRENAMIENTO DE UN ATLETA
             ================================================================= */
          <div className={styles.hevyTwoColLayout}>
            <div className={styles.leftFeedColumn}>
              <button
                type="button"
                className={styles.backNavBtn}
                onClick={() => {
                  setSelectedPostId(null);
                  router.replace('/comunidad');
                }}
              >
                <ArrowLeft size={17} />
                <span>Inicio</span>
              </button>

              <article className={styles.hevyPostCard}>
                <div className={styles.postAuthorHeader}>
                  <div
                    className={styles.authorClickGroup}
                    onClick={() => {
                      setSelectedPostId(null);
                      setSelectedProfileUid(selectedPost.userId);
                    }}
                  >
                    <UserAvatarCircle
                      photoUrl={selectedPost.userPhotoUrl}
                      name={selectedPost.userUsername}
                      size={44}
                    />
                    <div className={styles.authorTextMeta}>
                      <strong>
                        {selectedPost.userUsername || selectedPost.userFullName}
                      </strong>
                      <span>
                        {formatHevyRelativeDate(selectedPost.createdAtMs)}
                      </span>
                    </div>
                  </div>

                  {selectedPost.userId === currentUser?.uid && (
                    <button
                      type="button"
                      className={styles.deletePostIconBtn}
                      onClick={() => handleDeletePost(selectedPost.id)}
                      title="Eliminar entrenamiento"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <h1 className={styles.postWorkoutTitle}>
                  {selectedPost.title}
                </h1>

                <div className={styles.postStatsStrip}>
                  <div>
                    <span>Duración</span>
                    <strong>
                      {formatHevyDuration(selectedPost.duracionSegundos)}
                    </strong>
                  </div>
                  <div>
                    <span>Volumen</span>
                    <strong>
                      {formatHevyVolume(selectedPost.volumenTotalKg)}
                    </strong>
                  </div>
                </div>

                {selectedPost.customPhotoUrl && (
                  <div
                    className={styles.postUploadedPhotoWrap}
                    onClick={() =>
                      setLightboxImageUrl(selectedPost.customPhotoUrl)
                    }
                  >
                    <img
                      src={selectedPost.customPhotoUrl}
                      alt={selectedPost.title}
                      referrerPolicy="no-referrer"
                      className={styles.postUploadedPhotoImg}
                    />
                  </div>
                )}

                <div className={styles.cardDivider} />

                {(() => {
                  const liked = selectedPost.likesUserIds.includes(
                    currentUser?.uid || '',
                  );
                  return (
                    <div className={styles.socialActionsRow}>
                      <div className={styles.socialLeftCluster}>
                        <button
                          type="button"
                          onClick={() => handleTogglePostLike(selectedPost)}
                          className={`${styles.socialActionBtn} ${
                            liked ? styles.socialActionLiked : ''
                          }`}
                        >
                          <BurstIcon active={liked}>
                            <ThumbsUp
                              size={18}
                              fill={liked ? 'var(--fgt-text-251-191-36-025)' : 'none'}
                            />
                          </BurstIcon>
                          <AnimatedCount
                            value={selectedPost.likesUserIds.length}
                          />
                        </button>

                        <button
                          type="button"
                          className={styles.socialActionBtn}
                          title="Comentar"
                          onClick={() => {
                            const input =
                              document.querySelector<HTMLInputElement>(
                                `[data-comment-input="${selectedPost.id}"]`,
                              );
                            input?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                            input?.focus({ preventScroll: true });
                          }}
                        >
                          <MessageCircle size={18} />
                          <AnimatedCount
                            value={selectedPost.comments?.length || 0}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard) {
                              navigator.clipboard.writeText(
                                window.location.href,
                              );
                              showToast('Enlace copiado', 'success');
                            }
                          }}
                          className={styles.socialActionBtn}
                          title="Compartir enlace"
                        >
                          <Share size={18} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyItemsToRoutineCreator(
                            selectedPost.title,
                            selectedPost.userUsername ||
                              selectedPost.userFullName,
                            selectedPost.ejercicios,
                            `detail-${selectedPost.id}`,
                          )
                        }
                        className={`${styles.saveRoutineBookmarkBtn} ${
                          savingRoutineKey === `detail-${selectedPost.id}`
                            ? styles.saveRoutineBookmarkSaved
                            : ''
                        }`}
                        title="Guardar y editar esta rutina en el Creador de Rutinas"
                      >
                        <BurstIcon
                          active={savingRoutineKey === `detail-${selectedPost.id}`}
                        >
                          {savingRoutineKey === `detail-${selectedPost.id}` ? (
                            <BookmarkCheck size={18} />
                          ) : (
                            <Bookmark size={18} />
                          )}
                        </BurstIcon>
                        <span>
                          {savingRoutineKey === `detail-${selectedPost.id}`
                            ? '¡Guardada! Abriendo...'
                            : 'Guardar en mis rutinas'}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                <div className={styles.detailExercisesList}>
                  {selectedPost.ejercicios.map((ex, exIdx) => {
                    const catalogGif = resolveExerciseGif(ex);
                    return (
                      <div key={exIdx} className={styles.detailExerciseItem}>
                        <div className={styles.detailExHeaderRow}>
                          <ExerciseGifAvatar
                            src={catalogGif}
                            fallbackSrc={ex.mediaUrl}
                            alt={ex.nombre}
                            size="large"
                          />
                          <h3>{ex.nombre}</h3>
                        </div>

                        <div className={styles.detailSetsTableHead}>
                          <span style={{ textAlign: 'center' }}>SERIES</span>
                          <span>PESO Y REPETICIONES</span>
                        </div>

                        <div className={styles.detailSetsRows}>
                          {(ex.series || []).map((s, sIdx) => {
                            const isEven = (sIdx + 1) % 2 === 0;
                            const tNorm = String(s.tipo || '').toLowerCase();
                            const serieLabel = tNorm.includes('calentamiento')
                              ? 'C'
                              : tNorm.includes('drop')
                              ? 'D'
                              : String(s.numeroSerie || sIdx + 1);

                            return (
                              <div
                                key={sIdx}
                                className={`${styles.detailSetRow} ${
                                  isEven ? styles.detailSetRowAlt : ''
                                }`}
                              >
                                <span className={styles.detailSetNum}>
                                  {serieLabel}
                                </span>
                                <div className={styles.detailSetValCol}>
                                  <strong>
                                    {s.kg}kg x {s.reps} repeticiones
                                  </strong>
                                  {s.isPr && (
                                    <span className={styles.prInlineBadge}>
                                      <Award size={13} color="var(--fg-gold-text)" /> Mejor
                                      repetición máxima
                                    </span>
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

                <div className={styles.cardDivider} />

                {renderCommentsAndInputBlock(selectedPost)}
              </article>
            </div>

            <aside className={styles.rightSideColumn}>
              {(() => {
                const authorProf = profilesByUid[selectedPost.userId] || {
                  uid: selectedPost.userId,
                  displayName: selectedPost.userFullName,
                  username: selectedPost.userUsername,
                  biografia: '',
                  photoUrl: selectedPost.userPhotoUrl,
                  workoutsCount: 1,
                  followersCount: 0,
                  followingCount: 0,
                  isFollowing: false,
                  followsMe: false,
                };
                const isMe = selectedPost.userId === currentUser?.uid;

                return (
                  <>
                    <div className={styles.detailAuthorSideCard}>
                      <div className={styles.detailAuthorTopRow}>
                        <UserAvatarCircle
                          photoUrl={authorProf.photoUrl}
                          name={authorProf.username}
                          size={64}
                          onClick={() => {
                            setSelectedPostId(null);
                            setSelectedProfileUid(authorProf.uid);
                          }}
                        />

                        <div className={styles.detailAuthorRightCol}>
                          <strong
                            className={styles.detailAuthorUsername}
                            onClick={() => {
                              setSelectedPostId(null);
                              setSelectedProfileUid(authorProf.uid);
                            }}
                          >
                            {authorProf.username || authorProf.displayName}
                          </strong>

                          {authorProf.biografia && (
                            <p className={styles.detailAuthorBioText}>
                              {authorProf.biografia}
                            </p>
                          )}

                          <div className={styles.detailAuthorCounters}>
                            <div>
                              <span>Entrenamientos</span>
                              <strong>{authorProf.workoutsCount}</strong>
                            </div>
                            <div
                              className={styles.clickableCounterBox}
                              onClick={() => {
                                setConnectionsSearch('');
                                setConnectionsModal({
                                  uid: authorProf.uid,
                                  mode: 'followers',
                                });
                              }}
                            >
                              <span>Seguidores</span>
                              <strong>{authorProf.followersCount}</strong>
                            </div>
                            <div
                              className={styles.clickableCounterBox}
                              onClick={() => {
                                setConnectionsSearch('');
                                setConnectionsModal({
                                  uid: authorProf.uid,
                                  mode: 'following',
                                });
                              }}
                            >
                              <span>Siguiendo</span>
                              <strong>{authorProf.followingCount}</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {!isMe ? (
                        <FollowActionButton
                          isFollowing={authorProf.isFollowing}
                          followsMe={authorProf.followsMe}
                          variant="fullWidth"
                          onClick={() => handleToggleFollow(authorProf.uid)}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => router.push('/progreso')}
                          className={styles.darkFullWidthBtn}
                        >
                          Ver tu perfil
                        </button>
                      )}
                    </div>

                    {renderSavedRoutinesDeckCard(
                      authorProf.uid,
                      isMe
                        ? 'Mis Rutinas'
                        : `Rutinas de ${authorProf.username}`,
                    )}
                  </>
                );
              })()}
            </aside>
          </div>
        ) : selectedAthleteProfile ? (
          /* =================================================================
              VISTA 2: PERFIL PÚBLICO DE UN ATLETA SELECCIONADO
             ================================================================= */
          <div className={styles.hevyTwoColLayout}>
            <div className={styles.leftFeedColumn}>
              <button
                type="button"
                className={styles.backNavBtn}
                onClick={() => {
                  setSelectedProfileUid(null);
                  router.replace('/comunidad');
                }}
              >
                <ArrowLeft size={17} />
                <span>Inicio</span>
              </button>

              <h1 className={styles.sectionPageTitle}>
                Entrenamientos de{' '}
                {selectedAthleteProfile.username ||
                  selectedAthleteProfile.displayName}
              </h1>

              {posts.filter((p) => p.userId === selectedAthleteProfile.uid)
                .length > 0 ? (
                posts
                  .filter((p) => p.userId === selectedAthleteProfile.uid)
                  .map((post) => (
                    <article
                      key={post.id}
                      className={styles.hevyPostCard}
                      onClick={() => setSelectedPostId(post.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className={styles.postAuthorHeader}>
                        <div className={styles.authorClickGroup}>
                          <UserAvatarCircle
                            photoUrl={post.userPhotoUrl}
                            name={post.userUsername}
                            size={44}
                          />
                          <div className={styles.authorTextMeta}>
                            <strong>
                              {post.userUsername || post.userFullName}
                            </strong>
                            <span>
                              {formatHevyRelativeDate(post.createdAtMs)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <h3 className={styles.postWorkoutTitle}>{post.title}</h3>
                      <div className={styles.postStatsStrip}>
                        <div>
                          <span>Duración</span>
                          <strong>
                            {formatHevyDuration(post.duracionSegundos)}
                          </strong>
                        </div>
                        <div>
                          <span>Volumen</span>
                          <strong>
                            {formatHevyVolume(post.volumenTotalKg)}
                          </strong>
                        </div>
                      </div>
                      {post.customPhotoUrl && (
                        <div className={styles.postUploadedPhotoWrap}>
                          <img
                            src={post.customPhotoUrl}
                            alt={post.title}
                            referrerPolicy="no-referrer"
                            className={styles.postUploadedPhotoImg}
                          />
                        </div>
                      )}
                    </article>
                  ))
              ) : (
                <div className={styles.emptyFeedBox}>
                  <Dumbbell size={32} color="var(--fg-gold-text)" />
                  <p>Este atleta aún no ha compartido entrenamientos.</p>
                </div>
              )}
            </div>

            <aside className={styles.rightSideColumn}>
              <div className={styles.myProfileCard}>
                <UserAvatarCircle
                  photoUrl={selectedAthleteProfile.photoUrl}
                  name={selectedAthleteProfile.username}
                  size={76}
                />
                <strong className={styles.profileMainUsername}>
                  {selectedAthleteProfile.username ||
                    selectedAthleteProfile.displayName}
                </strong>
                <span className={styles.profileSubDisplayName}>
                  {selectedAthleteProfile.displayName}
                </span>

                {selectedAthleteProfile.biografia && (
                  <p className={styles.profileBioText}>
                    {selectedAthleteProfile.biografia}
                  </p>
                )}

                <div className={styles.profileStatsRow3}>
                  <div>
                    <span>Entrenamientos</span>
                    <strong>{selectedAthleteProfile.workoutsCount}</strong>
                  </div>
                  <div
                    className={styles.clickableCounterBox}
                    onClick={() => {
                      setConnectionsSearch('');
                      setConnectionsModal({
                        uid: selectedAthleteProfile.uid,
                        mode: 'followers',
                      });
                    }}
                  >
                    <span>Seguidores</span>
                    <strong>{selectedAthleteProfile.followersCount}</strong>
                  </div>
                  <div
                    className={styles.clickableCounterBox}
                    onClick={() => {
                      setConnectionsSearch('');
                      setConnectionsModal({
                        uid: selectedAthleteProfile.uid,
                        mode: 'following',
                      });
                    }}
                  >
                    <span>Siguiendo</span>
                    <strong>{selectedAthleteProfile.followingCount}</strong>
                  </div>
                </div>

                {selectedAthleteProfile.uid !== currentUser?.uid && (
                  <FollowActionButton
                    isFollowing={selectedAthleteProfile.isFollowing}
                    followsMe={selectedAthleteProfile.followsMe}
                    variant="fullWidth"
                    onClick={() =>
                      handleToggleFollow(selectedAthleteProfile.uid)
                    }
                  />
                )}
              </div>

              {renderSavedRoutinesDeckCard(
                selectedAthleteProfile.uid,
                selectedAthleteProfile.uid === currentUser?.uid
                  ? 'Mis Rutinas'
                  : `Rutinas de ${selectedAthleteProfile.username}`,
              )}

              <div className={styles.suggestedAthletesCard}>
                <h3>Atletas sugeridos</h3>

                <div className={styles.suggestedAthletesStack}>
                  {suggestedAthletes.map((ath) => (
                    <div key={ath.uid} className={styles.suggestedItemRow}>
                      <div
                        className={styles.suggestedItemLeft}
                        onClick={() => setSelectedProfileUid(ath.uid)}
                      >
                        <UserAvatarCircle
                          photoUrl={ath.photoUrl}
                          name={ath.username}
                          size={44}
                        />
                        <div className={styles.suggestedItemNames}>
                          <strong>{ath.username || ath.displayName}</strong>
                          <span>{ath.displayName}</span>
                        </div>
                      </div>

                      <FollowActionButton
                        isFollowing={ath.isFollowing}
                        followsMe={ath.followsMe}
                        variant="inline"
                        onClick={() => handleToggleFollow(ath.uid)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        ) : (
          /* =================================================================
              VISTA 3: INICIO (FEED DE PUBLICACIONES + MI PERFIL + MIS RUTINAS + ATLETAS SUGERIDOS)
             ================================================================= */
          <div className={styles.hevyTwoColLayout}>
            <div className={styles.leftFeedColumn}>
              <div className={styles.feedHeaderBar}>
                <h1 className={styles.sectionPageTitle}>Inicio</h1>

                <div className={styles.feedHeaderRightActions}>
                  <div className={styles.searchBarBox} data-tour="comunidad-buscar">
                    <Search size={15} color="var(--fg-text-muted)" />
                    <input
                      type="text"
                      placeholder="Buscar atletas o entrenos..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className={styles.clearInputBtn}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    className={styles.shareWorkoutGoldBtn}
                    data-tour="comunidad-compartir"
                    onClick={() => setIsShareModalOpen(true)}
                  >
                    <Plus size={15} /> Compartir entreno
                  </button>
                </div>
              </div>

              {searchQuery.trim() !== '' && (
                <div className={styles.searchResultsCard}>
                  <span className={styles.searchCardKicker}>
                    ATLETAS ENCONTRADOS ({searchedAthletes.length})
                  </span>
                  {searchedAthletes.length > 0 ? (
                    <div className={styles.suggestedAthletesStack}>
                      {searchedAthletes.map((ath) => (
                        <div key={ath.uid} className={styles.suggestedItemRow}>
                          <div
                            className={styles.suggestedItemLeft}
                            onClick={() => setSelectedProfileUid(ath.uid)}
                          >
                            <UserAvatarCircle
                              photoUrl={ath.photoUrl}
                              name={ath.username}
                              size={42}
                            />
                            <div className={styles.suggestedItemNames}>
                              <strong>{ath.username || ath.displayName}</strong>
                              <span>
                                {ath.displayName} · {ath.workoutsCount} entrenos
                              </span>
                            </div>
                          </div>

                          {ath.uid !== currentUser?.uid && (
                            <FollowActionButton
                              isFollowing={ath.isFollowing}
                              followsMe={ath.followsMe}
                              variant="inline"
                              onClick={() => handleToggleFollow(ath.uid)}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.emptySuggestedText}>
                      No se encontraron atletas con “{searchQuery}”.
                    </p>
                  )}
                </div>
              )}

              {filteredPosts.length > 0 ? (
                filteredPosts.map((post) => {
                  const liked = post.likesUserIds.includes(
                    currentUser?.uid || '',
                  );
                  const visibleExercises = post.ejercicios.slice(0, 3);
                  const remainingCount = Math.max(
                    0,
                    post.ejercicios.length - 3,
                  );

                  return (
                    <article key={post.id} className={styles.hevyPostCard}>
                      <div className={styles.postAuthorHeader}>
                        <div
                          className={styles.authorClickGroup}
                          onClick={() => setSelectedProfileUid(post.userId)}
                        >
                          <UserAvatarCircle
                            photoUrl={post.userPhotoUrl}
                            name={post.userUsername}
                            size={44}
                          />
                          <div className={styles.authorTextMeta}>
                            <strong>
                              {post.userUsername || post.userFullName}
                            </strong>
                            <span>
                              {formatHevyRelativeDate(post.createdAtMs)}
                            </span>
                          </div>
                        </div>

                        {post.userId === currentUser?.uid && (
                          <button
                            type="button"
                            className={styles.deletePostIconBtn}
                            onClick={() => handleDeletePost(post.id)}
                            title="Eliminar publicación"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <div
                        className={styles.postClickableBody}
                        onClick={() => setSelectedPostId(post.id)}
                      >
                        <h3 className={styles.postWorkoutTitle}>{post.title}</h3>

                        <div className={styles.postStatsStrip}>
                          <div>
                            <span>Duración</span>
                            <strong>
                              {formatHevyDuration(post.duracionSegundos)}
                            </strong>
                          </div>
                          <div>
                            <span>Volumen</span>
                            <strong>
                              {formatHevyVolume(post.volumenTotalKg)}
                            </strong>
                          </div>
                        </div>

                        {post.customPhotoUrl && (
                          <div
                            className={styles.postUploadedPhotoWrap}
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxImageUrl(post.customPhotoUrl);
                            }}
                          >
                            <img
                              src={post.customPhotoUrl}
                              alt={post.title}
                              referrerPolicy="no-referrer"
                              className={styles.postUploadedPhotoImg}
                            />
                          </div>
                        )}

                        <div className={styles.cardDivider} />

                        <div className={styles.previewExercisesStack}>
                          {visibleExercises.map((ex, idx) => {
                            const catalogGif = resolveExerciseGif(ex);
                            return (
                              <div
                                key={idx}
                                className={styles.previewExerciseRow}
                              >
                                <ExerciseGifAvatar
                                  src={catalogGif}
                                  fallbackSrc={ex.mediaUrl}
                                  alt={ex.nombre}
                                  size="small"
                                />
                                <span>
                                  {ex.series?.length || 0} series {ex.nombre}
                                </span>
                              </div>
                            );
                          })}

                          {remainingCount > 0 && (
                            <span className={styles.moreExercisesText}>
                              Ver {remainingCount} más ejercicios
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={styles.cardDivider} />

                      <div className={styles.socialActionsRow}>
                        <div className={styles.socialLeftCluster}>
                          <button
                            type="button"
                            onClick={() => handleTogglePostLike(post)}
                            className={`${styles.socialActionBtn} ${
                              liked ? styles.socialActionLiked : ''
                            }`}
                          >
                            <BurstIcon active={liked}>
                              <ThumbsUp
                                size={18}
                                fill={liked ? 'var(--fgt-text-251-191-36-025)' : 'none'}
                              />
                            </BurstIcon>
                            <AnimatedCount value={post.likesUserIds.length} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenCommentsByPost((prev) => ({
                                ...prev,
                                [post.id]: !prev[post.id],
                              }))
                            }
                            className={`${styles.socialActionBtn} ${
                              openCommentsByPost[post.id]
                                ? styles.socialActionActive
                                : ''
                            }`}
                            aria-expanded={Boolean(openCommentsByPost[post.id])}
                            title={
                              openCommentsByPost[post.id]
                                ? 'Ocultar comentarios'
                                : 'Ver comentarios'
                            }
                          >
                            <BurstIcon
                              active={Boolean(openCommentsByPost[post.id])}
                            >
                              <MessageCircle
                                size={18}
                                fill={
                                  openCommentsByPost[post.id]
                                    ? 'var(--fgt-text-251-191-36-025)'
                                    : 'none'
                                }
                              />
                            </BurstIcon>
                            <AnimatedCount value={post.comments?.length || 0} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (navigator.clipboard) {
                                navigator.clipboard.writeText(
                                  `${window.location.origin}/comunidad?postId=${post.id}`,
                                );
                                showToast(
                                  'Enlace copiado al portapapeles',
                                  'success',
                                );
                              }
                            }}
                            className={styles.socialActionBtn}
                            title="Compartir enlace"
                          >
                            <Share size={18} />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleCopyItemsToRoutineCreator(
                              post.title,
                              post.userUsername || post.userFullName,
                              post.ejercicios,
                              `feed-${post.id}`,
                            )
                          }
                          className={`${styles.saveRoutineBookmarkBtn} ${
                            savingRoutineKey === `feed-${post.id}`
                              ? styles.saveRoutineBookmarkSaved
                              : ''
                          }`}
                          title="Guardar y editar en el Creador de Rutinas"
                        >
                          <BurstIcon
                            active={savingRoutineKey === `feed-${post.id}`}
                          >
                            {savingRoutineKey === `feed-${post.id}` ? (
                              <BookmarkCheck size={18} />
                            ) : (
                              <Bookmark size={18} />
                            )}
                          </BurstIcon>
                        </button>
                      </div>

                      {renderCommentsAndInputBlock(post, { collapsible: true })}
                    </article>
                  );
                })
              ) : (
                <div className={styles.emptyFeedBox}>
                  <Dumbbell size={36} color="var(--fg-gold-text)" />
                  <h3>Aún no hay entrenamientos compartidos</h3>
                  <p>
                    Publica uno de tus entrenamientos realizados para iniciar el
                    feed de la Comunidad.
                  </p>
                  <button
                    type="button"
                    className={styles.shareWorkoutGoldBtn}
                    onClick={() => setIsShareModalOpen(true)}
                  >
                    <Plus size={15} /> Compartir mi entrenamiento
                  </button>
                </div>
              )}
            </div>

            <aside className={styles.rightSideColumn} data-tour="comunidad-perfil">
              <div className={styles.myProfileCard}>
                <UserAvatarCircle
                  photoUrl={myProfile?.photoUrl}
                  name={myProfile?.username || myProfile?.displayName}
                  size={74}
                />
                <strong className={styles.profileMainUsername}>
                  {myProfile?.username ||
                    myProfile?.displayName ||
                    'Atleta FrameGym'}
                </strong>
                <span className={styles.profileSubDisplayName}>
                  {myProfile?.displayName || ''}
                </span>

                {myProfile?.biografia && (
                  <p className={styles.profileBioText}>
                    {myProfile.biografia}
                  </p>
                )}

                <div className={styles.profileStatsRow3}>
                  <div>
                    <span>Entrenamientos</span>
                    <strong>{myProfile?.workoutsCount || 0}</strong>
                  </div>
                  <div
                    className={styles.clickableCounterBox}
                    onClick={() => {
                      if (!myProfile) return;
                      setConnectionsSearch('');
                      setConnectionsModal({
                        uid: myProfile.uid,
                        mode: 'followers',
                      });
                    }}
                  >
                    <span>Seguidores</span>
                    <strong>{myProfile?.followersCount || 0}</strong>
                  </div>
                  <div
                    className={styles.clickableCounterBox}
                    onClick={() => {
                      if (!myProfile) return;
                      setConnectionsSearch('');
                      setConnectionsModal({
                        uid: myProfile.uid,
                        mode: 'following',
                      });
                    }}
                  >
                    <span>Siguiendo</span>
                    <strong>{myProfile?.followingCount || 0}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  className={styles.darkFullWidthBtn}
                  onClick={() => router.push('/progreso')}
                >
                  Ver tu perfil
                </button>

                {myWorkouts[0] && (
                  <div className={styles.recentActivityBlock}>
                    <h4>Actividad reciente</h4>
                    <div
                      className={styles.recentActivityRow}
                      onClick={() => {
                        const mySharedPost = posts.find(
                          (p) => p.userId === currentUser?.uid,
                        );
                        if (mySharedPost) {
                          setSelectedPostId(mySharedPost.id);
                        } else {
                          router.push('/progreso');
                        }
                      }}
                    >
                      <strong>{myWorkouts[0].rutinaNombre}</strong>
                      <span>
                        {myWorkouts[0].fecha ||
                          formatHevyRelativeDate(myWorkouts[0].timestamp)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {currentUser?.uid &&
                renderSavedRoutinesDeckCard(currentUser.uid, 'Mis Rutinas')}

              <div className={styles.suggestedAthletesCard}>
                <h3>Atletas sugeridos</h3>

                <div className={styles.suggestedAthletesStack}>
                  {suggestedAthletes.map((ath) => (
                    <div key={ath.uid} className={styles.suggestedItemRow}>
                      <div
                        className={styles.suggestedItemLeft}
                        onClick={() => setSelectedProfileUid(ath.uid)}
                      >
                        <UserAvatarCircle
                          photoUrl={ath.photoUrl}
                          name={ath.username}
                          size={44}
                        />
                        <div className={styles.suggestedItemNames}>
                          <strong>{ath.username || ath.displayName}</strong>
                          <span>{ath.displayName}</span>
                        </div>
                      </div>

                      <FollowActionButton
                        isFollowing={ath.isFollowing}
                        followsMe={ath.followsMe}
                        variant="inline"
                        onClick={() => handleToggleFollow(ath.uid)}
                      />
                    </div>
                  ))}

                  {suggestedAthletes.length === 0 && (
                    <p className={styles.emptySuggestedText}>
                      No hay más atletas sugeridos por ahora.
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* MODAL DE SEGUIDORES Y SEGUIDOS ESTILO INSTAGRAM */}
      {connectionsModal && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setConnectionsModal(null)}
        >
          <div
            className={styles.igConnectionsModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.igModalHeader}>
              <button
                type="button"
                className={styles.igModalCloseBtn}
                onClick={() => setConnectionsModal(null)}
              >
                <X size={20} />
              </button>
              <h3>
                {connectionsModal.mode === 'followers'
                  ? 'Seguidores'
                  : 'Seguidos'}
              </h3>
              <span style={{ width: 28 }} />
            </div>

            <div className={styles.igModalSearchBox}>
              <Search size={15} color="var(--fg-text-muted)" />
              <input
                type="text"
                placeholder="Buscar"
                value={connectionsSearch}
                onChange={(e) => setConnectionsSearch(e.target.value)}
              />
              {connectionsSearch && (
                <button
                  type="button"
                  onClick={() => setConnectionsSearch('')}
                  className={styles.clearInputBtn}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className={styles.igModalScrollList}>
              {connectionsModalPeople.length > 0 ? (
                connectionsModalPeople.map((person) => (
                  <div key={person.uid} className={styles.igModalUserRow}>
                    <div
                      className={styles.igModalUserLeft}
                      onClick={() => {
                        setConnectionsModal(null);
                        setSelectedPostId(null);
                        setSelectedRoutine(null);
                        setSelectedProfileUid(person.uid);
                      }}
                    >
                      <UserAvatarCircle
                        photoUrl={person.photoUrl}
                        name={person.username}
                        size={44}
                      />
                      <div className={styles.igModalUserNames}>
                        <strong>{person.username || person.displayName}</strong>
                        <span>{person.displayName}</span>
                      </div>
                    </div>

                    {person.uid !== currentUser?.uid && (
                      <FollowActionButton
                        isFollowing={person.isFollowing}
                        followsMe={person.followsMe}
                        variant="pill"
                        onClick={() => handleToggleFollow(person.uid)}
                      />
                    )}
                  </div>
                ))
              ) : (
                <p
                  className={styles.emptySuggestedText}
                  style={{ padding: 24, textAlign: 'center' }}
                >
                  {connectionsSearch
                    ? 'No se encontraron usuarios con ese nombre.'
                    : connectionsModal.mode === 'followers'
                    ? 'Aún no tiene seguidores.'
                    : 'Aún no sigue a ningún atleta.'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VISOR LIGHTBOX PARA VER LA IMAGEN SUBIDA EN EL POST EN TAMAÑO COMPLETO */}
      {lightboxImageUrl && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className={styles.lightboxModalBox}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={styles.lightboxCloseBtn}
              onClick={() => setLightboxImageUrl(null)}
            >
              <X size={20} />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Foto del entrenamiento"
              className={styles.lightboxFullImg}
            />
          </div>
        </div>
      )}

      {/* MODAL PARA COMPARTIR ENTRENAMIENTO REALIZADO */}
      {isShareModalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setIsShareModalOpen(false)}
        >
          <div
            className={styles.shareModalWindow}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.shareModalTop}>
              <h3>Compartir entrenamiento en Comunidad</h3>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className={styles.clearInputBtn}
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.shareModalList}>
              <div className={styles.sharePhotoAttachmentBox}>
                <label className={styles.attachPhotoBtn}>
                  <Camera size={16} color="var(--fg-gold-text)" />
                  <span>
                    {shareCustomPhoto
                      ? 'Cambiar foto adjunta'
                      : 'Adjuntar foto al entrenamiento (opcional)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        try {
                          const dataUrl = await compressFileToDataUrl(f);
                          setShareCustomPhoto(dataUrl);
                        } catch {
                          showToast('No se pudo procesar la foto', 'error');
                        }
                      }
                    }}
                  />
                </label>

                {shareCustomPhoto && (
                  <div className={styles.sharePhotoPreviewRow}>
                    <img src={shareCustomPhoto} alt="Vista previa" />
                    <button
                      type="button"
                      onClick={() => setShareCustomPhoto('')}
                      className={styles.clearInputBtn}
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
              </div>

              {myWorkouts.length > 0 ? (
                myWorkouts.slice(0, 12).map((w) => (
                  <div key={w.id} className={styles.shareWorkoutCardRow}>
                    <div>
                      <strong>{w.rutinaNombre || 'Entrenamiento'}</strong>
                      <span>
                        <Calendar size={12} />{' '}
                        {w.fecha || formatHevyRelativeDate(w.timestamp)} ·{' '}
                        {formatHevyDuration(w.duracionSegundos)} ·{' '}
                        {formatHevyVolume(w.volumenTotalKg)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={sharingWorkout}
                      onClick={() => handleShareWorkout(w)}
                      className={styles.shareWorkoutGoldBtn}
                    >
                      Publicar
                    </button>
                  </div>
                ))
              ) : (
                <p className={styles.emptySuggestedText}>
                  Aún no tienes entrenamientos guardados en tu historial para
                  compartir.
                </p>
              )}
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

      <Footer />
    </div>
    </MotionConfig>
  );
}

export default function ComunidadPage() {
  return (
    <Suspense fallback={<ComunidadSkeleton />}>
      <ComunidadContent />
    </Suspense>
  );
}