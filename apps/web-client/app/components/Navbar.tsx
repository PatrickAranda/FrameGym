'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useMemo } from 'react';
import { auth, db } from '@/lib/firebase';
import { watchDirectory } from '@/lib/services/directory.api';
import { onAuthStateChanged } from 'firebase/auth';
import { useSocioAccess } from './onboarding/SocioAccessProvider';
import NavLockBadge from './onboarding/NavLockBadge';
import ThemeToggle from './theme/ThemeToggle';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getDocsCached } from '@/lib/firestoreCache';
import styles from './Navbar.module.css';
import Image from 'next/image';
import logoMancuerna from '@/public/images/Mancuerna-Amarilla-Logo.jpg';
import {
  Bell,
  Heart,
  MessageCircle,
  UserPlus,
  Check,
  User as UserLucideIcon,
  CornerDownRight,
  AtSign,
} from 'lucide-react';

const UserIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--fgt-text-facc15)"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
    <circle cx="12" cy="7" r="4"></circle>
  </svg>
);

const AccountIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const SupportIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <path d="M12 17h.01" />
  </svg>
);

const LogoutIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

interface BasicProfile {
  uid: string;
  username: string;
  displayName: string;
  photoUrl: string;
}

type NotifKind =
  | 'like'
  | 'comment_like'
  | 'comment'
  | 'reply'
  | 'mention'
  | 'follow';

interface CommunityNotificationItem {
  id: string;
  key: string;
  type: NotifKind;
  actorUid: string;
  actorName: string;
  actorPhotoUrl: string;
  postId: string;
  postTitle: string;
  commentText: string;
  createdAtMs: number;
}

interface NavbarProps {
  onLogout: () => void;
}

function parseMs(raw: any): number {
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?._seconds === 'number') return raw._seconds * 1000;
  const parsed = new Date(raw).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

function classifyNotificationType(
  rawTypeStr: string,
  commentBody: string,
): NotifKind {
  const t = rawTypeStr.toLowerCase().trim();
  if (t.includes('follow') || t.includes('seguidor')) return 'follow';
  if (t.includes('mention') || t.includes('mencion')) return 'mention';
  if (t.includes('reply') || t.includes('respuesta')) return 'reply';
  if (t.includes('comment') && t.includes('like')) return 'comment_like';
  if (t.includes('comment') || t.includes('comentario')) return 'comment';
  if (commentBody.length > 0 && !t.includes('like')) return 'comment';
  return 'like';
}

function formatShortNotifTime(ms: number): string {
  if (!ms) return 'ahora';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'ahora';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} h`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days} d`;
  return new Date(ms).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'short',
  });
}

