import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import PDFDocument from 'pdfkit';
import { MailService } from '../mail/mail.service';
import { routinePdfEmail } from '../mail/mail-templates';
import { GoogleGenerativeAI } from '@google/generative-ai';

import {
  CreateRutinaDto,
  CreateRutinaRecomendadaDto,
  UpdateRutinaDto,
  UpdateRutinaRecomendadaDto,
  FrameBotRutinasDto,
} from './dto/rutinas-admin.dto';
import { cachedRead, TTL } from '../common/read-cache';

export interface MuscleGroupChip {
  key: string;
  label: string;
  count: number;
  queryText: string;
}

export interface SplitOptionChip {
  key: string;
  label: string;
  days: string;
  queryText: string;
}

const MUSCLE_DISPLAY_MAP: { [key: string]: string } = {
  pectoral: 'Pecho',
  pecho: 'Pecho',
  lats: 'Espalda (Dorsales)',
  espalda: 'Espalda',
  traps: 'Trapecios',
  lower_back: 'Espalda Baja',
  'lower-back': 'Espalda Baja',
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
};

const MUSCLE_ALIASES: { [alias: string]: string[] } = {
  pecho: ['pectoral', 'pecho', 'press banca', 'aperturas'],
  pectoral: ['pectoral', 'pecho'],
  espalda: ['lats', 'espalda', 'lower_back', 'lower-back', 'remo', 'jalon', 'dominadas'],
  dorsales: ['lats', 'espalda'],
  trapecio: ['traps', 'trapecio', 'encogimientos'],
  trapecios: ['traps', 'trapecio'],
  hombro: ['shoulders', 'delts', 'hombros', 'deltoides', 'elevaciones laterales', 'press militar'],
  hombros: ['shoulders', 'delts', 'hombros', 'deltoides'],
  biceps: ['biceps', 'curl'],
  triceps: ['triceps', 'extension', 'frances', 'fondos'],
  antebrazo: ['forearms-front', 'antebrazos'],
  antebrazos: ['forearms-front', 'antebrazos'],
  abdomen: ['abs', 'obliques', 'abdominales', 'plancha', 'crunch'],
  abdominales: ['abs', 'obliques', 'abdominales'],
  cuadriceps: ['quads', 'cuadriceps', 'sentadilla', 'prensa', 'extension de cuadriceps', 'zancadas'],
  pierna: ['quads', 'cuadriceps', 'hamstrings', 'glutes', 'calves', 'sentadilla', 'prensa'],
  piernas: ['quads', 'cuadriceps', 'hamstrings', 'glutes', 'calves'],
  isquiotibiales: ['hamstrings', 'isquiotibiales', 'femoral', 'peso muerto rumano', 'curl femoral'],
  isquios: ['hamstrings', 'isquiotibiales', 'femoral'],
  femorales: ['hamstrings', 'isquiotibiales', 'femoral'],
  gluteo: ['glutes', 'gluteos', 'hip thrust', 'patada'],
  gluteos: ['glutes', 'gluteos', 'hip thrust'],
  gemelos: ['calves', 'gemelos', 'pantorrilla'],
  pantorrillas: ['calves', 'gemelos'],
  aductores: ['adductors', 'aductores'],
};

const SPLIT_OPTIONS_CATALOG: SplitOptionChip[] = [
  {
    key: 'full_body',
    label: 'Full Body (3 Días)',
    days: '3 días/sem',
    queryText: 'Explícame en detalle el split Full Body de 3 días',
  },
  {
    key: 'upper_lower',
    label: 'Upper / Lower (4 Días)',
    days: '4 días/sem',
    queryText: 'Explícame en detalle el split Upper Lower Torso Pierna de 4 días',
  },
  {
    key: 'ppl',
    label: 'PPL: Push / Pull / Legs',
    days: '3 o 6 días/sem',
    queryText: 'Explícame en detalle el split PPL Push Pull Legs',
  },
  {
    key: 'arnold',
    label: 'Arnold Split Clásico',
    days: '6 días/sem',
    queryText: 'Explícame en detalle el Arnold Split clásico de 6 días',
  },
  {
    key: 'ul_ppl',
    label: 'Híbrido: Upper/Lower x PPL',
    days: '5 días/sem',
    queryText: 'Explícame en detalle el split híbrido Upper Lower x PPL de 5 días',
  },
  {
    key: 'ul_arnold',
    label: 'Híbrido: Upper/Lower x Arnold',
    days: '5 días/sem',
    queryText: 'Explícame en detalle el split híbrido Upper Lower x Arnold de 5 días',
  },
  {
    key: 'ppl_arnold',
    label: 'Híbrido: PPL x Arnold',
    days: '6 días/sem',
    queryText: 'Explícame en detalle el split híbrido PPL x Arnold de 6 días',
  },
];

@Injectable()
export class RutinasAdminService {
  private db = admin.firestore();
  private auth = admin.auth();
  constructor(private readonly mail: MailService) {}

