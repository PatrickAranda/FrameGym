import 'multer';
import { Inject, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { Firestore } from 'firebase-admin/firestore';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { randomUUID } from 'crypto';
import { cachedRead, TTL } from '../common/read-cache';

export interface WorkoutHistorySetDto {
  numeroSerie: number;
  tipo: string;
  kg: number;
  reps: number;
  isPr: boolean;
}

export interface WorkoutHistoryExerciseDto {
  exerciseId: string;
  nombre: string;
  grupoMuscular: string;
  equipamiento: string;
  descansoSegundos: number;
  mediaUrl: string;
  series: WorkoutHistorySetDto[];
}

export interface WorkoutHistoryRecordDto {
  id: string;
  userId: string;
  rutinaId: string;
  rutinaNombre: string;
  fecha: string;
  timestamp: number;
  duracionSegundos: number;
  volumenTotalKg: number;
  seriesTotales: number;
  ejercicios: WorkoutHistoryExerciseDto[];
}

@Injectable()
export class ProgressService {
  constructor(
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  private normalizeKey(str: string): string {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  private stripParentheses(str: string): string {
    return (str || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  }

  private resolveBestMediaFromMap(
    exId: string,
    exName: string,
    atlasMediaMap: Map<string, string>,
  ): string {
    const cleanId = (exId || '').trim();
    const cleanName = (exName || '').trim();
    const normId = this.normalizeKey(cleanId);
    const normName = this.normalizeKey(cleanName);
    const normBaseName = this.normalizeKey(this.stripParentheses(cleanName));

    // 1. Coincidencia directa por ID, clave normalizada o nombre sin paréntesis
    const direct =
      atlasMediaMap.get(cleanId) ||
      atlasMediaMap.get(normId) ||
      atlasMediaMap.get(normName) ||
      atlasMediaMap.get(normBaseName);

    if (direct) return direct;

    // 2. Coincidencia parcial (ej. nombres con variantes como "(agarre abierto)" o "con mancuernas o barra")
    for (const [key, url] of atlasMediaMap.entries()) {
      if (
        key.length > 5 &&
        (normName.includes(key) ||
          key.includes(normName) ||
          (normBaseName.length > 5 &&
            (normBaseName.includes(key) || key.includes(normBaseName))))
      ) {
        return url;
      }
    }

    // 3. Coincidencia por tokens principales del ejercicio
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
    ]);
    const targetTokens = normBaseName
      .split('_')
      .filter((t) => t.length > 2 && !stopWords.has(t));

    if (targetTokens.length > 0) {
      let bestUrl = '';
      let bestScore = 0;

      for (const [key, url] of atlasMediaMap.entries()) {
        const keyTokens = key
          .split('_')
          .filter((t) => t.length > 2 && !stopWords.has(t));
        if (keyTokens.length === 0) continue;

        const matches = targetTokens.filter((t) => keyTokens.includes(t)).length;
        const score = matches / Math.max(targetTokens.length, keyTokens.length);

        if (matches >= 2 && score > bestScore) {
          bestScore = score;
          bestUrl = url;
        }
      }

      if (bestScore >= 0.5 && bestUrl) {
        return bestUrl;
      }
    }

    return '';
  }

  private parseCustomDate(raw: any): Date {
    if (!raw) return new Date(0);
    if (raw instanceof Date) return raw;
    if (typeof raw?.toDate === 'function') return raw.toDate();
    if (raw?._seconds) return new Date(raw._seconds * 1000);
    if (typeof raw === 'string') {
      const clean = raw.trim();
      if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(clean)) {
        const [dd, mm, yy] = clean.split('/').map(Number);
        const fullYear = yy < 100 ? 2000 + yy : yy;
        return new Date(fullYear, mm - 1, dd);
      }
      const parsed = new Date(clean);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  }

  private formatToShortDateStr(date: Date): string {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
  }

  // Parsea los documentos extraídos de la colección `workoutHistory` y resuelve el GIF de cada ejercicio desde atlasmuscular
  private parseAndroidWorkoutHistory(
    rawList: any[],
    uid: string,
    atlasMediaMap: Map<string, string>,
  ): WorkoutHistoryRecordDto[] {
    if (!Array.isArray(rawList)) return [];

    return rawList
      .map((item: any) => {
        if (!item || typeof item !== 'object') return null;

        const rawExercises = Array.isArray(item.ejercicios)
          ? item.ejercicios
          : [];
        const ejercicios: WorkoutHistoryExerciseDto[] = rawExercises
          .map((ex: any) => {
            if (!ex || typeof ex !== 'object') return null;
            const rawSets = Array.isArray(ex.series) ? ex.series : [];
            const series: WorkoutHistorySetDto[] = rawSets.map(
              (s: any, idx: number) => ({
                numeroSerie: Number(s?.numeroSerie ?? idx + 1),
                tipo: String(s?.tipo || 'efectiva'),
                kg: Number(
                  typeof s?.kg === 'string'
                    ? s.kg.replace(',', '.')
                    : s?.kg ?? 0,
                ),
                reps: Number(s?.reps ?? 0),
                isPr: Boolean(s?.isPr),
              }),
            );

            const exId = String(ex.exerciseId || '').trim();
            const exName =
              String(ex.nombre || 'Ejercicio').trim() || 'Ejercicio';

            const directMedia = String(
              ex.mediaUrl || ex.gifUrl || ex.imagenUrl || ex.imageUrl || '',
            ).trim();

            const resolvedMedia =
              directMedia ||
              this.resolveBestMediaFromMap(exId, exName, atlasMediaMap);

            return {
              exerciseId: exId,
              nombre: exName,
              grupoMuscular:
                String(ex.grupoMuscular || 'general').trim() || 'general',
              equipamiento:
                String(ex.equipamiento || 'General').trim() || 'General',
              descansoSegundos: Number(ex.descansoSegundos ?? 60),
              mediaUrl: resolvedMedia,
              series,
            };
          })
          .filter(Boolean) as WorkoutHistoryExerciseDto[];

        const calculatedSets = ejercicios.reduce(
          (acc, ex) => acc + ex.series.length,
          0,
        );

        const calculatedVolume = ejercicios.reduce(
          (acc, ex) =>
            acc +
            ex.series.reduce(
              (sAcc, s) => sAcc + Number(s.kg || 0) * Number(s.reps || 0),
              0,
            ),
          0,
        );

        const rawVol = Number(
          typeof item.volumenTotalKg === 'string'
            ? item.volumenTotalKg.replace(',', '.')
            : item.volumenTotalKg ?? 0,
        );

        const parsedCreatedDate = item.createdAt
          ? this.parseCustomDate(item.createdAt)
          : null;

        const effectiveTimestamp = Number(
          item.timestamp ||
            (parsedCreatedDate && parsedCreatedDate.getTime() > 0
              ? parsedCreatedDate.getTime()
              : Date.now()),
        );

        const fallbackFecha =
          parsedCreatedDate && parsedCreatedDate.getTime() > 0
            ? parsedCreatedDate.toLocaleDateString('es-CL', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Sesión completada';

        return {
          id: String(item.id || randomUUID()),
          userId: String(item.userId || uid),
          rutinaId: String(item.rutinaId || ''),
          rutinaNombre:
            String(item.rutinaNombre || 'Entrenamiento').trim() ||
            'Entrenamiento',
          fecha: String(item.fecha || fallbackFecha),
          timestamp: effectiveTimestamp,
          duracionSegundos: Number(item.duracionSegundos || 0),
          volumenTotalKg: Number(
            (rawVol > 0 ? rawVol : calculatedVolume).toFixed(1),
          ),
          seriesTotales: Number(item.seriesTotales || calculatedSets),
          ejercicios,
        };
      })
      .filter(Boolean)
      .sort(
        (a: any, b: any) => Number(b.timestamp) - Number(a.timestamp),
      ) as WorkoutHistoryRecordDto[];
  }

  async getUserProgress(uid: string) {
    const [userDoc, atlasSnap, ejerciciosSnap, workoutHistorySnap] =
      await Promise.all([
        this.firestore.collection('users').doc(uid).get(),
        // Catálogos de ejercicios: cacheados (antes ~500 lecturas por llamada).
        cachedRead('col:atlasmuscular', TTL.catalog, () =>
          this.firestore.collection('atlasmuscular').get(),
        ).catch(() => null),
        cachedRead('col:ejercicios', TTL.catalog, () =>
          this.firestore.collection('ejercicios').get(),
        ).catch(() => null),
        this.firestore
          .collection('workoutHistory')
          .where('userId', '==', uid)
          .get()
          .catch(() => null),
      ]);

    if (!userDoc.exists) {
      throw new HttpException('Usuario no encontrado', HttpStatus.NOT_FOUND);
    }

    // Construir diccionario completo de GIFs / imágenes desde `atlasmuscular` (y `ejercicios` por respaldo)
    const atlasMediaMap = new Map<string, string>();
    const indexExerciseDoc = (
      docSnap: FirebaseFirestore.QueryDocumentSnapshot,
    ) => {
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

      if (!media) return;

      atlasMediaMap.set(docSnap.id, media);
      atlasMediaMap.set(this.normalizeKey(docSnap.id), media);

      const candidateNames = [d.nombre, d.name, d.titulo, d.title].filter(
        Boolean,
      );
      for (const rawName of candidateNames) {
        const nameStr = String(rawName).trim();
        atlasMediaMap.set(this.normalizeKey(nameStr), media);
        atlasMediaMap.set(
          this.normalizeKey(this.stripParentheses(nameStr)),
          media,
        );
      }
    };

    if (atlasSnap && !atlasSnap.empty) {
      atlasSnap.docs.forEach(indexExerciseDoc);
    }
    if (ejerciciosSnap && !ejerciciosSnap.empty) {
      ejerciciosSnap.docs.forEach(indexExerciseDoc);
    }

    const data = userDoc.data() || {};
    const personalizacion = data['personalizacion'] || {};
    const medidas = personalizacion['medidas'] || data['medidas'] || {};

    const nombre = data['nombre'] || 'Usuario';
    const apellido = data['apellido'] || '';
    const username =
      data['username'] ||
      personalizacion['username'] ||
      nombre.toLowerCase().replace(/\s+/g, '_');
    const biografia =
      data['biografia'] ||
      personalizacion['biografia'] ||
      'Mi espacio de seguimiento personal';
    const photoUrl = data['photoUrl'] || data['profile']?.['photoUrl'] || null;

    const estatura = Number(medidas['estatura'] || data['estatura'] || 0);
    const pesoInicial = Number(medidas['peso'] || data['peso'] || 0);

    const objetivo =
      personalizacion['objetivo'] ||
      medidas['objetivo'] ||
      data['objetivo'] ||
      'Transformación física';

    let sucursalInfo: { nombre: string; direccion: string } | null = null;
    const rawSucursalId =
      personalizacion['sucursal'] || medidas['sucursal'] || data['sucursalId'];
    if (rawSucursalId) {
      const sDoc = await this.firestore
        .collection('sucursales')
        .doc(String(rawSucursalId).trim())
        .get();
      if (sDoc.exists) {
        const sData = sDoc.data() || {};
        sucursalInfo = {
          nombre: sData['Nombre'] || sData['nombre'] || 'FrameGym',
          direccion: sData['Dirección'] || sData['Direccion'] || '',
        };
      }
    }

    let miembroDesde = '2026';
    const rawDate =
      data['fechaRegistro'] || data['FechaRegistro'] || data['createdAt'];
    if (rawDate) {
      const d = this.parseCustomDate(rawDate);
      if (d.getTime() > 0) {
        miembroDesde = d.toLocaleDateString('es-ES', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
      }
    }

    // Extraer entrenamientos directamente desde la colección raíz `workoutHistory`
    const workoutHistoryRawDocs =
      workoutHistorySnap && !workoutHistorySnap.empty
        ? workoutHistorySnap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          }))
        : Array.isArray(data['workoutHistory'])
        ? data['workoutHistory']
        : [];

    const workoutHistory = this.parseAndroidWorkoutHistory(
      workoutHistoryRawDocs,
      uid,
      atlasMediaMap,
    );
    const exerciseStats = data['exerciseStats'] || {};

    const [rootProgressSnap, subProgressSnap] = await Promise.all([
      this.firestore
        .collection('progress')
        .where('userId', '==', uid)
        .get()
        .catch(() => null),
      this.firestore
        .collection('users')
        .doc(uid)
        .collection('progress')
        .get()
        .catch(() => null),
    ]);

    const recordsMap = new Map<string, any>();

    if (rootProgressSnap && !rootProgressSnap.empty) {
      rootProgressSnap.docs.forEach((doc) => {
        const d = doc.data();
        if (d.pesoEstimadoKg !== undefined || d.masaMagraKg !== undefined) {
          const parsedDate = this.parseCustomDate(d.createdAt || d.fecha);
          recordsMap.set(doc.id, {
            id: doc.id,
            fecha: d.fecha || this.formatToShortDateStr(parsedDate),
            timestamp: parsedDate.getTime(),
            pesoEstimadoKg: Number(d.pesoEstimadoKg || 0),
            masaMagraKg: Number(d.masaMagraKg || 0),
            masaGrasaKg: Number(d.masaGrasaKg || 0),
            otrosKg: Number(d.otrosKg ?? 2.1),
            porcentajeMasaGrasa: Number(d.porcentajeMasaGrasa || 0),
            userId: uid,
          });
        }
      });
    }

    if (subProgressSnap && !subProgressSnap.empty) {
      subProgressSnap.docs.forEach((doc) => {
        const d = doc.data();
        if (d.pesoEstimadoKg !== undefined || d.masaMagraKg !== undefined) {
          const parsedDate = this.parseCustomDate(d.createdAt || d.fecha);
          if (!recordsMap.has(doc.id)) {
            recordsMap.set(doc.id, {
              id: doc.id,
              fecha: d.fecha || this.formatToShortDateStr(parsedDate),
              timestamp: parsedDate.getTime(),
              pesoEstimadoKg: Number(d.pesoEstimadoKg || 0),
              masaMagraKg: Number(d.masaMagraKg || 0),
              masaGrasaKg: Number(d.masaGrasaKg || 0),
              otrosKg: Number(d.otrosKg ?? 2.1),
              porcentajeMasaGrasa: Number(d.porcentajeMasaGrasa || 0),
              userId: uid,
            });
          }
        }
      });
    }

    const records = Array.from(recordsMap.values()).sort(
      (a, b) => b.timestamp - a.timestamp,
    );

    const [rootGallerySnap, userGallerySnap] = await Promise.all([
      this.firestore
        .collection('gallery')
        .where('userId', '==', uid)
        .get()
        .catch(() => null),
      this.firestore
        .collection('users')
        .doc(uid)
        .collection('gallery')
        .get()
        .catch(() => null),
    ]);

    const galleryMap = new Map<string, any>();

    const addPhotoToMap = (docId: string, d: any) => {
      if (!d?.url) return;
      const dateObj = this.parseCustomDate(d.date || d.createdAt || d.fecha);
      galleryMap.set(docId, {
        id: docId,
        url: d.url,
        publicId: d.publicId || '',
        angle: d.angle || 'frente',
        label: d.label || 'Sesión de entrenamiento',
        fecha: d.fecha || this.formatToShortDateStr(dateObj),
        date: dateObj.toISOString(),
        timestamp: dateObj.getTime(),
      });
    };

    if (rootGallerySnap) {
      rootGallerySnap.docs.forEach((doc) => addPhotoToMap(doc.id, doc.data()));
    }
    if (userGallerySnap) {
      userGallerySnap.docs.forEach((doc) => addPhotoToMap(doc.id, doc.data()));
    }
    if (subProgressSnap) {
      subProgressSnap.docs.forEach((doc) => {
        const d = doc.data();
        if (d?.url && !galleryMap.has(doc.id)) {
          addPhotoToMap(doc.id, d);
        }
      });
    }

    const gallery = Array.from(galleryMap.values()).sort(
      (a, b) => b.timestamp - a.timestamp,
    );

    const latestRecord = records[0] || null;
    const oldestRecord = records[records.length - 1] || null;

    const currentPeso = latestRecord ? latestRecord.pesoEstimadoKg : pesoInicial;
    let currentPorcentajeGrasa = latestRecord
      ? latestRecord.porcentajeMasaGrasa
      : 0;
    let currentMasaGrasa = latestRecord ? latestRecord.masaGrasaKg : 0;
    let currentMasaMagra = latestRecord ? latestRecord.masaMagraKg : 0;
    const currentOtrosKg = latestRecord ? latestRecord.otrosKg : 2.1;

    if (!latestRecord && currentPeso > 0 && estatura > 0) {
      const h = estatura / 100;
      const imc = currentPeso / (h * h);
      currentPorcentajeGrasa = Number(
        Math.max(8, Math.min(45, 1.2 * imc + 0.23 * 25 - 16.2)).toFixed(1),
      );
      currentMasaGrasa = Number(
        ((currentPeso * currentPorcentajeGrasa) / 100).toFixed(2),
      );
      currentMasaMagra = Number(
        Math.max(0, currentPeso - currentMasaGrasa - currentOtrosKg).toFixed(2),
      );
    }

    const deltaPeso =
      latestRecord && oldestRecord
        ? Number(
            (
              latestRecord.pesoEstimadoKg - oldestRecord.pesoEstimadoKg
            ).toFixed(1),
          )
        : 0;
    const deltaMasaMagra =
      latestRecord && oldestRecord
        ? Number(
            (latestRecord.masaMagraKg - oldestRecord.masaMagraKg).toFixed(1),
          )
        : 0;
    const deltaMasaGrasa =
      latestRecord && oldestRecord
        ? Number(
            (latestRecord.masaGrasaKg - oldestRecord.masaGrasaKg).toFixed(1),
          )
        : 0;
    const deltaPorcentajeGrasa =
      latestRecord && oldestRecord
        ? Number(
            (
              latestRecord.porcentajeMasaGrasa -
              oldestRecord.porcentajeMasaGrasa
            ).toFixed(1),
          )
        : 0;

    return {
      profile: {
        uid,
        nombre,
        apellido,
        nombreCompleto: `${nombre} ${apellido}`.trim(),
        username,
        biografia,
        photoUrl,
        miembroDesde,
        estatura,
        objetivo,
        sucursal: sucursalInfo,
      },
      kpis: {
        pesoEstimadoKg: currentPeso,
        masaMagraKg: currentMasaMagra,
        masaGrasaKg: currentMasaGrasa,
        porcentajeMasaGrasa: currentPorcentajeGrasa,
        otrosKg: currentOtrosKg,
        deltas: {
          peso: deltaPeso,
          masaMagra: deltaMasaMagra,
          masaGrasa: deltaMasaGrasa,
          porcentajeGrasa: deltaPorcentajeGrasa,
        },
      },
      records,
      gallery,
      workoutHistory,
      exerciseStats,
    };
  }

  async updateUserProfile(uid: string, body: any) {
    const userRef = this.firestore.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new HttpException('Usuario no encontrado', HttpStatus.NOT_FOUND);
    }

    const currentData = snap.data() || {};
    const currentPers = currentData['personalizacion'] || {};
    const currentMedidas = currentPers['medidas'] || {};

    const updatedMedidas = {
      ...currentMedidas,
      ...(body.estatura !== undefined
        ? { estatura: Number(body.estatura) }
        : {}),
      ...(body.peso !== undefined ? { peso: Number(body.peso) } : {}),
    };

    const updatedPers = {
      ...currentPers,
      ...(body.objetivo !== undefined ? { objetivo: body.objetivo } : {}),
      ...(body.biografia !== undefined ? { biografia: body.biografia } : {}),
      ...(body.username !== undefined ? { username: body.username } : {}),
      medidas: updatedMedidas,
    };

    const updatePayload: any = {
      personalizacion: updatedPers,
    };

    if (body.nombre !== undefined) updatePayload.nombre = body.nombre.trim();
    if (body.apellido !== undefined)
      updatePayload.apellido = body.apellido.trim();
    if (body.username !== undefined) {
      updatePayload.username = body.username.trim().replace(/^@/, '');
    }
    if (body.biografia !== undefined)
      updatePayload.biografia = body.biografia.trim();
    if (body.objetivo !== undefined)
      updatePayload.objetivo = body.objetivo.trim();

    await userRef.update(updatePayload);
    return { success: true, message: 'Perfil actualizado correctamente' };
  }

  async uploadProfilePhoto(uid: string, file: Express.Multer.File) {
    const result = await this.cloudinaryService.uploadFile(file);
    await this.firestore.collection('users').doc(uid).update({
      photoUrl: result.secure_url,
    });
    return { url: result.secure_url };
  }

  async addProgressRecord(uid: string, body: any) {
    const pesoEstimadoKg = Number(body.pesoEstimadoKg || 0);
    if (pesoEstimadoKg <= 0) {
      throw new HttpException(
        'El peso estimado debe ser mayor a 0',
        HttpStatus.BAD_REQUEST,
      );
    }

    const porcentajeMasaGrasa = Number(body.porcentajeMasaGrasa || 0);
    const otrosKg =
      body.otrosKg !== undefined && body.otrosKg !== ''
        ? Number(body.otrosKg)
        : 2.1;

    const masaGrasaKg =
      body.masaGrasaKg !== undefined && body.masaGrasaKg !== ''
        ? Number(Number(body.masaGrasaKg).toFixed(3))
        : Number(((pesoEstimadoKg * porcentajeMasaGrasa) / 100).toFixed(3));

    const masaMagraKg =
      body.masaMagraKg !== undefined && body.masaMagraKg !== ''
        ? Number(Number(body.masaMagraKg).toFixed(1))
        : Number(
            Math.max(0, pesoEstimadoKg - masaGrasaKg - otrosKg).toFixed(1),
          );

    const now = body.fecha ? this.parseCustomDate(body.fecha) : new Date();
    const fechaStr =
      typeof body.fecha === 'string' && /^\d{2}\/\d{2}\/\d{2}$/.test(body.fecha)
        ? body.fecha
        : this.formatToShortDateStr(now);

    const recordId = randomUUID();
    const recordDoc = {
      id: recordId,
      fecha: fechaStr,
      masaGrasaKg,
      masaMagraKg,
      otrosKg,
      pesoEstimadoKg,
      porcentajeMasaGrasa,
      userId: uid,
      createdAt: now,
    };

    await this.firestore.collection('progress').doc(recordId).set(recordDoc);

    const userRef = this.firestore.collection('users').doc(uid);
    const uSnap = await userRef.get();
    if (uSnap.exists) {
      const uData = uSnap.data() || {};
      const pers = uData['personalizacion'] || {};
      const med = pers['medidas'] || {};
      await userRef.update({
        personalizacion: {
          ...pers,
          medidas: {
            ...med,
            peso: pesoEstimadoKg,
          },
        },
      });
    }

    return recordDoc;
  }

  async deleteProgressRecord(uid: string, recordId: string) {
    const docRef = this.firestore.collection('progress').doc(recordId);
    const snap = await docRef.get();
    if (snap.exists && snap.data()?.userId === uid) {
      await docRef.delete();
      return { success: true };
    }

    const subRef = this.firestore
      .collection('users')
      .doc(uid)
      .collection('progress')
      .doc(recordId);
    const subSnap = await subRef.get();
    if (subSnap.exists) {
      await subRef.delete();
      return { success: true };
    }

    throw new HttpException('Registro no encontrado', HttpStatus.NOT_FOUND);
  }

  async uploadGalleryPhoto(
    uid: string,
    file: Express.Multer.File,
    body?: { angle?: string; fecha?: string; label?: string },
  ) {
    const result = await this.cloudinaryService.uploadFile(file);
    const photoId = randomUUID();
    const now = body?.fecha ? this.parseCustomDate(body.fecha) : new Date();
    const fechaStr = this.formatToShortDateStr(now);

    const newGalleryDoc = {
      id: photoId,
      userId: uid,
      url: result.secure_url,
      publicId: result.public_id,
      angle: body?.angle || 'frente',
      label: body?.label || 'Sesión de entreno',
      fecha: fechaStr,
      date: now,
    };

    await this.firestore.collection('gallery').doc(photoId).set(newGalleryDoc);
    return newGalleryDoc;
  }

  async deleteGalleryPhoto(uid: string, photoId: string) {
    let photoData: any = null;

    const rootGalleryRef = this.firestore.collection('gallery').doc(photoId);
    const rootSnap = await rootGalleryRef.get();

    if (rootSnap.exists && rootSnap.data()?.userId === uid) {
      photoData = rootSnap.data();
      await rootGalleryRef.delete();
    } else {
      const legacyRef = this.firestore
        .collection('users')
        .doc(uid)
        .collection('progress')
        .doc(photoId);
      const legacySnap = await legacyRef.get();
      if (legacySnap.exists) {
        photoData = legacySnap.data();
        await legacyRef.delete();
      }
    }

    if (!photoData) {
      throw new HttpException('Fotografía no encontrada', HttpStatus.NOT_FOUND);
    }

    return { success: true };
  }
}