export default function Navbar({ onLogout }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  // Sin membresía activa, las secciones de socio muestran un candado.
  const { status: accessStatus, hasMembership, isStaff } = useSocioAccess();
  const sectionsLocked = accessStatus === 'ready' && !hasMembership && !isStaff;

  const [isMenuOpen, setMenuOpen] = useState(false);
  const [isNotifOpen, setNotifOpen] = useState(false);
  const [currentUid, setCurrentUid] = useState('');
  const [profilesByUid, setProfilesByUid] = useState<
    Record<string, BasicProfile>
  >({});
  const [myFollowingMap, setMyFollowingMap] = useState<Record<string, string>>(
    {},
  );
  const [myFollowersSet, setMyFollowersSet] = useState<Set<string>>(new Set());
  const [rawNotifDocs, setRawNotifDocs] = useState<any[]>([]);
  const [rawFollowDocs, setRawFollowDocs] = useState<any[]>([]);
  const [seenKeys, setSeenKeys] = useState<Set<string>>(new Set());
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
  const [hoveredUnfollowKey, setHoveredUnfollowKey] = useState<string | null>(
    null,
  );

  // Foto de perfil del usuario (misma que se muestra en Progreso: users/{uid}.photoUrl)
  const [myPhotoUrl, setMyPhotoUrl] = useState('');
  const [myInitials, setMyInitials] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const navLinksRef = useRef<HTMLUListElement>(null);

  // En móvil las secciones van en una tira deslizable: centra la sección activa
  useEffect(() => {
    const list = navLinksRef.current;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const active = list.querySelector<HTMLElement>(`a.${styles.active}`);
    if (!active) return;
    const item = active.parentElement ?? active;
    list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [pathname]);

  const wikiMuscleActivePaths = [
    '/wikimuscle',
    '/atlas-muscular',
    '/calculadora-imc',
    '/calculadora-calorias',
    '/nutri-guia',
  ];
  const isWikiMuscleActive = wikiMuscleActivePaths.some((path) =>
    pathname.startsWith(path),
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let unsubProfiles: (() => void) | null = null;
    let unsubUsers: (() => void) | null = null;
    let unsubNotifs: (() => void) | null = null;
    let unsubFollowers: (() => void) | null = null;
    let unsubMyFollowing: (() => void) | null = null;
    let unsubMe: (() => void) | null = null;

    // Corta TODOS los listeners antes de volver a crearlos o al cerrar sesión.
    // Antes solo se cortaba `unsubMe`: los demás quedaban duplicados y vivos
    // tras cerrar sesión, lo que provoca en Firestore 12 el error
    // "INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9 / b815)".
    const stopListeners = () => {
      [unsubProfiles, unsubUsers, unsubNotifs, unsubFollowers, unsubMyFollowing, unsubMe].forEach(
        (fn) => {
          try {
            fn?.();
          } catch {}
        },
      );
      unsubProfiles = unsubUsers = unsubNotifs = unsubFollowers = unsubMyFollowing = unsubMe = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      stopListeners();
      if (!user) {
        setCurrentUid('');
        setMyPhotoUrl('');
        setMyInitials('');
        setRawNotifDocs([]);
        setRawFollowDocs([]);
        return;
      }

      const uid = user.uid;
      setCurrentUid(uid);

      unsubMe = onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          const u = snap.data() || {};
          const url = String(
            u.photoUrl || u.profile?.photoUrl || user.photoURL || '',
          ).trim();
          setMyPhotoUrl(url);
          setAvatarFailed(false);
          const n = String(u.nombre || user.displayName || '').trim();
          const a = String(u.apellido || '').trim();
          setMyInitials(
            `${n.charAt(0)}${a.charAt(0)}`.toUpperCase() ||
              String(user.email || '?').charAt(0).toUpperCase(),
          );
        },
        () => {},
      );

      try {
        const rawSeen = localStorage.getItem(`fg_seen_notifs_${uid}`);
        if (rawSeen) {
          setSeenKeys(new Set(JSON.parse(rawSeen)));
        }
      } catch {}

      // Perfiles de comunidad: una lectura cacheada (10 min) en vez de un
      // listener sobre la colección completa que se recreaba en cada página.
      let profilesCancelled = false;
      unsubProfiles = () => {
        profilesCancelled = true;
      };
      getDocsCached('community_profiles', 10 * 60 * 1000).then(
        (snap) => {
          if (profilesCancelled) return;
          setProfilesByUid((prev) => {
            const next = { ...prev };
            snap.docs.forEach((d) => {
              const data = d.data() || {};
              const pUid = String(data.uid || d.id);
              const nombre = String(data.nombre || '').trim();
              const apellido = String(data.apellido || '').trim();
              const displayName = String(
                data.displayName ||
                  `${nombre} ${apellido}`.trim() ||
                  'Atleta FrameGym',
              );
              const username = String(data.username || '')
                .trim()
                .replace(/^@/, '');
              next[pUid] = {
                uid: pUid,
                username: username || displayName,
                displayName,
                photoUrl: String(
                  data.photoUrl || next[pUid]?.photoUrl || '',
                ).trim(),
              };
            });
            return next;
          });
        },
        () => {},
      );

      // Directorio público desde el backend (ya no se lee `users` completo).
      unsubUsers = watchDirectory((list) => {
          setProfilesByUid((prev) => {
            const next = { ...prev };
            list.forEach((u) => {
              const pUid = u.uid;
              const existing = next[pUid];
              const pers = { username: '' };
              const nombre = String(u.nombre || '').trim();
              const apellido = String(u.apellido || '').trim();
              const displayName =
                existing?.displayName ||
                `${nombre} ${apellido}`.trim() ||
                'Atleta FrameGym';
              const username = String(
                existing?.username || u.username || pers.username || '',
              )
                .trim()
                .replace(/^@/, '');
              next[pUid] = {
                uid: pUid,
                username: username || displayName,
                displayName,
                photoUrl: String(
                  existing?.photoUrl || u.photoUrl || '',
                ).trim(),
              };
            });
            return next;
          });
      });

      // A quiénes sigo yo
      unsubMyFollowing = onSnapshot(
        query(
          collection(db, 'community_follows'),
          where('followerUid', '==', uid),
        ),
        (snap) => {
          const map: Record<string, string> = {};
          snap.docs.forEach((d) => {
            const data = d.data() || {};
            const followed = String(data.followedUid || '');
            if (followed) map[followed] = d.id;
          });
          setMyFollowingMap(map);
        },
        () => {},
      );

      // Quiénes me siguen a mí (para saber si mostrar "Seguir también" o solo "Seguir")
      unsubFollowers = onSnapshot(
        query(
          collection(db, 'community_follows'),
          where('followedUid', '==', uid),
        ),
        (snap) => {
          const followers = new Set<string>();
          const docsList = snap.docs.map((d) => {
            const data = d.data() || {};
            const fUid = String(data.followerUid || '');
            if (fUid) followers.add(fUid);
            return {
              id: d.id,
              ...data,
            };
          });
          setMyFollowersSet(followers);
          setRawFollowDocs(docsList);
        },
        () => {},
      );

      unsubNotifs = onSnapshot(
        query(
          collection(db, 'community_notifications'),
          where('targetUid', '==', uid),
        ),
        (snap) => {
          setRawNotifDocs(
            snap.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            })),
          );
        },
        () => {},
      );
    });

    return () => {
      unsubAuth();
      stopListeners();
    };
  }, []);

  const notifications = useMemo<CommunityNotificationItem[]>(() => {
    if (!currentUid) return [];

    const items: CommunityNotificationItem[] = [];
    const seenFollowActors = new Set<string>();
    const dedupSignatureSet = new Set<string>();

    rawNotifDocs.forEach((d) => {
      const actorUid = String(d.actorUid || d.userId || '');
      if (!actorUid || actorUid === currentUid) return;

      const commentBody = String(
        d.commentText ||
          d.text ||
          d.comment ||
          d.preview ||
          d.message ||
          '',
      ).trim();

      const type = classifyNotificationType(
        String(d.type || d.kind || ''),
        commentBody,
      );

      if (type === 'follow') {
        seenFollowActors.add(actorUid);
      }

      const actorProf = profilesByUid[actorUid];
      const actorName =
        actorProf?.username ||
        String(d.actorName || d.userUsername || 'Atleta FrameGym').replace(
          /^@/,
          '',
        );
      const actorPhotoUrl =
        actorProf?.photoUrl || String(d.actorPhotoUrl || d.userPhotoUrl || '');
      const postId = String(d.postId || '');
      const postTitle = String(d.postTitle || d.title || 'tu entrenamiento');
      const createdAtMs = parseMs(d.createdAtMs || d.createdAt || d.timestamp);

      const minuteBucket = Math.floor(createdAtMs / 60000);
      const sig =
        type === 'like'
          ? `like_${actorUid}_${postId}_${minuteBucket}`
          : type === 'follow'
          ? `follow_${actorUid}`
          : `${type}_${actorUid}_${postId}_${commentBody}_${minuteBucket}`;

      if (dedupSignatureSet.has(sig)) return;
      dedupSignatureSet.add(sig);

      items.push({
        id: d.id,
        key: `notif_${d.id}`,
        type,
        actorUid,
        actorName,
        actorPhotoUrl,
        postId,
        postTitle,
        commentText: commentBody,
        createdAtMs,
      });
    });

    rawFollowDocs.forEach((d) => {
      const followerUid = String(d.followerUid || '');
      if (
        !followerUid ||
        followerUid === currentUid ||
        seenFollowActors.has(followerUid)
      ) {
        return;
      }
      seenFollowActors.add(followerUid);
      const actorProf = profilesByUid[followerUid];
      items.push({
        id: d.id,
        key: `follow_${followerUid}`,
        type: 'follow',
        actorUid: followerUid,
        actorName: actorProf?.username || actorProf?.displayName || 'Atleta',
        actorPhotoUrl: actorProf?.photoUrl || '',
        postId: '',
        postTitle: '',
        commentText: '',
        createdAtMs: parseMs(d.createdAtMs || d.createdAt),
      });
    });

    return items.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 45);
  }, [currentUid, rawNotifDocs, rawFollowDocs, profilesByUid]);

  const groupedNotifications = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const thirtyDaysMs = 30 * oneDayMs;

    const today: CommunityNotificationItem[] = [];
    const thisMonth: CommunityNotificationItem[] = [];
    const earlier: CommunityNotificationItem[] = [];

    notifications.forEach((item) => {
      const age = now - item.createdAtMs;
      if (age <= oneDayMs) {
        today.push(item);
      } else if (age <= thirtyDaysMs) {
        thisMonth.push(item);
      } else {
        earlier.push(item);
      }
    });

    return { today, thisMonth, earlier };
  }, [notifications]);

  const unreadCount = notifications.filter(
    (n) => !seenKeys.has(n.key),
  ).length;

  const markAllAsRead = () => {
    if (!currentUid) return;
    const nextSet = new Set(seenKeys);
    notifications.forEach((n) => nextSet.add(n.key));
    setSeenKeys(nextSet);
    try {
      localStorage.setItem(
        `fg_seen_notifs_${currentUid}`,
        JSON.stringify(Array.from(nextSet)),
      );
    } catch {}
  };

  const handleSelectNotification = (item: CommunityNotificationItem) => {
    if (currentUid) {
      const nextSet = new Set(seenKeys);
      nextSet.add(item.key);
      setSeenKeys(nextSet);
      try {
        localStorage.setItem(
          `fg_seen_notifs_${currentUid}`,
          JSON.stringify(Array.from(nextSet)),
        );
      } catch {}
    }

    setNotifOpen(false);

    if (item.type === 'follow' || !item.postId) {
      router.push(
        `/comunidad?profileUid=${encodeURIComponent(item.actorUid)}&ts=${Date.now()}`,
      );
    } else {
      router.push(
        `/comunidad?postId=${encodeURIComponent(item.postId)}&ts=${Date.now()}`,
      );
    }
  };

  const handleToggleFollowBack = async (
    e: React.MouseEvent,
    targetUid: string,
  ) => {
    e.stopPropagation();
    if (!currentUid || !targetUid || followBusyUid === targetUid) return;

    setFollowBusyUid(targetUid);
    try {
      const existingDocId = myFollowingMap[targetUid];
      if (existingDocId) {
        await deleteDoc(doc(db, 'community_follows', existingDocId));
      } else {
        const docId = `${currentUid}_${targetUid}`;
        const nowMs = Date.now();
        await setDoc(doc(db, 'community_follows', docId), {
          followerUid: currentUid,
          followedUid: targetUid,
          createdAtMs: nowMs,
        });

        const myProf = profilesByUid[currentUid];
        await addDoc(collection(db, 'community_notifications'), {
          type: 'follow',
          targetUid,
          actorUid: currentUid,
          actorName: myProf?.username || myProf?.displayName || 'Atleta',
          actorPhotoUrl: myProf?.photoUrl || '',
          postId: '',
          postTitle: '',
          commentText: '',
          createdAtMs: nowMs,
          read: false,
        });
      }
    } catch (err) {
      console.error('Error al actualizar seguimiento:', err);
    } finally {
      setFollowBusyUid(null);
    }
  };

  const renderNotificationRow = (item: CommunityNotificationItem) => {
    const isUnread = !seenKeys.has(item.key);
    const iFollowThem = Boolean(myFollowingMap[item.actorUid]);
    const theyFollowMe =
      item.type === 'follow' || myFollowersSet.has(item.actorUid);
    const isHoveredUnfollow = hoveredUnfollowKey === item.key;

    // Regla 1: "Seguir también" SOLO si esa persona me sigue y yo no la sigo. Si ninguno se sigue -> "Seguir".
    const followButtonLabel = iFollowThem
      ? isHoveredUnfollow
        ? 'Dejar de seguir'
        : 'Siguiendo'
      : theyFollowMe
      ? 'Seguir también'
      : 'Seguir';

    return (
      <div
        key={item.key}
        onClick={() => handleSelectNotification(item)}
        className={`${styles.notifItemBtn} ${
          isUnread ? styles.notifItemUnread : ''
        }`}
      >
        <div className={styles.notifAvatarWrap}>
          <div className={styles.notifAvatarCircle}>
            {item.actorPhotoUrl ? (
              <img
                src={item.actorPhotoUrl}
                alt={item.actorName}
                referrerPolicy="no-referrer"
              />
            ) : (
              <UserLucideIcon size={20} color="var(--fgt-text-facc15)" />
            )}
          </div>

          <span
            className={`${styles.notifMiniBadge} ${
              item.type === 'like' || item.type === 'comment_like'
                ? styles.badgeHeartBg
                : item.type === 'follow'
                ? styles.badgeFollowBg
                : styles.badgeCommentBg
            }`}
          >
            {item.type === 'like' || item.type === 'comment_like' ? (
              <Heart size={10} fill="#ffffff" color="#ffffff" />
            ) : item.type === 'follow' ? (
              <UserPlus size={10} color="#ffffff" />
            ) : item.type === 'mention' ? (
              <AtSign size={10} color="#050a18" strokeWidth={3} />
            ) : item.type === 'reply' ? (
              <CornerDownRight size={10} color="#050a18" strokeWidth={3} />
            ) : (
              <MessageCircle size={10} fill="#050a18" color="#050a18" />
            )}
          </span>
        </div>

        <div className={styles.notifItemContent}>
          <p>
            {item.type === 'follow' ? (
              <>
                <strong>{item.actorName}</strong> comenzó a seguirte.{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            ) : item.type === 'mention' ? (
              <>
                <strong>{item.actorName}</strong> te mencionó en un comentario
                en <strong>{item.postTitle}</strong>
                {item.commentText ? (
                  <span className={styles.notifQuoteText}>
                    : &ldquo;{item.commentText}&rdquo;
                  </span>
                ) : (
                  '.'
                )}{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            ) : item.type === 'reply' ? (
              <>
                <strong>{item.actorName}</strong> respondió a tu comentario en{' '}
                <strong>{item.postTitle}</strong>
                {item.commentText ? (
                  <span className={styles.notifQuoteText}>
                    : &ldquo;{item.commentText}&rdquo;
                  </span>
                ) : (
                  '.'
                )}{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            ) : item.type === 'comment' ? (
              <>
                <strong>{item.actorName}</strong> comentó en tu entrenamiento{' '}
                <strong>{item.postTitle}</strong>
                {item.commentText ? (
                  <span className={styles.notifQuoteText}>
                    : &ldquo;{item.commentText}&rdquo;
                  </span>
                ) : (
                  '.'
                )}{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            ) : item.type === 'comment_like' ? (
              <>
                A <strong>{item.actorName}</strong> le gustó tu comentario
                {item.commentText ? (
                  <span className={styles.notifQuoteText}>
                    : &ldquo;{item.commentText}&rdquo;
                  </span>
                ) : (
                  '.'
                )}{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            ) : (
              <>
                A <strong>{item.actorName}</strong> le gustó tu entrenamiento{' '}
                <strong>{item.postTitle}</strong>.{' '}
                <span className={styles.notifTimeInline}>
                  {formatShortNotifTime(item.createdAtMs)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className={styles.notifRightAction}>
          {item.type === 'follow' || !iFollowThem ? (
            <button
              type="button"
              disabled={followBusyUid === item.actorUid}
              onMouseEnter={() => setHoveredUnfollowKey(item.key)}
              onMouseLeave={() => setHoveredUnfollowKey(null)}
              onClick={(e) => handleToggleFollowBack(e, item.actorUid)}
              className={
                iFollowThem
                  ? isHoveredUnfollow
                    ? styles.unfollowHoverPillBtn
                    : styles.followingPillBtn
                  : styles.followBackPillBtn
              }
            >
              {followButtonLabel}
            </button>
          ) : (
            isUnread && <span className={styles.notifBlueDot} />
          )}
        </div>
      </div>
    );
  };

  return (
    <header className={`${styles.navbarWrapper} fg-dark-scope`}>
      <nav className={styles.navbar}>
        <div className={styles.logo}>
          <div className={styles.logoIconBox}>
            <Image
              src={logoMancuerna}
              alt="FrameGym Logo"
              width={38}
              height={38}
              className={styles.logoImage}
            />
          </div>
          <Link href="/dashboard">
            FRAME<span>GYM</span>
          </Link>
        </div>

        <div className={styles.navRight}>
          <ul className={styles.navLinks} ref={navLinksRef}>
            <li>
              <Link
                href="/dashboard"
                data-tour="nav-inicio"
                className={pathname === '/dashboard' ? styles.active : ''}
              >
                Inicio
              </Link>
            </li>
            <li>
              <Link
                href="/clases"
                data-tour="nav-clases"
                className={pathname.startsWith('/clases') ? styles.active : ''}
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                Clases
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
            <li>
              <Link
                href="/membresia"
                data-tour="nav-membresia"
                className={
                  pathname.startsWith('/membresia') ? styles.active : ''
                }
              >
                Membresía
              </Link>
            </li>
            <li>
              <Link
                href="/tienda"
                data-tour="nav-tienda"
                className={pathname.startsWith('/tienda') ? styles.active : ''}
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                Tienda
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
            <li>
              <Link
                href="/progreso"
                data-tour="nav-progreso"
                className={
                  pathname.startsWith('/progreso') ? styles.active : ''
                }
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                Progreso
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
            <li>
              <Link
                href="/rutinas"
                data-tour="nav-rutinas"
                className={pathname.startsWith('/rutinas') ? styles.active : ''}
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                Rutinas
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
            <li>
              <Link
                href="/comunidad"
                data-tour="nav-comunidad"
                className={
                  pathname.startsWith('/comunidad') ? styles.active : ''
                }
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                Comunidad
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
            <li>
              <Link
                href="/wikimuscle"
                data-tour="nav-wikimuscle"
                className={isWikiMuscleActive ? styles.active : ''}
                title={sectionsLocked ? 'Se activa al adquirir tu membresía' : undefined}
              >
                WikiMuscle
                {sectionsLocked && <NavLockBadge />}
              </Link>
            </li>
          </ul>

          <div className={styles.navDivider} />

          <div className={styles.rightIconsGroup} data-tour="nav-iconos">
            <ThemeToggle className={styles.themeToggle} />
            <div className={styles.userMenuContainer} ref={notifRef} data-tour="nav-notificaciones">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!isNotifOpen);
                  setMenuOpen(false);
                }}
                className={`${styles.userMenuButton} ${styles.bellButton} ${
                  isNotifOpen ? styles.userMenuButtonActive : ''
                } ${unreadCount > 0 ? styles.bellHasUnread : ''}`}
                aria-label={
                  unreadCount > 0
                    ? `Notificaciones (${unreadCount} sin leer)`
                    : 'Notificaciones'
                }
              >
                <span className={styles.bellGlyph}>
                  <Bell size={19} strokeWidth={2.3} />
                </span>
                {unreadCount > 0 && (
                  <>
                    <span className={styles.bellPulseRing} aria-hidden />
                    <span className={styles.notifCounterBadge}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  </>
                )}
              </button>

              <div
                className={`${styles.notifDropdown} ${
                  isNotifOpen ? styles.active : ''
                }`}
              >
                <div className={styles.notifTopHeader}>
                  <span>NOTIFICACIONES</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      className={styles.notifMarkAllBtn}
                    >
                      <Check size={13} /> Marcar leídas
                    </button>
                  )}
                </div>

                <div className={styles.notifScrollBody}>
                  {notifications.length > 0 ? (
                    <>
                      {groupedNotifications.today.length > 0 && (
                        <div className={styles.notifGroupBlock}>
                          <div className={styles.notifSectionTitle}>Hoy</div>
                          {groupedNotifications.today.map(
                            renderNotificationRow,
                          )}
                        </div>
                      )}

                      {groupedNotifications.thisMonth.length > 0 && (
                        <div className={styles.notifGroupBlock}>
                          <div className={styles.notifSectionTitle}>
                            Este mes
                          </div>
                          {groupedNotifications.thisMonth.map(
                            renderNotificationRow,
                          )}
                        </div>
                      )}

                      {groupedNotifications.earlier.length > 0 && (
                        <div className={styles.notifGroupBlock}>
                          <div className={styles.notifSectionTitle}>
                            Anteriores
                          </div>
                          {groupedNotifications.earlier.map(
                            renderNotificationRow,
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className={styles.notifEmptyState}>
                      <Bell size={22} color="var(--fg-text-dim)" />
                      <span>No tienes notificaciones pendientes.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.userMenuContainer} ref={menuRef} data-tour="nav-perfil">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(!isMenuOpen);
                  setNotifOpen(false);
                }}
                className={`${styles.userMenuButton} ${styles.avatarButton} ${
                  isMenuOpen ? styles.userMenuButtonActive : ''
                }`}
                aria-label="Menú de usuario"
              >
                {myPhotoUrl && !avatarFailed ? (
                  <img
                    src={myPhotoUrl}
                    alt="Tu foto de perfil"
                    className={styles.avatarButtonImg}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : myInitials ? (
                  <span className={styles.avatarInitials}>{myInitials}</span>
                ) : (
                  <UserIcon />
                )}
              </button>

              <div
                className={`${styles.dropdownMenu} ${
                  isMenuOpen ? styles.active : ''
                }`}
              >
                <div className={styles.dropdownHeader}>
                  <span>ESPACIO ATLETA</span>
                </div>

                <Link
                  href="/mi-cuenta"
                  className={styles.dropdownItem}
                  onClick={() => setMenuOpen(false)}
                >
                  <AccountIcon /> Mi Cuenta
                </Link>
                <Link
                  href="/soporte"
                  className={styles.dropdownItem}
                  onClick={() => setMenuOpen(false)}
                >
                  <SupportIcon /> Soporte
                </Link>

                <div className={styles.dropdownDivider} />

                <button
                  type="button"
                  onClick={onLogout}
                  className={`${styles.dropdownItem} ${styles.logoutItem}`}
                >
                  <LogoutIcon /> Cerrar Sesión
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}