import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { randomUUID } from 'crypto';

const PROFILES_COL = 'community_profiles';
const POSTS_COL = 'community_posts';
const FOLLOWS_COL = 'community_follows';
const NOTIFS_COL = 'community_notifications';
const COMMENTS_SUBCOL = 'comments';

@Injectable()
export class CommunityService {
  private db = admin.firestore();
  private auth = admin.auth();

  // -------------------------
  // Auth helper (igual que en RutinasAdminService)
  // -------------------------
  async verifyUserFromBearer(authorization?: string) {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }
    const idToken = authorization.split('Bearer ')[1];
    const decoded = await this.auth.verifyIdToken(idToken);
    return { uid: decoded.uid, decoded };
  }

  // -------------------------
  // Helpers de normalización y GIFs de AtlasMuscular
  // -------------------------
  private normalizeKey(str?: string) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  private stripParentheses(str?: string) {
    return String(str || '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .trim();
  }

  private sanitizeMediaUrl(rawUrl?: string) {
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

  private async buildAtlasMediaDictionary() {
    const dictionary: any = {};

    const [atlasSnap, ejSnap] = await Promise.all([
      this.db.collection('atlasmuscular').get().catch(() => null),
      this.db.collection('ejercicios').get().catch(() => null),
    ]);

    const registerDoc = (docSnap: any) => {
      const d = docSnap.data() as any;
      if (!d) return;
      const media = this.sanitizeMediaUrl(
        d.mediaUrl ||
          d.gifUrl ||
          d.gif ||
          d.imagenUrl ||
          d.imageUrl ||
          d.url ||
          '',
      );
      if (!media) return;

      dictionary[docSnap.id] = media;
      dictionary[this.normalizeKey(docSnap.id)] = media;

      const names = [d.nombre, d.name, d.titulo].filter(Boolean);
      for (const rawName of names) {
        const s = String(rawName).trim();
        dictionary[this.normalizeKey(s)] = media;
        dictionary[this.normalizeKey(this.stripParentheses(s))] = media;
      }
    };

    if (atlasSnap && !atlasSnap.empty) {
      atlasSnap.docs.forEach((doc) => registerDoc(doc));
    }
    if (ejSnap && !ejSnap.empty) {
      ejSnap.docs.forEach((doc) => registerDoc(doc));
    }

    return dictionary;
  }

  private resolveExerciseGif(exId: string, exName: string, dictionary: any) {
    const normId = this.normalizeKey(exId);
    const normName = this.normalizeKey(exName);
    const normBase = this.normalizeKey(this.stripParentheses(exName));

    const direct =
      dictionary[exId] ||
      dictionary[normId] ||
      dictionary[normName] ||
      dictionary[normBase];

    if (direct) return direct;

    for (const k of Object.keys(dictionary)) {
      if (
        k.length > 4 &&
        (normName.includes(k) ||
          k.includes(normName) ||
          (normBase.length > 4 &&
            (normBase.includes(k) || k.includes(normBase))))
      ) {
        return dictionary[k];
      }
    }

    return '';
  }

  // -------------------------
  // Sincronización de Perfil Público en `community_profiles`
  // -------------------------
  async syncPublicProfile(uid: string) {
    const [userSnap, workoutsSnap] = await Promise.all([
      this.db.collection('users').doc(uid).get(),
      this.db
        .collection('workoutHistory')
        .where('userId', '==', uid)
        .get()
        .catch(() => null),
    ]);

    if (!userSnap.exists) return null;

    const u = (userSnap.data() as any) || {};
    const pers = u.personalizacion || {};
    const medidas = pers.medidas || u.medidas || {};

    const nombre = String(u.nombre || 'Atleta').trim();
    const apellido = String(u.apellido || '').trim();
    const displayName = `${nombre} ${apellido}`.trim() || 'Atleta FrameGym';
    const rawUsername = String(
      u.username || pers.username || nombre.toLowerCase().replace(/\s+/g, '_'),
    )
      .trim()
      .replace(/^@/, '');
    const biografia = String(u.biografia || pers.biografia || '').trim();
    const photoUrl = String(u.photoUrl || u.profile?.photoUrl || '').trim();

    let sucursalNombre = '';
    const rawSucursalId = pers.sucursal || medidas.sucursal || u.sucursalId;
    if (rawSucursalId) {
      const sDoc = await this.db
        .collection('sucursales')
        .doc(String(rawSucursalId).trim())
        .get()
        .catch(() => null);
      if (sDoc && sDoc.exists) {
        const sData = (sDoc.data() as any) || {};
        sucursalNombre = sData.Nombre || sData.nombre || '';
      }
    }

    const legacyCount = Array.isArray(u.workoutHistory)
      ? u.workoutHistory.length
      : 0;
    const rootCount = workoutsSnap ? workoutsSnap.size : 0;
    const workoutsCount = Math.max(rootCount, legacyCount);

    const profileDoc = {
      uid,
      nombre,
      apellido,
      displayName,
      username: rawUsername,
      displayUsername: rawUsername ? `@${rawUsername}` : '',
      biografia,
      photoUrl,
      sucursalNombre,
      workoutsCount,
      updatedAtMs: Date.now(),
    };

    await this.db
      .collection(PROFILES_COL)
      .doc(uid)
      .set(profileDoc, { merge: true });

    return profileDoc;
  }

  // -------------------------
  // Vista general de Comunidad (Feed, Perfiles, Sugeridos y Mis Entrenos)
  // -------------------------
  /**
   * Directorio público de atletas para la comunidad y el Navbar.
   * Reemplaza la lectura de toda la colección `users` desde el navegador:
   * solo devuelve campos públicos (nunca correo, RUT, tarjeta, plan, etc.).
   */
  // Caché del directorio: todas las pestañas abiertas lo piden cada pocos
  // minutos y cada petición leía la colección `users` completa.
  private directoryCache: { at: number; data: any[] } | null = null;
  private directoryInFlight: Promise<any[]> | null = null;
  private static readonly DIRECTORY_TTL_MS = 5 * 60 * 1000;

  async getPublicDirectory() {
    const cached = this.directoryCache;
    if (cached && Date.now() - cached.at < CommunityService.DIRECTORY_TTL_MS) {
      return cached.data;
    }
    if (!this.directoryInFlight) {
      this.directoryInFlight = this.loadPublicDirectory()
        .then((data) => {
          this.directoryCache = { at: Date.now(), data };
          return data;
        })
        .finally(() => {
          this.directoryInFlight = null;
        });
    }
    return this.directoryInFlight;
  }

  private async loadPublicDirectory(): Promise<any[]> {
    const snap = await this.db
      .collection('users')
      .select(
        'nombre',
        'apellido',
        'username',
        'biografia',
        'photoUrl',
        'profile',
        'personalizacion',
        'role',
        'accountStatus',
        'workoutHistory',
      )
      .get();
    return snap.docs
      .map((d) => {
        const u: any = d.data() || {};
        const role = String(u.role || '').trim().toLowerCase();
        if (role === 'admin' || role === 'administrador' || u.accountStatus === 'deleted') {
          return null;
        }
        const pers = u.personalizacion || {};
        const nombre = String(u.nombre || '').trim();
        const apellido = String(u.apellido || '').trim();
        return {
          uid: d.id,
          nombre,
          apellido,
          displayName: `${nombre} ${apellido}`.trim() || 'Atleta FrameGym',
          username: String(u.username || pers.username || '')
            .trim()
            .replace(/^@/, ''),
          biografia: String(
            u.biografia || pers.biografia || u.profile?.biografia || '',
          ).trim(),
          photoUrl: String(u.photoUrl || u.profile?.photoUrl || '').trim(),
          workoutsCount: Array.isArray(u.workoutHistory)
            ? u.workoutHistory.length
            : 0,
        };
      })
      .filter(Boolean);
  }

  async getOverview(uid: string) {
    await this.syncPublicProfile(uid);

    const [
      profilesSnap,
      usersSnap,
      postsSnap,
      followsSnap,
      allWorkoutsSnap,
      atlasDict,
    ] = await Promise.all([
      this.db.collection(PROFILES_COL).limit(300).get().catch(() => null),
      this.db.collection('users').limit(200).get().catch(() => null),
      this.db.collection(POSTS_COL).limit(150).get().catch(() => null),
      this.db.collection(FOLLOWS_COL).limit(3000).get().catch(() => null),
      this.db.collection('workoutHistory').limit(250).get().catch(() => null),
      this.buildAtlasMediaDictionary(),
    ]);

    const follows = (followsSnap ? followsSnap.docs : [])
      .map((d) => {
        const data = (d.data() as any) || {};
        return {
          id: d.id,
          followerUid: String(data.followerUid || ''),
          followedUid: String(data.followedUid || ''),
          createdAtMs: Number(data.createdAtMs || 0),
        };
      })
      .filter((f) => f.followerUid && f.followedUid);

    const followingMap: any = {};
    follows.forEach((f) => {
      if (f.followerUid === uid) {
        followingMap[f.followedUid] = true;
      }
    });

    const workoutCountByUser: any = {};
    if (allWorkoutsSnap && !allWorkoutsSnap.empty) {
      allWorkoutsSnap.docs.forEach((wDoc) => {
        const wData = (wDoc.data() as any) || {};
        const wUid = String(wData.userId || '');
        if (wUid) {
          workoutCountByUser[wUid] = (workoutCountByUser[wUid] || 0) + 1;
        }
      });
    }

    const profilesById: any = {};

    if (usersSnap && !usersSnap.empty) {
      usersSnap.docs.forEach((uDoc) => {
        const u = (uDoc.data() as any) || {};
        if (u.role === 'admin') return;
        const pUid = uDoc.id;
        const pers = u.personalizacion || {};
        const nombre = String(u.nombre || 'Atleta').trim();
        const apellido = String(u.apellido || '').trim();
        const displayName = `${nombre} ${apellido}`.trim() || 'Atleta FrameGym';
        const cleanUser = String(
          u.username ||
            pers.username ||
            nombre.toLowerCase().replace(/\s+/g, '_'),
        )
          .trim()
          .replace(/^@/, '');

        profilesById[pUid] = {
          uid: pUid,
          nombre,
          apellido,
          displayName,
          username: cleanUser,
          displayUsername: cleanUser ? `@${cleanUser}` : '',
          biografia: String(u.biografia || pers.biografia || ''),
          photoUrl: String(u.photoUrl || u.profile?.photoUrl || ''),
          sucursalNombre: '',
          workoutsCount: Number(workoutCountByUser[pUid] || 0),
        };
      });
    }

    if (profilesSnap && !profilesSnap.empty) {
      profilesSnap.docs.forEach((doc) => {
        const d = (doc.data() as any) || {};
        const pUid = d.uid || doc.id;
        const prev = profilesById[pUid] || {};
        const nombre = String(d.nombre || prev.nombre || '').trim();
        const apellido = String(d.apellido || prev.apellido || '').trim();
        const displayName = String(
          d.displayName ||
            prev.displayName ||
            `${nombre} ${apellido}`.trim() ||
            'Atleta FrameGym',
        );
        const cleanUser = String(d.username || prev.username || '')
          .trim()
          .replace(/^@/, '');

        profilesById[pUid] = {
          uid: pUid,
          nombre,
          apellido,
          displayName,
          username: cleanUser,
          displayUsername: cleanUser ? `@${cleanUser}` : '',
          biografia: String(d.biografia || prev.biografia || ''),
          photoUrl: String(d.photoUrl || prev.photoUrl || ''),
          sucursalNombre: String(
            d.sucursalNombre || prev.sucursalNombre || '',
          ),
          workoutsCount: Math.max(
            Number(d.workoutsCount || 0),
            Number(workoutCountByUser[pUid] || 0),
          ),
        };
      });
    }

    const profiles = Object.values(profilesById).map((p: any) => ({
      ...p,
      followersCount: follows.filter((f) => f.followedUid === p.uid).length,
      followingCount: follows.filter((f) => f.followerUid === p.uid).length,
      isFollowing: Boolean(followingMap[p.uid]),
    }));

    const rawPostDocs = postsSnap ? postsSnap.docs : [];
    const posts = await Promise.all(
      rawPostDocs.map(async (doc) => {
        const d = (doc.data() as any) || {};
        const authorProf = profilesById[String(d.userId || '')] || {};
        const rawExercises = Array.isArray(d.ejercicios) ? d.ejercicios : [];

        const ejercicios = rawExercises.map((ex: any) => {
          const exId = String(ex?.exerciseId || '');
          const exName = String(ex?.nombre || 'Ejercicio');
          const mediaUrl =
            this.resolveExerciseGif(exId, exName, atlasDict) ||
            this.sanitizeMediaUrl(ex?.mediaUrl || ex?.gifUrl);
          const series = (Array.isArray(ex?.series) ? ex.series : []).map(
            (s: any, idx: number) => ({
              numeroSerie: Number(s?.numeroSerie ?? idx + 1),
              tipo: String(s?.tipo || 'efectiva'),
              kg: Number(s?.kg ?? 0),
              reps: Number(s?.reps ?? 0),
              isPr: Boolean(s?.isPr),
            }),
          );
          return {
            exerciseId: exId,
            nombre: exName,
            grupoMuscular: String(ex?.grupoMuscular || 'general'),
            equipamiento: String(ex?.equipamiento || 'General'),
            descansoSegundos: Number(ex?.descansoSegundos ?? 60),
            mediaUrl,
            series,
          };
        });

        const commentsSnap = await doc.ref
          .collection(COMMENTS_SUBCOL)
          .get()
          .catch(() => null);

        const comments = (commentsSnap ? commentsSnap.docs : [])
          .map((cDoc) => {
            const c = (cDoc.data() as any) || {};
            const cAuthor = profilesById[String(c.userId || '')] || {};
            const cUser = String(
              c.userUsername || cAuthor.username || '',
            ).replace(/^@/, '');
            return {
              id: cDoc.id,
              postId: doc.id,
              userId: String(c.userId || ''),
              userFullName: String(
                c.userFullName || cAuthor.displayName || 'Atleta FrameGym',
              ),
              userUsername: cUser,
              displayUsername: cUser ? `@${cUser}` : '',
              userPhotoUrl: String(c.userPhotoUrl || cAuthor.photoUrl || ''),
              text: String(c.text || ''),
              parentId: String(c.parentId || ''),
              replyToUsername: String(c.replyToUsername || ''),
              likesUserIds: Array.isArray(c.likesUserIds)
                ? c.likesUserIds.map(String)
                : [],
              createdAtMs: Number(c.createdAtMs || Date.now()),
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);

        const likesUserIds = Array.isArray(d.likesUserIds)
          ? d.likesUserIds.map(String)
          : [];

        const createdAtMs = Number(
          d.createdAtMs ||
            d.timestamp ||
            (typeof d.createdAt?.toMillis === 'function'
              ? d.createdAt.toMillis()
              : Date.now()),
        );

        const cleanUsername = String(
          d.userUsername || d.username || authorProf.username || '',
        ).replace(/^@/, '');

        return {
          id: doc.id,
          userId: String(d.userId || ''),
          userFullName: String(
            d.userFullName || authorProf.displayName || 'Atleta FrameGym',
          ),
          userUsername: cleanUsername,
          displayUsername: cleanUsername ? `@${cleanUsername}` : '',
          userPhotoUrl: String(d.userPhotoUrl || authorProf.photoUrl || ''),
          sucursalNombre: String(
            d.sucursalNombre || authorProf.sucursalNombre || '',
          ),
          title: String(d.title || d.rutinaNombre || 'Entrenamiento'),
          customPhotoUrl: String(d.customPhotoUrl || ''),
          duracionSegundos: Number(d.duracionSegundos || 0),
          volumenTotalKg: Number(d.volumenTotalKg || 0),
          seriesTotales: Number(
            d.seriesTotales ||
              ejercicios.reduce(
                (acc: number, e: any) => acc + e.series.length,
                0,
              ),
          ),
          ejercicios,
          likesUserIds,
          commentsCount: comments.length,
          comments,
          createdAtMs,
        };
      }),
    );

    posts.sort((a, b) => b.createdAtMs - a.createdAtMs);

    const myWorkouts = (allWorkoutsSnap ? allWorkoutsSnap.docs : [])
      .filter((doc) => String((doc.data() as any)?.userId || '') === uid)
      .map((doc) => {
        const d = (doc.data() as any) || {};
        const createdAtMs =
          typeof d.createdAt?.toMillis === 'function'
            ? d.createdAt.toMillis()
            : Number(d.timestamp || Date.now());
        const rawEx = Array.isArray(d.ejercicios) ? d.ejercicios : [];
        return {
          id: doc.id,
          rutinaNombre: String(d.rutinaNombre || 'Entrenamiento'),
          fecha: String(d.fecha || ''),
          timestamp: createdAtMs,
          duracionSegundos: Number(d.duracionSegundos || 0),
          volumenTotalKg: Number(d.volumenTotalKg || 0),
          seriesTotales: Number(
            d.seriesTotales ||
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

    return {
      myProfile: profiles.find((p: any) => p.uid === uid) || null,
      profiles,
      posts,
      follows,
      myWorkouts,
    };
  }

  // -------------------------
  // Seguir / Dejar de seguir atleta
  // -------------------------
  async toggleFollow(myUid: string, targetUid: string) {
    if (!targetUid || myUid === targetUid) {
      throw new BadRequestException('Operación inválida');
    }

    const docId = `${myUid}_${targetUid}`;
    const ref = this.db.collection(FOLLOWS_COL).doc(docId);
    const snap = await ref.get();

    if (snap.exists) {
      await ref.delete();
      return { following: false };
    }

    const existingQuery = await this.db
      .collection(FOLLOWS_COL)
      .where('followerUid', '==', myUid)
      .where('followedUid', '==', targetUid)
      .get();

    if (!existingQuery.empty) {
      const batch = this.db.batch();
      existingQuery.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      return { following: false };
    }

    const nowMs = Date.now();
    await ref.set({
      followerUid: myUid,
      followedUid: targetUid,
      createdAtMs: nowMs,
    });

    const myProf = await this.syncPublicProfile(myUid);
    await this.db.collection(NOTIFS_COL).add({
      type: 'follow',
      targetUid,
      actorUid: myUid,
      actorName: myProf?.username || myProf?.displayName || 'Atleta FrameGym',
      actorPhotoUrl: myProf?.photoUrl || '',
      postId: '',
      postTitle: '',
      commentText: '',
      createdAtMs: nowMs,
      read: false,
    });

    return { following: true };
  }

  // -------------------------
  // Publicar / Eliminar / Dar Like a Entrenamiento
  // -------------------------
  async shareWorkoutPost(uid: string, body: any) {
    const myProf = await this.syncPublicProfile(uid);
    const atlasDict = await this.buildAtlasMediaDictionary();

    const rawExercises = Array.isArray(body?.ejercicios) ? body.ejercicios : [];
    const ejercicios = rawExercises.map((ex: any) => {
      const exId = String(ex?.exerciseId || '');
      const exName = String(ex?.nombre || 'Ejercicio');
      const mediaUrl =
        this.resolveExerciseGif(exId, exName, atlasDict) ||
        this.sanitizeMediaUrl(ex?.mediaUrl);
      return {
        exerciseId: exId,
        nombre: exName,
        grupoMuscular: String(ex?.grupoMuscular || 'general'),
        equipamiento: String(ex?.equipamiento || 'General'),
        descansoSegundos: Number(ex?.descansoSegundos ?? 60),
        mediaUrl,
        series: Array.isArray(ex?.series) ? ex.series : [],
      };
    });

    const postId = randomUUID();
    const nowMs = Date.now();
    const postDoc = {
      id: postId,
      userId: uid,
      userFullName: myProf?.displayName || 'Atleta FrameGym',
      userUsername: myProf?.username || '',
      userPhotoUrl: myProf?.photoUrl || '',
      sucursalNombre: myProf?.sucursalNombre || '',
      title: String(
        body?.title || body?.rutinaNombre || 'Entrenamiento',
      ).trim(),
      customPhotoUrl: String(body?.customPhotoUrl || ''),
      duracionSegundos: Number(body?.duracionSegundos || 0),
      volumenTotalKg: Number(body?.volumenTotalKg || 0),
      seriesTotales: Number(
        body?.seriesTotales ||
          ejercicios.reduce((acc: number, e: any) => acc + e.series.length, 0),
      ),
      ejercicios,
      likesUserIds: [],
      commentsCount: 0,
      createdAtMs: nowMs,
    };

    await this.db.collection(POSTS_COL).doc(postId).set(postDoc);
    return postDoc;
  }

  async deletePost(uid: string, postId: string) {
    const ref = this.db.collection(POSTS_COL).doc(postId);
    const snap = await ref.get();
    if (!snap.exists) throw new NotFoundException('Publicación no encontrada');
    const data = (snap.data() as any) || {};
    if (data.userId !== uid) {
      throw new ForbiddenException('No tienes permiso para borrar este post');
    }
    await ref.delete();
    return { ok: true };
  }

  async togglePostLike(uid: string, postId: string) {
    const ref = this.db.collection(POSTS_COL).doc(postId);
    const snap = await ref.get();
    if (!snap.exists) throw new NotFoundException('Publicación no encontrada');

    const data = (snap.data() as any) || {};
    const currentLikes = Array.isArray(data.likesUserIds)
      ? data.likesUserIds.map(String)
      : [];
    const alreadyLiked = currentLikes.includes(uid);

    const updatedLikes = alreadyLiked
      ? currentLikes.filter((id: string) => id !== uid)
      : [...currentLikes, uid];

    await ref.update({ likesUserIds: updatedLikes });

    if (!alreadyLiked && data.userId && data.userId !== uid) {
      const myProf = await this.syncPublicProfile(uid);
      await this.db.collection(NOTIFS_COL).add({
        type: 'like',
        targetUid: String(data.userId),
        actorUid: uid,
        actorName: myProf?.username || myProf?.displayName || 'Atleta FrameGym',
        actorPhotoUrl: myProf?.photoUrl || '',
        postId,
        postTitle: String(data.title || 'Entrenamiento'),
        commentText: '',
        createdAtMs: Date.now(),
        read: false,
      });
    }

    return { liked: !alreadyLiked, likesUserIds: updatedLikes };
  }

  // -------------------------
  // Comentarios y Respuestas
  // -------------------------
  async getPostComments(postId: string) {
    const snap = await this.db
      .collection(POSTS_COL)
      .doc(postId)
      .collection(COMMENTS_SUBCOL)
      .get();

    const docs = snap.docs.map((doc) => {
      const d = (doc.data() as any) || {};
      const cleanUser = String(d.userUsername || '').replace(/^@/, '');
      return {
        id: doc.id,
        postId,
        userId: String(d.userId || ''),
        userFullName: String(d.userFullName || 'Atleta FrameGym'),
        userUsername: cleanUser,
        displayUsername: cleanUser ? `@${cleanUser}` : '',
        userPhotoUrl: String(d.userPhotoUrl || ''),
        text: String(d.text || ''),
        parentId: String(d.parentId || ''),
        replyToUsername: String(d.replyToUsername || ''),
        likesUserIds: Array.isArray(d.likesUserIds)
          ? d.likesUserIds.map(String)
          : [],
        createdAtMs: Number(d.createdAtMs || Date.now()),
      };
    });

    docs.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return docs;
  }

  async addComment(uid: string, postId: string, body: any) {
    const cleanText = String(body?.text || '').trim();
    if (!cleanText) {
      throw new BadRequestException('El comentario no puede estar vacío');
    }

    const postRef = this.db.collection(POSTS_COL).doc(postId);
    const postSnap = await postRef.get();
    if (!postSnap.exists) {
      throw new NotFoundException('Publicación no encontrada');
    }
    const postData = (postSnap.data() as any) || {};

    const myProf = await this.syncPublicProfile(uid);
    const commentId = randomUUID();
    const nowMs = Date.now();

    const commentDoc = {
      id: commentId,
      postId,
      userId: uid,
      userFullName: myProf?.displayName || 'Atleta FrameGym',
      userUsername: myProf?.username || '',
      userPhotoUrl: myProf?.photoUrl || '',
      text: cleanText.slice(0, 500),
      parentId: String(body?.parentId || ''),
      replyToUsername: String(body?.replyToUsername || ''),
      likesUserIds: [],
      createdAtMs: nowMs,
    };

    await postRef.collection(COMMENTS_SUBCOL).doc(commentId).set(commentDoc);

    const allCommentsSnap = await postRef.collection(COMMENTS_SUBCOL).get();
    await postRef.update({ commentsCount: allCommentsSnap.size });

    const targetOwnerUid = String(postData.userId || '');
    const replyTargetUid = String(body?.replyToUid || '');

    if (replyTargetUid && replyTargetUid !== uid) {
      await this.db.collection(NOTIFS_COL).add({
        type: 'reply',
        targetUid: replyTargetUid,
        actorUid: uid,
        actorName: myProf?.username || myProf?.displayName || 'Atleta FrameGym',
        actorPhotoUrl: myProf?.photoUrl || '',
        postId,
        postTitle: String(postData.title || 'Entrenamiento'),
        commentText: cleanText.slice(0, 120),
        createdAtMs: nowMs,
        read: false,
      });
    } else if (targetOwnerUid && targetOwnerUid !== uid) {
      await this.db.collection(NOTIFS_COL).add({
        type: 'comment',
        targetUid: targetOwnerUid,
        actorUid: uid,
        actorName: myProf?.username || myProf?.displayName || 'Atleta FrameGym',
        actorPhotoUrl: myProf?.photoUrl || '',
        postId,
        postTitle: String(postData.title || 'Entrenamiento'),
        commentText: cleanText.slice(0, 120),
        createdAtMs: nowMs,
        read: false,
      });
    }

    return commentDoc;
  }

  async toggleCommentLike(uid: string, postId: string, commentId: string) {
    const commentRef = this.db
      .collection(POSTS_COL)
      .doc(postId)
      .collection(COMMENTS_SUBCOL)
      .doc(commentId);

    const snap = await commentRef.get();
    if (!snap.exists) throw new NotFoundException('Comentario no encontrado');

    const data = (snap.data() as any) || {};
    const currentLikes = Array.isArray(data.likesUserIds)
      ? data.likesUserIds.map(String)
      : [];
    const liked = currentLikes.includes(uid);
    const updated = liked
      ? currentLikes.filter((id: string) => id !== uid)
      : [...currentLikes, uid];

    await commentRef.update({ likesUserIds: updated });
    return { liked: !liked, likesUserIds: updated };
  }

  async deleteComment(uid: string, postId: string, commentId: string) {
    const postRef = this.db.collection(POSTS_COL).doc(postId);
    const postSnap = await postRef.get();
    if (!postSnap.exists) {
      throw new NotFoundException('Publicación no encontrada');
    }

    const commentRef = postRef.collection(COMMENTS_SUBCOL).doc(commentId);
    const cSnap = await commentRef.get();
    if (!cSnap.exists) throw new NotFoundException('Comentario no encontrado');

    const cData = (cSnap.data() as any) || {};
    const postOwnerUid = (postSnap.data() as any)?.userId;
    if (cData.userId !== uid && postOwnerUid !== uid) {
      throw new ForbiddenException('No autorizado');
    }

    const repliesSnap = await postRef
      .collection(COMMENTS_SUBCOL)
      .where('parentId', '==', commentId)
      .get();

    const batch = this.db.batch();
    batch.delete(commentRef);
    repliesSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();

    const remainingSnap = await postRef.collection(COMMENTS_SUBCOL).get();
    await postRef.update({ commentsCount: remainingSnap.size });

    return { ok: true, commentsCount: remainingSnap.size };
  }

  // -------------------------
  // Notificaciones de Comunidad (Campana)
  // -------------------------
  async getNotifications(uid: string) {
    const [notifSnap, followsSnap] = await Promise.all([
      this.db
        .collection(NOTIFS_COL)
        .where('targetUid', '==', uid)
        .get()
        .catch(() => null),
      this.db
        .collection(FOLLOWS_COL)
        .where('followedUid', '==', uid)
        .get()
        .catch(() => null),
    ]);

    const items: any[] = [];
    const seenFollowActors: any = {};

    if (notifSnap && !notifSnap.empty) {
      notifSnap.docs.forEach((doc) => {
        const d = (doc.data() as any) || {};
        const actorUid = String(d.actorUid || '');
        if (!actorUid || actorUid === uid) return;
        if (d.type === 'follow') seenFollowActors[actorUid] = true;

        items.push({
          id: doc.id,
          key: `notif_${doc.id}`,
          type: String(d.type || 'like'),
          actorUid,
          actorName: String(d.actorName || 'Atleta FrameGym'),
          actorPhotoUrl: String(d.actorPhotoUrl || ''),
          postId: String(d.postId || ''),
          postTitle: String(d.postTitle || ''),
          commentText: String(d.commentText || ''),
          createdAtMs: Number(d.createdAtMs || 0),
          read: Boolean(d.read),
        });
      });
    }

    if (followsSnap && !followsSnap.empty) {
      followsSnap.docs.forEach((doc) => {
        const d = (doc.data() as any) || {};
        const followerUid = String(d.followerUid || '');
        if (!followerUid || followerUid === uid || seenFollowActors[followerUid]) {
          return;
        }
        items.push({
          id: doc.id,
          key: `follow_${followerUid}`,
          type: 'follow',
          actorUid: followerUid,
          actorName: 'Nuevo seguidor',
          actorPhotoUrl: '',
          postId: '',
          postTitle: '',
          commentText: '',
          createdAtMs: Number(d.createdAtMs || 0),
          read: Boolean(d.read),
        });
      });
    }

    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return items.slice(0, 50);
  }
}