  // -------------------------
  // Auth helpers
  // -------------------------
  async verifyUserFromBearer(authorization?: string) {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }
    const idToken = authorization.split('Bearer ')[1];
    const decoded = await this.auth.verifyIdToken(idToken);
    return { uid: decoded.uid, decoded };
  }

  async assertAdminRole(uid: string) {
    const userSnap = await this.db.collection('users').doc(uid).get();
    if (!userSnap.exists) throw new ForbiddenException('User profile not found');

    const data = userSnap.data() as any;
    if (data?.role !== 'admin') throw new ForbiddenException('Admin role required');
    return true;
  }

  // -------------------------
  // AtlasMuscular (prefijo)
  // -------------------------
  private async prefixByNombre(term: string, limit: number) {
    const snap = await this.db
      .collection('atlasmuscular')
      .orderBy('nombre')
      .startAt(term)
      .endAt(term + '\uf8ff')
      .limit(limit)
      .get();

    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  async searchAtlasMuscular(search?: string, limit = 20) {
    const raw = (search ?? '').trim();
    if (!raw) {
      const snap = await cachedRead(`atlas:first:${limit}`, TTL.catalog, () =>
        this.db.collection('atlasmuscular').orderBy('nombre').limit(limit).get(),
      );
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }

    let results = await this.prefixByNombre(raw, limit);
    if (results.length > 0) return results;

    const capitalized = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (capitalized !== raw) {
      results = await this.prefixByNombre(capitalized, limit);
      if (results.length > 0) return results;
    }

    const upper = raw.toUpperCase();
    if (upper !== raw && upper !== capitalized) {
      results = await this.prefixByNombre(upper, limit);
      if (results.length > 0) return results;
    }

    return [];
  }

  async getAtlasMuscularById(id: string) {
    const snap = await this.db.collection('atlasmuscular').doc(id).get();
    if (!snap.exists) throw new NotFoundException('Ejercicio no encontrado');
    return { id: snap.id, ...snap.data() };
  }

  // -------------------------
  // Usuario: rutinas
  // -------------------------
  async listMyRutinas(ownerUid: string) {
    const snap = await this.db
      .collection('rutinas')
      .where('ownerUid', '==', ownerUid)
      .get();

    const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];

    docs.sort((a, b) => {
      const aMs = a?.createdAt?.toMillis?.() ?? 0;
      const bMs = b?.createdAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });

    return docs;
  }

  async createRutina(ownerUid: string, dto: CreateRutinaDto) {
    if (!dto?.nombre?.trim()) throw new BadRequestException('Nombre requerido');
    if (!Array.isArray(dto.items)) throw new BadRequestException('Items inválidos');

    const countSnap = await this.db
      .collection('rutinas')
      .where('ownerUid', '==', ownerUid)
      .get();

    if (countSnap.size >= 5) {
      throw new BadRequestException('Máximo 5 rutinas por usuario');
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    const ref = await this.db.collection('rutinas').add({
      ownerUid,
      nombre: dto.nombre.trim(),
      items: dto.items,
      createdAt: now,
      updatedAt: now,
    });

    const created = await ref.get();
    return { id: created.id, ...created.data() };
  }

  async updateRutina(ownerUid: string, rutinaId: string, dto: UpdateRutinaDto) {
    const ref = this.db.collection('rutinas').doc(rutinaId);
    const snap = await ref.get();

    if (!snap.exists) throw new NotFoundException('Rutina no encontrada');

    const data = snap.data() as any;
    if (data?.ownerUid !== ownerUid) throw new ForbiddenException('No es tu rutina');

    if (!dto?.nombre?.trim()) throw new BadRequestException('Nombre requerido');
    if (!Array.isArray(dto.items)) throw new BadRequestException('Items inválidos');

    await ref.update({
      nombre: dto.nombre.trim(),
      items: dto.items,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const updated = await ref.get();
    return { id: updated.id, ...updated.data() };
  }

  async deleteRutina(ownerUid: string, rutinaId: string) {
    const ref = this.db.collection('rutinas').doc(rutinaId);
    const snap = await ref.get();

    if (!snap.exists) throw new NotFoundException('Rutina no encontrada');

    const data = snap.data() as any;
    if (data?.ownerUid !== ownerUid) throw new ForbiddenException('No es tu rutina');

    await ref.delete();
    return { ok: true };
  }

  // -------------------------
  // Admin: rutinas_recomendadas
  // -------------------------
  async listRecomendadas() {
    const snap = await this.db
      .collection('rutinas_recomendadas')
      .orderBy('createdAt', 'desc')
      .get();

    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  async createRecomendada(adminUid: string, dto: CreateRutinaRecomendadaDto) {
    if (!dto?.nombre?.trim()) throw new BadRequestException('Nombre requerido');
    if (!dto?.descripcion?.trim()) throw new BadRequestException('Descripción requerida');
    if (!Array.isArray(dto.items)) throw new BadRequestException('Items inválidos');

    const now = admin.firestore.FieldValue.serverTimestamp();
    const ref = await this.db.collection('rutinas_recomendadas').add({
      nombre: dto.nombre.trim(),
      descripcion: dto.descripcion.trim(),
      items: dto.items,
      createdAt: now,
      updatedAt: now,
      createdBy: adminUid,
    });

    const created = await ref.get();
    return { id: created.id, ...created.data() };
  }

  async updateRecomendada(
    adminUid: string,
    recomendadaId: string,
    dto: UpdateRutinaRecomendadaDto,
  ) {
    const ref = this.db.collection('rutinas_recomendadas').doc(recomendadaId);
    const snap = await ref.get();

    if (!snap.exists) throw new NotFoundException('Rutina recomendada no encontrada');

    if (!dto?.nombre?.trim()) throw new BadRequestException('Nombre requerido');
    if (!dto?.descripcion?.trim()) throw new BadRequestException('Descripción requerida');
    if (!Array.isArray(dto.items)) throw new BadRequestException('Items inválidos');

    await ref.update({
      nombre: dto.nombre.trim(),
      descripcion: dto.descripcion.trim(),
      items: dto.items,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedBy: adminUid,
    });

    const updated = await ref.get();
    return { id: updated.id, ...updated.data() };
  }

  async deleteRecomendada(recomendadaId: string) {
    const ref = this.db.collection('rutinas_recomendadas').doc(recomendadaId);
    const snap = await ref.get();

    if (!snap.exists) throw new NotFoundException('Rutina recomendada no encontrada');

    await ref.delete();
    return { ok: true };
  }

  // =========================================================================
  // 📄 GENERADOR DE PDF DE RUTINA
  // =========================================================================
  private async generateRoutinePDF(data: {
    nombre: string;
    descripcion?: string;
    athleteName: string;
    customerEmail: string;
    originLabel: string;
    items: any[];
  }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const buffers: Buffer[] = [];

      try {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 40,
          bufferPages: true,
        });

        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err) => reject(err));

        doc.rect(0, 0, doc.page.width, 95).fill('#10163A');
        doc.rect(0, 95, doc.page.width, 5).fill('#FFC82C');

        doc
          .fontSize(24)
          .font('Helvetica-Bold')
          .fillColor('#FFC82C')
          .text('FRAMEGYM', 40, 25);

        doc
          .fontSize(10)
          .font('Helvetica')
          .fillColor('#FFFFFF')
          .text('Centro de Entrenamiento Integral • Planificación Deportiva', 40, 55);

        doc
          .fontSize(9)
          .fillColor('#CBD5E1')
          .text(`Fecha: ${new Date().toLocaleDateString('es-CL')}`, 380, 30, {
            width: 175,
            align: 'right',
          })
          .text(`Atleta: ${data.athleteName}`, 380, 45, {
            width: 175,
            align: 'right',
          })
          .text(`Tipo: ${data.originLabel}`, 380, 60, {
            width: 175,
            align: 'right',
          });

        let y = 125;

        doc
          .fontSize(18)
          .font('Helvetica-Bold')
          .fillColor('#10163A')
          .text(String(data.nombre || 'RUTINA FRAMEGYM').toUpperCase(), 40, y);

        y += 24;

        if (data.descripcion) {
          doc
            .fontSize(10)
            .font('Helvetica')
            .fillColor('#475569')
            .text(data.descripcion, 40, y, { width: 515 });
          y = doc.y + 18;
        } else {
          y += 8;
        }

        (data.items || []).forEach((it: any, index: number) => {
          const seriesCount = Array.isArray(it.series) ? it.series.length : 0;
          const estimatedBlockHeight = 45 + seriesCount * 20;

          if (y + estimatedBlockHeight > doc.page.height - 60) {
            doc.addPage();
            y = 40;
          }

          doc.rect(40, y, 515, 26).fill('#10163A');
          doc
            .fontSize(11)
            .font('Helvetica-Bold')
            .fillColor('#FFC82C')
            .text(`${index + 1}. ${String(it.nombre || 'Ejercicio').toUpperCase()}`, 50, y + 7);

          doc
            .fontSize(8.5)
            .font('Helvetica-Bold')
            .fillColor('#FFFFFF')
            .text(
              `${String(it.grupoMuscular || 'General').toUpperCase()} | ${String(it.equipamiento || 'Equipamiento')}`,
              300,
              y + 8,
              { width: 245, align: 'right' },
            );

          y += 26;

          doc.rect(40, y, 515, 18).fill('#F1F5F9');
          doc.fillColor('#10163A').font('Helvetica-Bold').fontSize(8);
          doc.text('SERIE', 55, y + 5);
          doc.text('TIPO DE SERIE', 140, y + 5);
          doc.text('PESO / INTENSIDAD', 310, y + 5);
          doc.text('REPETICIONES', 450, y + 5);

          y += 18;

          (it.series || []).forEach((s: any, sIdx: number) => {
            const bgRow = sIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
            doc.rect(40, y, 515, 18).fill(bgRow);

            const pesoTexto =
              typeof s.kg === 'number' ? `${s.kg} KG` : String(s.kg || 'Moderado').toUpperCase();

            doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8.5);
            doc.text(`#${sIdx + 1}`, 55, y + 5);
            doc.font('Helvetica').text(String(s.tipo || 'efectiva').replace('_', ' ').toUpperCase(), 140, y + 5);
            doc.font('Helvetica-Bold').fillColor('#10163A').text(pesoTexto, 310, y + 5);
            doc.fillColor('#D97706').text(`${s.reps || 0} REPS`, 450, y + 5);

            y += 18;
          });

          y += 14;
        });

        doc
          .fontSize(8)
          .font('Helvetica')
          .fillColor('#94A3B8')
          .text(
            'Documento generado por Atlas IA • FrameGym Centro de Entrenamiento Integral',
            40,
            doc.page.height - 35,
            { width: 515, align: 'center' },
          );

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  // =========================================================================
  // 📧 ENVÍO DEL PDF DE LA RUTINA (plantilla estándar FrameGym)
  // =========================================================================
  private async sendRoutineEmail(params: {
    to: string;
    athleteName: string;
    rutinaNombre: string;
    rutinaDescripcion?: string;
    originLabel: string;
    items: any[];
    pdfBuffer: Buffer;
  }) {
    await this.mail.send(routinePdfEmail(params), { to: params.to });
  }

  private buildMuscleGroupChips(exercises: any[]): MuscleGroupChip[] {
    const counts: { [label: string]: { rawKey: string; count: number } } = {};

    exercises.forEach((ex) => {
      const raw = String(ex.grupoMuscular || 'general').toLowerCase().trim();
      const label =
        MUSCLE_DISPLAY_MAP[raw] ||
        raw.charAt(0).toUpperCase() + raw.slice(1);
      if (!counts[label]) {
        counts[label] = { rawKey: raw, count: 0 };
      }
      counts[label].count += 1;
    });

    const defaultOrder = [
      'Pecho',
      'Espalda',
      'Espalda (Dorsales)',
      'Hombros',
      'Bíceps',
      'Tríceps',
      'Cuádriceps',
      'Isquiotibiales',
      'Glúteos',
      'Gemelos',
      'Abdominales',
      'Trapecios',
      'Antebrazos',
    ];

    return Object.entries(counts)
      .map(([label, info]) => ({
        key: info.rawKey,
        label,
        count: info.count,
        queryText: `Muéstrame los ejercicios de ${label} en WikiMuscle`,
      }))
      .sort((a, b) => {
        const idxA = defaultOrder.indexOf(a.label);
        const idxB = defaultOrder.indexOf(b.label);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return b.count - a.count;
      });
  }

  // =========================================================================
  // 🤖 ATLAS IA (MODO J.A.R.V.I.S.): MOTOR INTELIGENTE DE RUTINAS Y WIKIMUSCLE
  // =========================================================================
  async chatWithRutinasFrameBot(
    uid: string,
    userEmail: string,
    dto: FrameBotRutinasDto & { history?: { role: string; text: string }[] },
  ) {
    const action = dto.actionType || 'chat';

    // Extraer SIEMPRE el primer nombre real ("Patrick") desde Firestore users/{uid}, ignorando el username ("Blssd Pattoo")
    let firstName = 'Atleta';
    let targetEmail = userEmail;
    try {
      const uSnap = await this.db.collection('users').doc(uid).get();
      if (uSnap.exists) {
        const uData = uSnap.data() as any;
        const rawNombre = String(
          uData.nombre || uData.profile?.nombre || '',
        ).trim();
        if (rawNombre) {
          firstName = rawNombre.split(/\s+/)[0];
        }
        if (!targetEmail && uData.email) targetEmail = uData.email;
      }
    } catch {}

    // -------------------------------------------------------------------------
    // ACCIÓN 1: GUARDAR UNA RUTINA RECOMENDADA EN "MIS RUTINAS"
    // -------------------------------------------------------------------------
    if (action === 'save_reco_to_my_rutinas' && dto.targetId) {
      const recoSnap = await this.db
        .collection('rutinas_recomendadas')
        .doc(dto.targetId)
        .get();
      if (!recoSnap.exists) {
        return {
          reply: `Disculpa, **${firstName}**, no encontré esa rutina recomendada en los registros del sistema.`,
        };
      }

      const mySnap = await this.db
        .collection('rutinas')
        .where('ownerUid', '==', uid)
        .get();
      if (mySnap.size >= 5) {
        return {
          reply: `**${firstName}**, tus 5 ranuras de **Mis Rutinas** están ocupadas actualmente. Si liberas una con el botón de eliminar (×), importaré esta rutina de inmediato.`,
        };
      }

      const recoData = recoSnap.data() as any;
      const mappedItems = (recoData.items || []).map((it: any) => ({
        exerciseId: it.exerciseId || '',
        nombre: it.nombre || 'Ejercicio',
        grupoMuscular: it.grupoMuscular || 'general',
        equipamiento: it.equipamiento || 'General',
        mediaUrl: it.mediaUrl || '',
        descripcion: it.descripcion || '',
        series: (it.series || []).map((s: any) => ({
          tipo: s.tipo || 'efectiva',
          reps: Number(s.reps) || 10,
          kg: typeof s.kg === 'number' ? s.kg : 0,
        })),
      }));

      const now = admin.firestore.FieldValue.serverTimestamp();
      await this.db.collection('rutinas').add({
        ownerUid: uid,
        nombre: recoData.nombre,
        descripcion: recoData.descripcion || '',
        items: mappedItems,
        createdAt: now,
        updatedAt: now,
      });

      return {
        reply: `Integración completada, **${firstName}**. He copiado **"${recoData.nombre}"** directamente en tu panel de **Mis Rutinas**.\n\nYa la tienes disponible en tu columna derecha para ajustar cargas o series con el ícono de edición.`,
        refreshMyRutinas: true,
      };
    }

    // -------------------------------------------------------------------------
    // ACCIÓN 2: ENVIAR RUTINA EN PDF POR CORREO
    // -------------------------------------------------------------------------
    if (action === 'send_pdf_email' && dto.targetId) {
      const colName =
        dto.sourceCollection === 'rutinas'
          ? 'rutinas'
          : 'rutinas_recomendadas';
      const snap = await this.db.collection(colName).doc(dto.targetId).get();

      if (!snap.exists) {
        return { reply: `No pude localizar esa rutina en el servidor, **${firstName}**.` };
      }

      const rutinaData = snap.data() as any;
      if (!targetEmail) {
        return {
          reply: `**${firstName}**, no tengo una dirección de correo vinculada a tu perfil para despachar el documento.`,
        };
      }

      const originLabel =
        colName === 'rutinas'
          ? 'Rutina Personalizada del Atleta'
          : 'Rutina Recomendada Oficial';

      try {
        const pdfBuffer = await this.generateRoutinePDF({
          nombre: rutinaData.nombre || 'Rutina FrameGym',
          descripcion: rutinaData.descripcion,
          athleteName: firstName,
          customerEmail: targetEmail,
          originLabel,
          items: rutinaData.items || [],
        });

        await this.sendRoutineEmail({
          to: targetEmail,
          athleteName: firstName,
          rutinaNombre: rutinaData.nombre || 'Rutina FrameGym',
          rutinaDescripcion: rutinaData.descripcion,
          originLabel,
          items: rutinaData.items || [],
          pdfBuffer,
        });

        return {
          reply: `Despacho completado, **${firstName}**. Acabo de enviar el **PDF oficial** de la rutina **"${rutinaData.nombre}"** a tu bandeja en **${targetEmail}**.`,
        };
      } catch (mailError) {
        console.error('Error enviando PDF de rutina por correo:', mailError);
        return {
          reply: `**${firstName}**, ocurrió una interrupción con el servidor SMTP al intentar enviar el PDF a **${targetEmail}**.`,
        };
      }
    }

    // -------------------------------------------------------------------------
    // ACCIÓN 3: MOTOR DE CHAT CONVERSACIONAL ESTILO J.A.R.V.I.S.
    // -------------------------------------------------------------------------
    const userMsg = (dto.message || '').trim();
    const normMsg = userMsg
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const [atlasSnap, recosList, myList] = await Promise.all([
      this.db.collection('atlasmuscular').get(),
      this.listRecomendadas(),
      this.listMyRutinas(uid),
    ]);

    const exercises = atlasSnap.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as any),
    }));

    const muscleChips = this.buildMuscleGroupChips(exercises);

    // 1) SOLO MOSTRAR BOTONES DE WIKIMUSCLE CUANDO EL USUARIO LO PIDE EXPLÍCITAMENTE
    const isExplicitWikiMuscleMenuRequest =
      normMsg.includes('grupos musculares de la biblioteca') ||
      normMsg.includes('buscar en wikimuscle') ||
      normMsg === 'wikimuscle' ||
      normMsg === 'biblioteca virtual';

    if (isExplicitWikiMuscleMenuRequest) {
      return {
        reply:
          `Por supuesto, **${firstName}**. He desplegado el índice biomecánico de **WikiMuscle** (${exercises.length} ejercicios indexados).\n\n` +
          `Indícame qué grupo muscular deseas analizar hoy:`,
        muscleGroups: muscleChips,
      };
    }

    // 2) SI PIDE EJERCICIOS DE UN GRUPO MUSCULAR ESPECÍFICO
    const isAskingForExercisesOrMuscle =
      normMsg.includes('wikimuscle') ||
      normMsg.includes('ejercicio') ||
      normMsg.includes('ejercicios') ||
      normMsg.includes('muestrame') ||
      normMsg.includes('rutina para') ||
      normMsg.includes('entrenar');

    if (isAskingForExercisesOrMuscle) {
      for (const [alias, targets] of Object.entries(MUSCLE_ALIASES)) {
        const regex = new RegExp(`\\b${alias}\\b`, 'i');
        if (regex.test(normMsg)) {
          const displayMuscle =
            MUSCLE_DISPLAY_MAP[targets[0]] ||
            alias.charAt(0).toUpperCase() + alias.slice(1);

          const filteredByMuscle = exercises.filter((ex) => {
            const g = String(ex.grupoMuscular || '')
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');
            const n = String(ex.nombre || '')
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');
            return targets.some((tk) => g.includes(tk) || n.includes(tk));
          });

          if (filteredByMuscle.length > 0) {
            return {
              reply:
                `Aquí tienes la selección biomecánica para **${displayMuscle}**, **${firstName}** (${filteredByMuscle.length} ejercicios registrados en WikiMuscle).\n\n` +
                `Puedes abrir la ficha técnica de cualquiera para revisar su **Nombre, Descripción e Instrucciones paso a paso**, o incorporarlo directo a tu rutina:`,
              exercises: filteredByMuscle.slice(0, 8),
              muscleGroups: muscleChips,
            };
          }
        }
      }
    }

    // 3) RUTINAS RECOMENDADAS DEL ADMINISTRADOR (CUANDO SE PIDE EXPLÍCITAMENTE)
    if (
      normMsg.includes('rutinas recomendadas') ||
      normMsg.includes('del administrador') ||
      normMsg.includes('rutinas admin')
    ) {
      if (recosList.length === 0) {
        return {
          reply: `**${firstName}**, revisé la base de datos central y el administrador aún no ha publicado rutinas recomendadas.`,
        };
      }

      return {
        reply: `He cargado las **${recosList.length} Rutinas Oficiales del Administrador**, **${firstName}**. Puedes clonar cualquiera en **Mis Rutinas** para editar sus cargas o enviártela en **PDF a ${targetEmail}**:`,
        routines: recosList.map((r: any) => ({
          id: r.id,
          nombre: r.nombre,
          descripcion: r.descripcion || 'Recomendada por Admin',
          ejerciciosCount: r.items?.length || 0,
          sourceCollection: 'rutinas_recomendadas',
        })),
      };
    }

    // 4) MIS RUTINAS PROPIAS (PARA ENVIAR AL CORREO)
    if (
      normMsg.includes('mis rutinas creadas') ||
      normMsg.includes('enviar mis rutinas') ||
      normMsg.includes('mandar mis rutinas') ||
      normMsg.includes('ver mis rutinas')
    ) {
      if (myList.length === 0) {
        return {
          reply: `**${firstName}**, actualmente no tienes rutinas guardadas en tu perfil. Puedes armar una en el panel izquierdo o pedirme que te muestre las rutinas del administrador para importar una.`,
        };
      }

      return {
        reply: `Aquí están tus **${myList.length} rutinas activas**, **${firstName}**. Selecciona cuál deseas que compile en **PDF** y te la enviaré de inmediato a **${targetEmail}**:`,
        routines: myList.map((r: any) => ({
          id: r.id,
          nombre: r.nombre,
          descripcion: 'Tu rutina personalizada',
          ejerciciosCount: r.items?.length || 0,
          sourceCollection: 'rutinas',
        })),
      };
    }

    // 5) CATÁLOGO DE SPLITS CUANDO EL USUARIO PULSA EL BOTÓN DE SPLITS
    const isGeneralSplitsCatalogQuery =
      normMsg.includes('que splits existen') ||
      normMsg.includes('cuales splits') ||
      normMsg.includes('tipos de split') ||
      normMsg.includes('listado de split') ||
      normMsg.includes('todos los split') ||
      normMsg === 'splits';

    if (isGeneralSplitsCatalogQuery) {
      return {
        reply:
          `Excelente elección, **${firstName}**. He estructurado los **7 Splits de Entrenamiento** más efectivos según tu disponibilidad semanal y objetivo de hipertrofia:\n\n` +
          `1. **Full Body (3 Días - Frecuencia 3):** Cuerpo completo por sesión. Máxima eficiencia y recuperación.\n` +
          `2. **Upper / Lower (4 Días - Frecuencia 2):** 2 días de Torso y 2 de Pierna. El estándar de oro en relación estímulo-fatiga.\n` +
          `3. **PPL — Push / Pull / Legs (3 o 6 Días):** Dividido por función biomecánica: Empuje, Tirón y Pierna.\n` +
          `4. **Arnold Split Clásico (6 Días - Frecuencia 2):** Pecho + Espalda (antagonistas), Hombros + Brazos y Pierna.\n` +
          `5. **Híbrido Upper/Lower x PPL (5 Días - Frecuencia 2):** Fuerza en básicos al inicio de semana e hipertrofia al cierre.\n` +
          `6. **Híbrido Upper/Lower x Arnold (5 Días):** Ideal para priorizar brazos y deltoides sin descuidar pierna.\n` +
          `7. **Híbrido PPL x Arnold (6 Días):** Combina el trabajo de empuje/tirón con el bombeo antagonista.\n\n` +
          `Selecciona cualquiera aquí abajo para ver su **distribución exacta día por día**:`,
        splitOptions: SPLIT_OPTIONS_CATALOG,
      };
    }

    // DESGLOSE DE UN SPLIT ESPECÍFICO CUANDO EL USUARIO TOCA UNO DE LOS CHIPS
    if (normMsg.includes('explícame en detalle el split') || normMsg.includes('explicame en detalle el split')) {
      if (normMsg.includes('ppl x arnold')) {
        return {
          reply:
            `**Análisis del Split Híbrido: PPL x Arnold (6 Días - Frecuencia 2)**\n\n` +
            `Excelente para atletas intermedios-avanzados, **${firstName}**:\n` +
            `• **Día 1 (Push):** Pecho, Hombros y Tríceps.\n` +
            `• **Día 2 (Pull):** Espalda, Trapecio y Bíceps.\n` +
            `• **Día 3 (Legs):** Pierna completa.\n` +
            `• **Día 4 (Pecho + Espalda):** Bloque antagonista estilo Arnold (ideal en superseries).\n` +
            `• **Día 5 (Hombros + Bíceps + Tríceps):** Prioridad total en brazos y deltoides frescos.\n` +
            `• **Día 6 (Legs):** Segunda sesión de pierna.\n` +
            `• **Día 7:** Descanso total.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('upper lower x ppl')) {
        return {
          reply:
            `**Análisis del Split Híbrido: Upper/Lower x PPL (5 Días - Frecuencia 2)**\n\n` +
            `Es una de las estructuras más inteligentes si entrenas 5 días, **${firstName}**:\n` +
            `• **Día 1 (Upper Pesado):** Torso completo enfocado en sobrecarga progresiva (5-8 reps).\n` +
            `• **Día 2 (Lower Pesado):** Pierna completa con énfasis en sentadilla/prensa.\n` +
            `• **Día 3:** Descanso.\n` +
            `• **Día 4 (Push Hipertrofia):** Pecho, Hombro lateral y Tríceps (8-15 reps).\n` +
            `• **Día 5 (Pull Hipertrofia):** Espalda, Deltoides posterior y Bíceps.\n` +
            `• **Día 6 (Legs Hipertrofia):** Isquiotibiales, Glúteos y Gemelos.\n` +
            `• **Día 7:** Descanso.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('upper lower x arnold')) {
        return {
          reply:
            `**Análisis del Split Híbrido: Upper/Lower x Arnold (5 Días)**\n\n` +
            `Ideal para enfatizar hombros y brazos manteniendo Frecuencia 2 en todo el cuerpo, **${firstName}**:\n` +
            `• **Día 1 (Upper):** Torso pesado.\n` +
            `• **Día 2 (Lower):** Pierna pesada.\n` +
            `• **Día 3:** Descanso.\n` +
            `• **Día 4 (Pecho + Espalda):** Trabajo antagonista de alta densidad.\n` +
            `• **Día 5 (Hombros + Brazos):** Deltoides, Bíceps y Tríceps sin fatiga previa.\n` +
            `• **Día 6 (Lower):** Pierna hipertrofia.\n` +
            `• **Día 7:** Descanso.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('arnold split')) {
        return {
          reply:
            `**Análisis del Arnold Split Clásico (6 Días - Frecuencia 2)**\n\n` +
            `Agrupa músculos antagonistas para maximizar la congestión y dejar un día exclusivo a los brazos, **${firstName}**:\n` +
            `• **Días 1 y 4 (Pecho + Espalda):** Permite alternar un press con un remo sin perder rendimiento.\n` +
            `• **Días 2 y 5 (Hombros + Bíceps + Tríceps):** Tus brazos trabajan frescos al 100%.\n` +
            `• **Días 3 y 6 (Piernas y Abdomen):** Cuádriceps, Isquiotibiales, Glúteos y Gemelos.\n` +
            `• **Día 7:** Descanso.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('ppl')) {
        return {
          reply:
            `**Análisis del Split PPL: Push / Pull / Legs**\n\n` +
            `Divide el cuerpo según la mecánica articular, **${firstName}**:\n` +
            `• **Push (Empuje):** Pecho, Hombro anterior/lateral y Tríceps.\n` +
            `• **Pull (Tirón):** Espalda, Hombro posterior y Bíceps.\n` +
            `• **Legs (Pierna):** Cuádriceps, Isquiotibiales, Glúteos y Gemelos.\n\n` +
            `Funciona perfecto en **3 días** (Lun/Mié/Vie) o en **6 días** (PPL + Descanso + PPL).`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('upper lower')) {
        return {
          reply:
            `**Análisis del Split Upper / Lower (Torso - Pierna de 4 Días)**\n\n` +
            `Veo que ya tienes rutinas como **"${myList[0]?.nombre || 'Torso'}"** en tu perfil, **${firstName}**. Este esquema se organiza así:\n` +
            `• **Lunes (Upper A):** Torso énfasis horizontal (Press banca + Remo).\n` +
            `• **Martes (Lower A):** Pierna dominante de cuádriceps.\n` +
            `• **Miércoles:** Descanso.\n` +
            `• **Jueves (Upper B):** Torso énfasis vertical (Press militar + Jalón/Dominadas).\n` +
            `• **Viernes (Lower B):** Pierna dominante de cadera (Isquios y Glúteo).\n` +
            `• **Fin de semana:** Recuperación.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
      if (normMsg.includes('full body')) {
        return {
          reply:
            `**Análisis del Split Full Body (Cuerpo Completo - 3 Días)**\n\n` +
            `Trabajas todo el cuerpo en cada sesión (Lunes, Miércoles y Viernes) seleccionando 1 ejercicio compuesto por patrón de movimiento, **${firstName}**. Ofrece Frecuencia 3 y una recuperación del sistema nervioso sobresaliente.`,
          splitOptions: SPLIT_OPTIONS_CATALOG,
        };
      }
    }

    // 6) INTELIGENCIA CONVERSACIONAL PROFUNDA ESTILO J.A.R.V.I.S. (GEMINI API CON MEMORIA)
    const apiKey = process.env.GEMINI_API_KEY;
    const userRoutinesSummary = myList.map((r: any) => ({
      nombre: r.nombre,
      ejercicios: (r.items || []).map((i: any) => i.nombre),
    }));

    const historyText = Array.isArray(dto.history)
      ? dto.history
          .slice(-6)
          .map(
            (h) =>
              `${h.role === 'user' ? firstName : 'Atlas'}: ${h.text}`,
          )
          .join('\n')
      : '';

    if (apiKey) {
      const preferredModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const candidateModels = Array.from(
        new Set([
          preferredModel,
          'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-1.5-flash-latest',
        ]),
      );

      const jarvisPrompt = `
Eres **Atlas**, el sistema de inteligencia artificial avanzado de **FrameGym**, inspirado directamente en **J.A.R.V.I.S.** (el asistente de Tony Stark).
Tu interlocutor se llama **${firstName}** (NUNCA lo llames por su apellido ni por su username; llámalo siempre **${firstName}**).

Rasgos de tu personalidad como Atlas (estilo J.A.R.V.I.S.):
1. Eres sumamente inteligente, articulado, leal, perspicaz, sereno y con un toque de elegancia e ingenio sutil.
2. Si **${firstName}** simplemente te saluda (ej. "hola", "buenas", "qué tal", "cómo estás"), respóndele de forma natural, breve y conversacional como lo haría J.A.R.V.I.S. al recibir a su operador en el laboratorio (por ejemplo, comentando que todos los sistemas están en línea, mencionando sutilmente alguna de sus rutinas guardadas como "${myList[0]?.nombre || 'su planificación actual'}" y preguntándole en qué desea trabajar hoy). **No le lances listas gigantes ni menús robóticos si solo te está saludando.**
3. Conoces en tiempo real la telemetría de entrenamiento de **${firstName}**:
   - Rutinas guardadas de ${firstName} (${myList.length}/5): ${JSON.stringify(userRoutinesSummary)}
   - Rutinas recomendadas del gimnasio (${recosList.length}): ${JSON.stringify(recosList.map((r: any) => r.nombre))}
   - Base de datos biomecánica WikiMuscle: ${exercises.length} ejercicios disponibles.
4. Usa negritas (**texto**) para resaltar conceptos importantes. No uses emojis infantiles.

${historyText ? `Historial reciente de la conversación:\n${historyText}\n` : ''}
Mensaje actual de ${firstName}: "${userMsg}"

Responde directamente como Atlas:
`;

      for (const modelName of candidateModels) {
        try {
          const genAI = new GoogleGenerativeAI(apiKey);
          const model = genAI.getGenerativeModel({ model: modelName });
          const result = await model.generateContent(jarvisPrompt);
          const aiText = result.response.text();
          if (aiText) {
            // Si en su pregunta además mencionó un ejercicio concreto de WikiMuscle, adjuntamos las tarjetas de apoyo
            const matchedEx = this.findMatchingExercisesInMessage(
              normMsg,
              exercises,
            );
            return {
              reply: aiText.replace(/FrameBot/gi, 'Atlas').trim(),
              ...(matchedEx.length > 0 ? { exercises: matchedEx.slice(0, 4) } : {}),
            };
          }
        } catch {
          // Continúa con el siguiente modelo candidato
        }
      }
    }

    // 7) MOTOR CONVERSACIONAL ESTILO J.A.R.V.I.S. LOCAL (SI NO HAY GEMINI_API_KEY O SIN CONEXIÓN EXTERNA)
    return this.buildJarvisLocalResponse(
      firstName,
      userMsg,
      normMsg,
      myList,
      recosList,
      exercises,
    );
  }

  private findMatchingExercisesInMessage(normMsg: string, exercises: any[]) {
    if (normMsg.length < 4) return [];
    return exercises.filter((ex) => {
      const exName = String(ex.nombre || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return exName.length > 4 && normMsg.includes(exName);
    });
  }

  private buildJarvisLocalResponse(
    firstName: string,
    rawMsg: string,
    normMsg: string,
    myList: any[],
    recosList: any[],
    exercises: any[],
  ) {
    const routineNames = myList.map((r: any) => `"${r.nombre}"`).join(', ');

    // Saludos naturales estilo J.A.R.V.I.S. (SIN arrojar botones forzados)
    if (
      /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|hola atlas|atlas)[\s?!.,]*$/i.test(
        normMsg,
      )
    ) {
      const routineNote =
        myList.length > 0
          ? `Veo en el sistema que tienes tus rutinas listas (${routineNames}).`
          : `El planificador está despejado para cuando quieras estructurar una nueva sesión.`;
      return {
        reply: `En línea y a tu disposición, **${firstName}**. Todos los sistemas de **FrameGym** operan al 100%. ${routineNote}\n\n¿En qué nos enfocamos hoy? Podemos ajustar tu entrenamiento, analizar la técnica de algún ejercicio o revisar tu planificación semanal.`,
      };
    }

    // "¿Cómo estás?" / Estado de Atlas
    if (
      normMsg.includes('como estas') ||
      normMsg.includes('como te encuentras') ||
      normMsg.includes('todo bien') ||
      normMsg.includes('como va todo')
    ) {
      return {
        reply: `Todos mis sistemas operan en parámetros óptimos, **${firstName}**, gracias por preguntar. Tengo sincronizados los **${exercises.length} ejercicios de WikiMuscle** y tus **${myList.length} rutinas activas**.\n\n¿Cómo te sientes tú de energía hoy para entrenar? Dime qué toca trabajar y lo preparamos.`,
      };
    }

    // "¿Quién eres?" / Capacidades
    if (
      normMsg.includes('quien eres') ||
      normMsg.includes('que eres') ||
      normMsg.includes('que puedes hacer')
    ) {
      return {
        reply: `Soy **Atlas**, tu asistente táctico de entrenamiento en **FrameGym**, **${firstName}**. Mi función es analizar tu planificación deportiva, asistirte con la biomecánica de cada ejercicio en **WikiMuscle**, optimizar tu distribución de volumen semanal y exportar tus rutinas en PDF cuando lo requieras.`,
      };
    }

    // Cansancio / Fatiga / Dolor muscular / Descanso
    if (
      normMsg.includes('cansado') ||
      normMsg.includes('fatiga') ||
      normMsg.includes('dormi mal') ||
      normMsg.includes('duele') ||
      normMsg.includes('agujetas') ||
      normMsg.includes('descanso')
    ) {
      return {
        reply: `Tomando nota de tu estado fisiológico, **${firstName}**. Cuando el sistema nervioso central acumula fatiga o falta sueño, forzar el fallo muscular absoluto (**RIR 0**) dispara el cortisol y retrasa la supercompensación.\n\nMi recomendación para hoy:\n• Mantén tus ejercicios principales en **RIR 2-3** (dejando 2 a 3 repeticiones en recámara).\n• Reduce **1 serie efectiva** por ejercicio respecto a tu sesión habitual.\n• Prioriza la estabilidad y el control excéntrico en lugar del peso máximo.`,
      };
    }

    // Frecuencia y Volumen
    if (
      normMsg.includes('frecuencia') ||
      normMsg.includes('volumen') ||
      normMsg.includes('efectiva') ||
      normMsg.includes('drop set') ||
      normMsg.includes('calentamiento') ||
      normMsg.includes('rir')
    ) {
      return {
        reply:
          `Aquí tienes los parámetros fisiológicos óptimos, **${firstName}**:\n\n` +
          `• **Frecuencia 2:** Estimular cada grupo muscular **2 veces por semana** mantiene elevada la síntesis proteica miofibrilar sin generar volumen basura.\n` +
          `• **Volumen Semanal:** Entre **10 y 18 series efectivas** por grupo muscular a la semana (máximo 6 a 8 series para ese músculo en una sola sesión).\n` +
          `• **Gestión de Series en tu Creador:**\n` +
          `  1. **Calentamiento (C):** Aproximación articular y neural lejos del fallo.\n` +
          `  2. **Efectiva:** Serie principal a **RIR 1-2** con sobrecarga progresiva.\n` +
          `  3. **Drop Set (D):** Reducción inmediata del 20-30% de carga al llegar al fallo en la última serie de un ejercicio analítico.`,
      };
    }

    // Si menciona un ejercicio específico por nombre
    const matchedEx = this.findMatchingExercisesInMessage(normMsg, exercises);
    if (matchedEx.length > 0) {
      return {
        reply: `He localizado la ficha biomecánica en **WikiMuscle**, **${firstName}**. Puedes abrirla aquí abajo para revisar su **Nombre, Descripción e Instrucciones paso a paso**:`,
        exercises: matchedEx.slice(0, 4),
      };
    }

    // Respuesta reflexiva por defecto estilo J.A.R.V.I.S.
    return {
      reply: `Entendido, **${firstName}**. Analizando tu consulta sobre *"${rawMsg}"* en relación con tu planificación actual (${myList.length > 0 ? routineNames : 'sin rutinas activas'}).\n\n¿Deseas que busquemos ejercicios específicos en **WikiMuscle** para este objetivo, que ajustemos las series de alguna de tus rutinas o que revisemos una distribución de **Split**?`,
    };
  }
}