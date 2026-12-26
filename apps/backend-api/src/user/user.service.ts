import {
  Inject,
  Injectable,
  HttpException,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { Auth } from 'firebase-admin/auth';
import { Firestore } from 'firebase-admin/firestore';
import { MailService } from '../mail/mail.service';
import { loadMemberContacts } from '../mail/recipients';
import {
  classNoticeEmail,
  sessionResponseEmail,
  type ClassNoticeKind,
} from '../mail/mail-templates';
import { cachedRead, TTL } from '../common/read-cache';

export interface BranchInfo {
  id: string;
  nombre: string;
  direccion: string;
  comuna: string;
  ubicacionCompleta: string;
}

@Injectable()
export class UserService {
  constructor(
    @Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth,
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
    private readonly mail: MailService,
  ) {}

  // =========================================================================
  // 1. ACTUALIZACIÓN DE CORREO ELECTRÓNICO DEL USUARIO
  // =========================================================================

  async updateEmail(uid: string, newEmail: string): Promise<{ message: string }> {
    try {
      const userDocRef = this.firestore.collection('users').doc(uid);
      const userDoc = await userDocRef.get();
      if (!userDoc.exists) {
        throw new HttpException('Usuario no encontrado.', HttpStatus.NOT_FOUND);
      }

      const usersRef = this.firestore.collection('users');
      const querySnapshot = await usersRef.where('email', '==', newEmail).get();
      if (!querySnapshot.empty) {
        const conflictedDoc = querySnapshot.docs.find((doc) => doc.id !== uid);
        if (conflictedDoc) {
          throw new HttpException(
            'El nuevo correo electrónico ya está en uso por otro usuario.',
            HttpStatus.CONFLICT,
          );
        }
      }

      await userDocRef.update({ email: newEmail });
      return { message: 'Tu correo electrónico fue cambiado exitosamente.' };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      console.error('Error al sincronizar el correo electrónico:', error);
      throw new HttpException(
        'Ocurrió un error en el servidor al sincronizar el perfil.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // =========================================================================
  // 2. HELPERS DE TIEMPO, SOLAPAMIENTO DE HORARIOS Y SUCURSALES
  // =========================================================================

  private timeToMinutes(timeStr: string): number {
    const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
    return (hh || 0) * 60 + (mm || 0);
  }

  private calculateEndTime(startTime: string, durationMinutes: number): string {
    const totalMins = this.timeToMinutes(startTime || '10:00') + Number(durationMinutes || 60);
    const endH = Math.floor(totalMins / 60) % 24;
    const endM = totalMins % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  }

  private hasTimeOverlap(
    startA: string,
    durationA: number,
    startB: string,
    durationB: number,
  ): boolean {
    const sA = this.timeToMinutes(startA);
    const eA = sA + Number(durationA || 60);
    const sB = this.timeToMinutes(startB);
    const eB = sB + Number(durationB || 60);
    return sA < eB && sB < eA;
  }

  private extractBranchCandidates(userData: any): string[] {
    if (!userData) return [];
    const rawValues = [
      userData.sucursal,
      userData.sucursalId,
      userData.branchId,
      userData.comuna,
      userData.personalizacion?.sucursal,
      userData.personalizacion?.sucursalId,
      userData.personalizacion?.comuna,
      userData.personalizacion?.medidas?.sucursal,
      userData.personalizacion?.medidas?.sucursalId,
      userData.medidas?.sucursal,
    ];
    return rawValues
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => String(v).trim());
  }

  private async resolveBranchInfo(userData: any): Promise<BranchInfo> {
    const candidates = this.extractBranchCandidates(userData);
    const primaryRaw = candidates[0] || '3';

    const directDoc = await this.firestore.collection('sucursales').doc(primaryRaw).get();
    if (directDoc.exists) {
      const b = directDoc.data() || {};
      const nombre = b.Nombre || b.nombre || `Sucursal ${directDoc.id}`;
      const direccion = b.Dirección || b.Direccion || b.direccion || '';
      const comuna = b.Comuna || b.comuna || '';
      return {
        id: directDoc.id,
        nombre,
        direccion,
        comuna,
        ubicacionCompleta: [direccion, comuna].filter(Boolean).join(', ') || nombre,
      };
    }

    const allBranchesSnap = await cachedRead('col:sucursales', TTL.catalog, () =>
      this.firestore.collection('sucursales').get(),
    );
    for (const doc of allBranchesSnap.docs) {
      const b = doc.data() || {};
      const bNombre = String(b.Nombre || b.nombre || '').toLowerCase();
      const bComuna = String(b.Comuna || b.comuna || '').toLowerCase();

      const match = candidates.some((cand) => {
        const c = cand.toLowerCase();
        return (
          doc.id.toLowerCase() === c ||
          bNombre.includes(c) ||
          c.includes(bNombre) ||
          (bComuna.length > 2 && (bComuna.includes(c) || c.includes(bComuna)))
        );
      });

      if (match) {
        const nombre = b.Nombre || b.nombre || `Sucursal ${doc.id}`;
        const direccion = b.Dirección || b.Direccion || b.direccion || '';
        const comuna = b.Comuna || b.comuna || '';
        return {
          id: doc.id,
          nombre,
          direccion,
          comuna,
          ubicacionCompleta: [direccion, comuna].filter(Boolean).join(', ') || nombre,
        };
      }
    }

    return {
      id: primaryRaw,
      nombre: 'Frame Gym Batuco',
      direccion: 'Garibaldi 474',
      comuna: 'Lampa',
      ubicacionCompleta: 'Garibaldi 474, Lampa',
    };
  }

  private isSameBranch(userData: any, targetBranch: BranchInfo): boolean {
    const userCandidates = this.extractBranchCandidates(userData).map((c) => c.toLowerCase());
    if (userCandidates.length === 0) return false;

    const targetId = targetBranch.id.toLowerCase();
    const targetName = targetBranch.nombre.toLowerCase();
    const targetShort = targetName.replace('frame gym', '').replace('sucursal', '').trim();
    const targetComuna = targetBranch.comuna.toLowerCase().trim();

    return userCandidates.some((val) => {
      if (val === targetId) return true;
      if (targetShort && val.includes(targetShort)) return true;
      if (targetComuna && val.includes(targetComuna)) return true;
      if (targetName && targetName.includes(val) && val.length > 2) return true;
      return false;
    });
  }

  private isAdvancePlanUser(userData: any): boolean {
    if (!userData) return false;
    const rawPlans = [
      userData.planId,
      userData.planName,
      userData.currentPlanName,
      userData.plan,
      userData.membresia,
      userData.personalizacion?.planId,
      userData.personalizacion?.planName,
    ]
      .filter(Boolean)
      .map((v) => String(v).toLowerCase().trim());

    return rawPlans.some(
      (p) => p === 'membresia3' || p.includes('advance') || p.includes('pro') || p.includes('vip'),
    );
  }

  private buildDisplayName(userData: any, fallback = 'Atleta FrameGym'): string {
    const full = `${userData?.nombre || ''} ${userData?.apellido || ''}`.trim();
    if (full) return full;
    if (userData?.username) return String(userData.username).trim();
    if (userData?.personalizacion?.username) return String(userData.personalizacion.username).trim();
    if (userData?.email) return String(userData.email).split('@')[0];
    return fallback;
  }

  private async findBranchCoach(branch: BranchInfo): Promise<{
    uid: string;
    nombreCompleto: string;
    cargo: string;
    initials: string;
    photoUrl: string | null;
  }> {
    const usersSnap = await cachedRead('col:users', TTL.live, () =>
      this.firestore.collection('users').get(),
    );
    for (const doc of usersSnap.docs) {
      const u = doc.data();
      const role = String(u.role || u.rol || '').toLowerCase().trim();
      if (
        (role === 'staff' || role === 'coach' || role === 'entrenador') &&
        this.isSameBranch(u, branch)
      ) {
        const nombreCompleto = this.buildDisplayName(u, 'Coach de Sede');
        const initials = nombreCompleto
          .split(' ')
          .filter(Boolean)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        return {
          uid: doc.id,
          nombreCompleto,
          cargo: u.cargo || 'Entrenador Staff',
          initials: initials || 'CF',
          photoUrl: u.photoUrl || null,
        };
      }
    }

    for (const doc of usersSnap.docs) {
      const u = doc.data();
      const role = String(u.role || u.rol || '').toLowerCase().trim();
      if (role === 'staff' || role === 'coach' || role === 'entrenador') {
        const nombreCompleto = this.buildDisplayName(u, 'Coach de Sede');
        const initials = nombreCompleto
          .split(' ')
          .filter(Boolean)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        return {
          uid: doc.id,
          nombreCompleto,
          cargo: u.cargo || 'Entrenador Staff',
          initials: initials || 'CF',
          photoUrl: u.photoUrl || null,
        };
      }
    }

    return {
      uid: `coach_${branch.id}`,
      nombreCompleto: `Coach ${branch.nombre}`,
      cargo: 'Entrenador Staff',
      initials: 'CF',
      photoUrl: null,
    };
  }

  private extractUnifiedRequestsFromChatDoc(
    chatDocData: any,
    fallbackStudentUid?: string,
    fallbackStudentName?: string,
  ): any[] {
    if (!chatDocData) return [];
    const map = new Map<string, any>();

    const rawArray: any[] = Array.isArray(chatDocData.sessionRequests)
      ? chatDocData.sessionRequests
      : [];

    rawArray.forEach((r) => {
      if (!r) return;
      const key = r.id || `${r.requestedDate}_${r.requestedTime}`;
      map.set(key, {
        ...r,
        id: key,
        studentUid: r.studentUid || chatDocData.studentUid || fallbackStudentUid,
        studentName:
          r.studentName || chatDocData.studentName || fallbackStudentName || 'Alumno Advance',
      });
    });

    const single = chatDocData.pendingSessionRequest;
    if (single && (single.requestedDate || single.date)) {
      const sDate = single.requestedDate || single.date;
      const sTime = single.requestedTime || single.startTime || '10:00';
      const key = single.id || `${sDate}_${sTime}`;
      map.set(key, {
        ...single,
        id: key,
        requestedDate: sDate,
        requestedTime: sTime,
        endTime: single.endTime || this.calculateEndTime(sTime, single.durationMinutes || 60),
        durationMinutes: Number(single.durationMinutes || 60),
        objective: single.objective || single.notes || 'Sesión de entrenamiento personalizado',
        studentUid: single.studentUid || chatDocData.studentUid || fallbackStudentUid,
        studentName:
          single.studentName || chatDocData.studentName || fallbackStudentName || 'Alumno Advance',
      });
    }

    return Array.from(map.values());
  }

  // =========================================================================
  // 3. LÓGICA DEL USUARIO (/clases, Cupos máx 2/día y Mis Solicitudes 1 a 1)
  // =========================================================================

  async getUserClassesAndChatHub(uid: string) {
    const userDoc = await this.firestore.collection('users').doc(uid).get();
    if (!userDoc.exists) throw new NotFoundException('Usuario no encontrado');

    const userData = userDoc.data() || {};
    const branch = await this.resolveBranchInfo(userData);
    const coach = await this.findBranchCoach(branch);
    const isAdvance = this.isAdvancePlanUser(userData);
    const userName = this.buildDisplayName(userData, 'Atleta');

    const todayStr = new Date().toISOString().split('T')[0];

    const classesSnap = await cachedRead('col:staff_classes', TTL.live, () =>
      this.firestore.collection('staff_classes').get(),
    );
    const classes = classesSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) }))
      .filter((c) => {
        if (c.status === 'cancelled') return false;
        // CORRECCIÓN CRÍTICA: NO ocultar las sesiones 1 a 1 de otros usuarios de la misma sucursal,
        // para que todos vean que ese bloque horario ya está ocupado y no puedan solicitarlo.
        return (
          String(c.branchId) === String(branch.id) ||
          c.coachUid === coach.uid ||
          String(c.branchName || '').toLowerCase() === branch.nombre.toLowerCase()
        );
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
      .map((c) => {
        const enrolledUsers: string[] = Array.isArray(c.enrolledUsers) ? c.enrolledUsers : [];
        const isMyPersonal = Boolean(c.isPersonal && c.studentUid === uid);
        const isOtherStudentPersonal = Boolean(
          c.isPersonal && c.studentUid && c.studentUid !== uid,
        );
        const enrolledCount = Number(c.enrolledCount ?? (c.isPersonal ? 1 : enrolledUsers.length));
        const maxSpots = Number(c.maxSpots ?? (c.isPersonal ? 1 : 15));
        const isPastDate = c.date < todayStr;
        const effectiveStatus =
          c.status === 'in_progress'
            ? 'in_progress'
            : c.status === 'completed' || isPastDate
            ? 'completed'
            : 'scheduled';

        return {
          ...c,
          title: isOtherStudentPersonal ? 'Sesión 1 a 1 · Horario Ocupado' : c.title,
          status: effectiveStatus,
          endTime: c.endTime || this.calculateEndTime(c.startTime, c.durationMinutes || 60),
          enrolledCount,
          maxSpots,
          availableSpots: isOtherStudentPersonal ? 0 : Math.max(0, maxSpots - enrolledCount),
          isEnrolled: enrolledUsers.includes(uid) || isMyPersonal,
          isOtherStudentPersonal,
        };
      });

    // Buscar solicitudes de sesión privada del alumno
    const chatsSnap = await cachedRead('col:staff_chats', TTL.live, () =>
      this.firestore.collection('staff_chats').get(),
    );
    const unifiedMap = new Map<string, any>();

    chatsSnap.docs.forEach((doc) => {
      const data = doc.data();
      if (data.studentUid === uid || doc.id.endsWith(`_${uid}`)) {
        const list = this.extractUnifiedRequestsFromChatDoc(data, uid, userName);
        list.forEach((req) => {
          const slotKey = `${req.requestedDate}_${req.requestedTime}`;
          unifiedMap.set(slotKey, req);
        });
      }
    });

    // Incluir sesiones privadas (`isPersonal: true`) ya aprobadas para este usuario en `staff_classes`
    classes
      .filter((c) => c.isPersonal && c.studentUid === uid && c.status !== 'completed')
      .forEach((c) => {
        const slotKey = `${c.date}_${c.startTime}`;
        if (!unifiedMap.has(slotKey)) {
          unifiedMap.set(slotKey, {
            id: c.requestId || c.id,
            studentUid: uid,
            studentName: userName,
            coachUid: c.coachUid || coach.uid,
            coachName: c.coachName || coach.nombreCompleto,
            branchId: branch.id,
            branchName: branch.nombre,
            requestedDate: c.date,
            requestedTime: c.startTime,
            endTime: c.endTime,
            durationMinutes: Number(c.durationMinutes || 60),
            objective: c.notes || 'Sesión de entrenamiento personalizado',
            coachComment: c.coachComment || 'Sesión aprobada y agendada en tu horario.',
            status: 'confirmed',
            createdAt: c.createdAt || new Date().toISOString(),
          });
        } else {
          const existing = unifiedMap.get(slotKey);
          unifiedMap.set(slotKey, {
            ...existing,
            status: 'confirmed',
            coachComment: existing.coachComment || c.coachComment || '',
          });
        }
      });

    // Una solicitud (pendiente o aprobada) cuya fecha ya pasó queda EXPIRADA:
    // deja de contar como activa y el front la muestra solo en el historial.
    const sessionRequests = Array.from(unifiedMap.values())
      .filter((r) => r.status === 'pending' || r.status === 'confirmed')
      .map((r) =>
        String(r.requestedDate || '') < todayStr
          ? { ...r, originalStatus: r.status, status: 'expired' }
          : r,
      )
      .sort((a, b) =>
        `${b.requestedDate} ${b.requestedTime}`.localeCompare(
          `${a.requestedDate} ${a.requestedTime}`,
        ),
      );

    return {
      user: {
        uid,
        nombre: userName,
        planName: userData.planName || 'PLAN ACTIVO',
        isAdvance,
      },
      branch,
      coach,
      classes,
      sessionRequests,
      pendingSessionRequest: sessionRequests.find((r) => r.status === 'pending') || null,
    };
  }

  async enrollUserInClass(uid: string, classId: string) {
    const classRef = this.firestore.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) {
      throw new NotFoundException('La clase seleccionada no existe.');
    }

    const cls = classSnap.data() || {};
    if (cls.status === 'cancelled') {
      throw new BadRequestException('Esta clase fue suspendida.');
    }
    if (cls.isPersonal && cls.studentUid && cls.studentUid !== uid) {
      throw new BadRequestException(
        'Este bloque corresponde a una sesión privada 1 a 1 reservada por otro atleta.',
      );
    }
    if (cls.status === 'in_progress') {
      throw new BadRequestException(
        'La clase ya comenzó y los cupos están cerrados. No puedes sumarte a una clase en curso.',
      );
    }
    if (cls.status === 'completed') {
      throw new BadRequestException('Esta clase ya finalizó.');
    }

    const enrolledUsers: string[] = Array.isArray(cls.enrolledUsers) ? cls.enrolledUsers : [];
    if (enrolledUsers.includes(uid)) {
      throw new BadRequestException('Ya tienes un cupo reservado en esta clase.');
    }

    const sameDaySnap = await this.firestore
      .collection('staff_classes')
      .where('date', '==', cls.date)
      .get();

    let userClassesOnThatDay = 0;
    sameDaySnap.docs.forEach((doc) => {
      const d = doc.data();
      if (d.status !== 'cancelled') {
        const list: string[] = Array.isArray(d.enrolledUsers) ? d.enrolledUsers : [];
        if (list.includes(uid) || d.studentUid === uid) {
          userClassesOnThatDay++;
        }
      }
    });

    if (userClassesOnThatDay >= 2) {
      throw new BadRequestException(
        `Límite diario alcanzado: Solo puedes inscribirte a un máximo de 2 clases por día (${cls.date}).`,
      );
    }

    const currentEnrolled = Number(cls.enrolledCount ?? enrolledUsers.length);
    const maxSpots = Number(cls.maxSpots ?? 15);

    if (currentEnrolled >= maxSpots) {
      throw new BadRequestException(
        `¡Cupos llenos! No puedes unirte a "${cls.title}" porque ya alcanzó su límite de ${maxSpots} cupos.`,
      );
    }

    const updatedUsers = [...enrolledUsers, uid];
    await classRef.update({
      enrolledUsers: updatedUsers,
      enrolledCount: currentEnrolled + 1,
    });

    return {
      success: true,
      message: `¡Te has inscrito en ${cls.title}! Cupo ${currentEnrolled + 1}/${maxSpots} confirmado (${
        userClassesOnThatDay + 1
      }/2 clases de ese día).`,
    };
  }

  async unenrollUserFromClass(uid: string, classId: string) {
    const classRef = this.firestore.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) {
      throw new NotFoundException('La clase no existe.');
    }

    const cls = classSnap.data() || {};
    if (cls.status === 'in_progress' || cls.status === 'completed') {
      throw new BadRequestException(
        'No puedes modificar tu inscripción porque la clase ya comenzó o finalizó.',
      );
    }

    if (cls.isPersonal && cls.studentUid === uid) {
      await classRef.delete();
      return {
        success: true,
        message: `Has cancelado tu sesión privada (${cls.title}).`,
      };
    }

    const enrolledUsers: string[] = Array.isArray(cls.enrolledUsers) ? cls.enrolledUsers : [];
    const filteredUsers = enrolledUsers.filter((id) => id !== uid);
    const newCount = Math.max(0, Number(cls.enrolledCount || 1) - 1);

    await classRef.update({
      enrolledUsers: filteredUsers,
      enrolledCount: newCount,
    });

    return {
      success: true,
      message: `Has liberado tu cupo en ${cls.title}.`,
    };
  }

  // SOLICITAR SESIÓN PRIVADA 1 A 1 AL COACH (VALIDANDO CLASES Y SESIONES DE OTROS USUARIOS)
  async requestPersonalSession(
    uid: string,
    body: {
      requestedDate: string;
      requestedTime: string;
      durationMinutes?: number;
      objective?: string;
    },
  ) {
    const duration = Math.min(90, Math.max(30, Number(body.durationMinutes || 60)));
    if (Number(body.durationMinutes) > 90) {
      throw new BadRequestException(
        'La duración máxima permitida por sesión es de 90 minutos (1 hora y media).',
      );
    }

    const userDoc = await this.firestore.collection('users').doc(uid).get();
    const userData = userDoc.data() || {};
    const branch = await this.resolveBranchInfo(userData);
    const coach = await this.findBranchCoach(branch);
    const studentName = this.buildDisplayName(userData, 'Alumno Advance');

    // 1. Verificar choques contra todas las clases y sesiones 1 a 1 aprobadas en `staff_classes`
    const sameDaySnap = await this.firestore
      .collection('staff_classes')
      .where('date', '==', body.requestedDate)
      .get();

    const conflictClass = sameDaySnap.docs
      .map((d) => d.data())
      .find((c) => {
        if (c.status === 'cancelled') return false;
        const sameBranchOrCoach =
          String(c.branchId) === String(branch.id) ||
          c.coachUid === coach.uid ||
          String(c.branchName || '').toLowerCase() === branch.nombre.toLowerCase();
        if (!sameBranchOrCoach) return false;
        return this.hasTimeOverlap(
          body.requestedTime,
          duration,
          c.startTime,
          Number(c.durationMinutes || 60),
        );
      });

    if (conflictClass) {
      const conflictEnd =
        conflictClass.endTime ||
        this.calculateEndTime(conflictClass.startTime, conflictClass.durationMinutes || 60);
      const conflictLabel = conflictClass.isPersonal
        ? 'una Sesión Privada 1 a 1 ya reservada'
        : `"${conflictClass.title}"`;
      throw new BadRequestException(
        `⚠️ Horario ocupado: El bloque del ${body.requestedDate} entre ${conflictClass.startTime} y ${conflictEnd} hrs ya está ocupado por ${conflictLabel}. Por favor escoge otra fecha u hora.`,
      );
    }

    // 2. Verificar también si otro alumno ya tiene una solicitud aprobada o pendiente en ese mismo bloque en `staff_chats`
    const allChatsSnap = await this.firestore.collection('staff_chats').get();
    for (const cDoc of allChatsSnap.docs) {
      const cData = cDoc.data();
      const sameBranch =
        cData.coachUid === coach.uid || String(cData.branchId) === String(branch.id);
      if (!sameBranch) continue;

      const reqs = this.extractUnifiedRequestsFromChatDoc(cData);
      const overlappingReq = reqs.find(
        (r) =>
          (r.status === 'confirmed' || r.status === 'pending') &&
          r.requestedDate === body.requestedDate &&
          this.hasTimeOverlap(
            body.requestedTime,
            duration,
            r.requestedTime,
            Number(r.durationMinutes || 60),
          ),
      );

      if (overlappingReq) {
        const reqEnd =
          overlappingReq.endTime ||
          this.calculateEndTime(
            overlappingReq.requestedTime,
            overlappingReq.durationMinutes || 60,
          );
        throw new BadRequestException(
          `⚠️ Horario no disponible: El bloque de ${overlappingReq.requestedTime} a ${reqEnd} hrs del ${body.requestedDate} ya fue solicitado o reservado por otro atleta en ${branch.nombre}.`,
        );
      }
    }

    const chatId = `${coach.uid}_${uid}`;
    const chatRef = this.firestore.collection('staff_chats').doc(chatId);
    const chatSnap = await chatRef.get();
    const existingData = chatSnap.exists ? chatSnap.data() || {} : {};
    const existingList = this.extractUnifiedRequestsFromChatDoc(existingData, uid, studentName);

    const nowIso = new Date().toISOString();
    const endTime = this.calculateEndTime(body.requestedTime, duration);
    const requestId = `req_${uid}_${Date.now()}`;

    const requestObj = {
      id: requestId,
      studentUid: uid,
      studentName,
      coachUid: coach.uid,
      coachName: coach.nombreCompleto,
      branchId: branch.id,
      branchName: branch.nombre,
      requestedDate: body.requestedDate,
      requestedTime: body.requestedTime,
      endTime,
      durationMinutes: duration,
      objective: body.objective || 'Sesión de entrenamiento personalizado',
      coachComment: '',
      status: 'pending',
      createdAt: nowIso,
    };

    const updatedList = [
      requestObj,
      ...existingList.filter(
        (item) =>
          `${item.requestedDate}_${item.requestedTime}` !==
          `${requestObj.requestedDate}_${requestObj.requestedTime}`,
      ),
    ].slice(0, 20);

    await chatRef.set(
      {
        coachUid: coach.uid,
        studentUid: uid,
        studentName,
        branchId: branch.id,
        branchName: branch.nombre,
        pendingSessionRequest: requestObj,
        sessionRequests: updatedList,
        updatedAt: nowIso,
      },
      { merge: true },
    );

    return {
      success: true,
      pendingSessionRequest: requestObj,
    };
  }

  async markMessagesReadByRole(_uid: string, _readerRole: 'user' | 'staff', _partnerUid?: string) {
    return { success: true };
  }

  async sendUserChatMessage(_uid: string, _text: string, _imageUrl?: string) {
    return { success: true };
  }

  async getChatHistory(_coachUid: string, _studentUid: string) {
    return { messages: [] };
  }

  async sendCoachChatMessage(_coachUid: string, _studentUid: string, _text: string, _imageUrl?: string) {
    return { success: true };
  }

  // =========================================================================
  // 4. LÓGICA DEL COACH: DASHBOARD, SOLICITUDES PENDIENTES Y APROBADAS
  // =========================================================================

  async getCoachDashboardData(coachUid: string) {
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    const nombreCompleto = this.buildDisplayName(coachData, 'Coach FrameGym');
    const primerNombre = coachData.nombre || nombreCompleto.split(' ')[0] || 'Coach';

    const coachProfile = {
      uid: coachUid,
      nombre: primerNombre,
      apellido: coachData.apellido || '',
      nombreCompleto,
      cargo: coachData.cargo || 'Entrenador Staff',
      photoUrl: coachData.photoUrl || null,
      branchId: branch.id,
      branchName: branch.nombre,
      branchAddress: branch.direccion,
      branchComuna: branch.comuna,
      branchLocation: branch.ubicacionCompleta,
    };

    const usersSnap = await cachedRead('col:users', TTL.live, () =>
      this.firestore.collection('users').get(),
    );
    const usersById = new Map<string, any>();
    usersSnap.docs.forEach((uDoc) => {
      usersById.set(uDoc.id, { uid: uDoc.id, ...uDoc.data() });
    });

    const todayStr = new Date().toISOString().split('T')[0];

    const classesSnap = await cachedRead('col:staff_classes', TTL.live, () =>
      this.firestore.collection('staff_classes').get(),
    );
    const allClasses = classesSnap.docs
      .filter((doc) => {
        const raw = doc.data() as any;
        return raw.status !== 'cancelled';
      })
      .map((doc) => {
        const d = doc.data() as any;
        const enrolledUids: string[] = Array.isArray(d.enrolledUsers)
          ? d.enrolledUsers
          : d.studentUid
          ? [d.studentUid]
          : [];

        const enrolledStudentsDetails = enrolledUids.map((sUid) => {
          const u = usersById.get(sUid);
          return {
            uid: sUid,
            nombre: u ? this.buildDisplayName(u, 'Alumno') : d.studentName || 'Alumno Inscrito',
            email: u?.email || '',
            photoUrl: u?.photoUrl || null,
          };
        });

        const isPastDate = d.date < todayStr && d.status !== 'in_progress';
        const effectiveStatus =
          d.status === 'in_progress'
            ? 'in_progress'
            : d.status === 'completed' || isPastDate
            ? 'completed'
            : 'scheduled';

        return {
          id: doc.id,
          ...d,
          status: effectiveStatus,
          endTime: d.endTime || this.calculateEndTime(d.startTime, d.durationMinutes || 60),
          enrolledUsers: enrolledUids,
          enrolledCount: Number(d.enrolledCount ?? enrolledUids.length),
          enrolledStudentsDetails,
        };
      })
      .filter(
        (c) =>
          String(c.branchId) === String(branch.id) ||
          c.coachUid === coachUid ||
          String(c.branchName || '').toLowerCase() === branch.nombre.toLowerCase(),
      )
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));

    const completedClasses = allClasses
      .filter((c) => c.status === 'completed')
      .sort((a, b) =>
        String(a.completedAt || `${a.date} ${a.startTime}`).localeCompare(
          String(b.completedAt || `${b.date} ${b.startTime}`),
        ),
      );

    const lastClass =
      completedClasses.length > 0
        ? completedClasses[completedClasses.length - 1]
        : allClasses[0];

    const attended = Number(lastClass?.attendedCount ?? 0);
    const enrolled = Number(lastClass?.enrolledCount ?? lastClass?.maxSpots ?? 15);
    const percentage = enrolled > 0 ? Math.round((attended / enrolled) * 100) : 0;
    const absentCount = Math.max(0, enrolled - attended);

    const previousClassKpi = {
      id: lastClass?.id || 'prev-1',
      title: lastClass?.title || 'Sin clase finalizada aún',
      dateLabel:
        lastClass?.dateLabel ||
        `${lastClass?.date || todayStr} · ${lastClass?.startTime || '--:--'}`,
      attended,
      enrolled,
      percentage,
      absentCount,
      absentStudents: lastClass?.absentStudents || [],
      emergencyReason: lastClass?.emergencyReason || null,
    };

    const upcomingClasses = allClasses
      .filter((c) => c.date >= todayStr && c.status !== 'completed')
      .map((c, idx) => ({
        ...c,
        sessionKind: c.isPersonal ? 'Sesión personal' : 'Clase grupal',
        availableSpots: Math.max(0, Number(c.maxSpots ?? 15) - Number(c.enrolledCount ?? 0)),
        startsSoon: idx === 0,
      }));

    const todayClasses = allClasses.filter((c) => c.date === todayStr);
    const todayClassesCount = todayClasses.length;
    const todayTotalEnrolled = todayClasses.reduce((acc, c) => acc + c.enrolledCount, 0);

    const advanceStudents: any[] = [];
    const advanceStudentIds = new Set<string>();
    let branchTotalUsersCount = 0;

    for (const uDoc of usersSnap.docs) {
      if (uDoc.id === coachUid) continue;
      const uData = uDoc.data();
      const role = String(uData.role || uData.rol || 'user').toLowerCase().trim();
      if (role === 'staff' || role === 'coach' || role === 'entrenador' || role === 'admin') {
        continue;
      }

      if (this.isSameBranch(uData, branch)) {
        branchTotalUsersCount++;

        if (this.isAdvancePlanUser(uData)) {
          const studentDisplayName = this.buildDisplayName(uData, 'Alumno Advance');
          const objetivo =
            uData.objetivo ||
            uData.personalizacion?.objetivo ||
            uData.personalizacion?.medidas?.objetivo ||
            'Transformación física';
          const peso =
            uData.peso ??
            uData.personalizacion?.medidas?.peso ??
            uData.medidas?.peso ??
            null;

          advanceStudentIds.add(uDoc.id);
          advanceStudents.push({
            uid: uDoc.id,
            nombre: studentDisplayName,
            username: uData.username || uData.personalizacion?.username || '',
            email: uData.email || '',
            rut: uData.rut || '',
            planId: uData.planId || 'membresia3',
            planName: uData.planName || 'PLAN ADVANCE',
            vencimiento: uData.vencimiento || '',
            objetivo,
            peso,
            photoUrl: uData.photoUrl || null,
            sucursalId: branch.id,
            sucursalNombre: branch.nombre,
            sucursalUbicacion: branch.ubicacionCompleta,
          });
        }
      }
    }

    const chatsSnap = await cachedRead('col:staff_chats', TTL.live, () =>
      this.firestore.collection('staff_chats').get(),
    );
    const requestsByStudent = new Map<string, Map<string, any>>();

    chatsSnap.docs.forEach((d) => {
      const data = d.data();
      const sUid = data.studentUid || d.id.split('_')[1] || '';
      const belongsToBranch =
        data.coachUid === coachUid ||
        String(data.branchId) === String(branch.id) ||
        advanceStudentIds.has(sUid);

      if (!belongsToBranch || !sUid) return;

      const studentObj = usersById.get(sUid);
      const fallbackName = studentObj
        ? this.buildDisplayName(studentObj, 'Alumno Advance')
        : data.studentName || 'Alumno Advance';

      const unified = this.extractUnifiedRequestsFromChatDoc(data, sUid, fallbackName);
      if (!requestsByStudent.has(sUid)) {
        requestsByStudent.set(sUid, new Map<string, any>());
      }
      const stuMap = requestsByStudent.get(sUid)!;

      unified.forEach((req) => {
        const slotKey = `${req.requestedDate}_${req.requestedTime}`;
        stuMap.set(slotKey, req);
      });
    });

    allClasses
      .filter((c) => c.isPersonal && c.status !== 'completed')
      .forEach((c) => {
        const sUid = c.studentUid || (Array.isArray(c.enrolledUsers) ? c.enrolledUsers[0] : '');
        if (!sUid) return;
        const studentObj = usersById.get(sUid);
        const stuName =
          c.studentName ||
          (studentObj ? this.buildDisplayName(studentObj, 'Alumno Advance') : 'Alumno Advance');

        if (!requestsByStudent.has(sUid)) {
          requestsByStudent.set(sUid, new Map<string, any>());
        }
        const stuMap = requestsByStudent.get(sUid)!;
        const slotKey = `${c.date}_${c.startTime}`;
        const existing = stuMap.get(slotKey);

        stuMap.set(slotKey, {
          ...(existing || {}),
          id: existing?.id || c.requestId || c.id,
          studentUid: sUid,
          studentName: stuName,
          coachUid,
          coachName: nombreCompleto,
          branchId: branch.id,
          branchName: branch.nombre,
          requestedDate: c.date,
          requestedTime: c.startTime,
          endTime: c.endTime,
          durationMinutes: Number(c.durationMinutes || 60),
          objective: c.notes || existing?.objective || 'Sesión de entrenamiento personalizado',
          coachComment: c.coachComment || existing?.coachComment || '',
          status: 'confirmed',
          createdAt: c.createdAt || existing?.createdAt || new Date().toISOString(),
        });
      });

    const allSessionRequests: any[] = [];
    requestsByStudent.forEach((stuMap) => {
      stuMap.forEach((req) => {
        allSessionRequests.push(req);
      });
    });

    allSessionRequests.sort((a, b) =>
      `${b.requestedDate} ${b.requestedTime}`.localeCompare(
        `${a.requestedDate} ${a.requestedTime}`,
      ),
    );

    const studentsWithSessions = advanceStudents.map((st) => {
      const initials = st.nombre
        .split(' ')
        .filter(Boolean)
        .map((n: string) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      const stuMap = requestsByStudent.get(st.uid);
      const studentRequests = stuMap ? Array.from(stuMap.values()) : [];
      const pendingSessions = studentRequests.filter((r) => r.status === 'pending');
      const approvedSessions = studentRequests.filter((r) => r.status === 'confirmed');

      return {
        ...st,
        initials: initials || 'AT',
        pendingSessionRequest: pendingSessions[0] || approvedSessions[0] || null,
        sessionRequests: studentRequests,
        pendingSessions,
        approvedSessions,
      };
    });

    const pendingRequestsCount = allSessionRequests.filter((r) => r.status === 'pending').length;

    return {
      coach: coachProfile,
      kpis: {
        previousClass: previousClassKpi,
        todayAgenda: {
          classesCount: todayClassesCount,
          totalEnrolled: todayTotalEnrolled,
        },
        assignedStudents: {
          totalActive: advanceStudents.length,
          branchTotalUsers: branchTotalUsersCount,
          unreadMessages: pendingRequestsCount,
          pendingRequestsCount,
        },
      },
      upcomingClasses,
      todayClasses,
      allClasses,
      students: studentsWithSessions,
      sessionRequests: allSessionRequests,
    };
  }

  async respondToPersonalSession(
    coachUid: string,
    body: {
      requestId?: string;
      studentUid: string;
      studentName?: string;
      status: 'confirmed' | 'rejected';
      date: string;
      startTime: string;
      durationMinutes?: number;
      room?: string;
      notes?: string;
      coachComment?: string;
    },
  ) {
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);
    const coachName = this.buildDisplayName(coachData, 'Coach FrameGym');
    const duration = Math.min(90, Number(body.durationMinutes || 60));
    const endTime = this.calculateEndTime(body.startTime, duration);

    const studentDoc = await this.firestore.collection('users').doc(body.studentUid).get();
    const studentData = studentDoc.exists ? studentDoc.data() || {} : {};
    const studentEmail = studentData.email || '';
    const resolvedStudentName =
      body.studentName || this.buildDisplayName(studentData, 'Alumno Advance');

    const chatDocId = `${coachUid}_${body.studentUid}`;
    const chatRef = this.firestore.collection('staff_chats').doc(chatDocId);
    const chatSnap = await chatRef.get();
    const chatData = chatSnap.exists ? chatSnap.data() || {} : {};
    const currentReq = chatData.pendingSessionRequest || {};

    const requestId =
      body.requestId || currentReq.id || `req_${body.studentUid}_${body.date}_${body.startTime}`;
    const coachComment = (body.coachComment ?? '').trim();

    const updatedRequestObj = {
      ...currentReq,
      id: requestId,
      studentUid: body.studentUid,
      studentName: resolvedStudentName,
      coachUid,
      coachName,
      branchId: branch.id,
      branchName: branch.nombre,
      requestedDate: body.date,
      requestedTime: body.startTime,
      endTime,
      durationMinutes: duration,
      room: body.room || 'Zona Entrenamiento Personal',
      objective: body.notes || currentReq.objective || 'Sesión de entrenamiento personalizado',
      coachComment:
        coachComment ||
        (body.status === 'confirmed'
          ? 'Sesión aprobada. ¡Nos vemos en el entrenamiento!'
          : 'No cuento con disponibilidad en ese bloque, por favor solicita otro horario.'),
      status: body.status,
      respondedAt: new Date().toISOString(),
    };

    if (body.status === 'confirmed') {
      const classDocId = `session_${requestId}`;
      await this.firestore
        .collection('staff_classes')
        .doc(classDocId)
        .set(
          {
            requestId,
            coachUid,
            coachName,
            studentUid: body.studentUid,
            studentName: updatedRequestObj.studentName,
            branchId: branch.id,
            branchName: branch.nombre,
            branchLocation: branch.ubicacionCompleta,
            type: 'Personal',
            title: `Sesión 1 a 1 · ${updatedRequestObj.studentName}`,
            date: body.date,
            startTime: body.startTime,
            endTime,
            durationMinutes: duration,
            enrolledCount: 1,
            enrolledUsers: [body.studentUid],
            maxSpots: 1,
            room: updatedRequestObj.room,
            isPersonal: true,
            status: 'scheduled',
            notes: updatedRequestObj.objective,
            coachComment: updatedRequestObj.coachComment,
            createdAt: new Date().toISOString(),
          },
          { merge: true },
        );
    }

    if (
      (body.status === 'confirmed' || body.status === 'rejected') &&
      studentEmail
    ) {
      this.sendSessionResponseEmailToStudent({
        status: body.status,
        studentEmail,
        studentName: resolvedStudentName,
        coachName,
        branch,
        date: body.date,
        timeRange: `${body.startTime} - ${endTime} hrs (${duration} min)`,
        objective: updatedRequestObj.objective,
        room: updatedRequestObj.room,
        coachComment: updatedRequestObj.coachComment,
      }).catch((err) =>
        console.error('Error enviando respuesta de sesión 1 a 1:', err),
      );
    }

    const existingList = this.extractUnifiedRequestsFromChatDoc(
      chatData,
      body.studentUid,
      resolvedStudentName,
    );

    let foundInList = false;
    const updatedList = existingList.map((item) => {
      if (
        item.id === requestId ||
        `${item.requestedDate}_${item.requestedTime}` === `${body.date}_${body.startTime}` ||
        (!foundInList && item.status === 'pending')
      ) {
        foundInList = true;
        return updatedRequestObj;
      }
      return item;
    });

    if (!foundInList) {
      updatedList.unshift(updatedRequestObj);
    }

    await chatRef.set(
      {
        coachUid,
        studentUid: body.studentUid,
        studentName: updatedRequestObj.studentName,
        branchId: branch.id,
        branchName: branch.nombre,
        pendingSessionRequest: updatedRequestObj,
        sessionRequests: updatedList,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    return {
      success: true,
      status: body.status,
      sessionRequest: updatedRequestObj,
    };
  }

  private async sendSessionResponseEmailToStudent(params: {
    status: 'confirmed' | 'rejected';
    studentEmail: string;
    studentName: string;
    coachName: string;
    branch: BranchInfo;
    date: string;
    timeRange: string;
    objective: string;
    room?: string;
    coachComment: string;
  }) {
    if (!params.studentEmail) return;
    const { branch, studentEmail, ...rest } = params;
    await this.mail.send(
      sessionResponseEmail({
        ...rest,
        branchName: branch.nombre,
        branchLocation: branch.ubicacionCompleta,
      }),
      { to: studentEmail },
    );
  }

  async startClassAndNotify(classId: string, coachUid: string) {
    const classRef = this.firestore.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) throw new NotFoundException('La clase no existe');

    const cls = classSnap.data() || {};
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    const now = new Date();
    const startTimeStr = now.toLocaleTimeString('es-CL', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const durationMinutes = Number(cls.durationMinutes || 60);
    const endTimeStr = this.calculateEndTime(startTimeStr, durationMinutes);

    await classRef.update({
      status: 'in_progress',
      startedAt: now.toISOString(),
      actualStartTime: startTimeStr,
      actualEndTime: endTimeStr,
      spotsClosed: true,
    });

    this.notifyBranchUsersByEmail({
      branch,
      kind: 'started',
      classTitle: cls.title || 'Clase Grupal',
      coachName: cls.coachName || this.buildDisplayName(coachData),
      date: cls.date,
      timeRange: `Inicio: ${startTimeStr} hrs — Término estimado: ${endTimeStr} hrs (${durationMinutes} min)`,
      maxSpots: cls.maxSpots || 15,
      message: '',
    }).catch(() => {});

    return {
      success: true,
      classId,
      status: 'in_progress',
      startedAt: now.toISOString(),
      actualStartTime: startTimeStr,
      actualEndTime: endTimeStr,
      durationMinutes,
    };
  }

  async finishClassAndSaveAttendance(
    classId: string,
    coachUid: string,
    body: {
      presentStudentUids: string[];
      absentStudentUids: string[];
      isEmergency?: boolean;
      emergencyReason?: string;
    },
  ) {
    const classRef = this.firestore.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) throw new NotFoundException('La clase no existe');

    const cls = classSnap.data() || {};
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    const presentUids = Array.isArray(body.presentStudentUids) ? body.presentStudentUids : [];
    const absentUids = Array.isArray(body.absentStudentUids) ? body.absentStudentUids : [];

    const absentNames: string[] = [];
    for (const aUid of absentUids) {
      const uDoc = await this.firestore.collection('users').doc(aUid).get();
      if (uDoc.exists) {
        absentNames.push(this.buildDisplayName(uDoc.data(), 'Alumno'));
      }
    }

    const attendedCount = presentUids.length;
    const enrolledCount = Math.max(
      attendedCount + absentUids.length,
      Number(cls.enrolledCount || 0),
      1,
    );

    const nowIso = new Date().toISOString();
    await classRef.update({
      status: 'completed',
      attendedCount,
      enrolledCount,
      presentStudentUids: presentUids,
      absentStudentUids: absentUids,
      absentStudents: absentNames,
      completedAt: nowIso,
      dateLabel: `${cls.date} · ${cls.startTime}`,
      ...(body.isEmergency
        ? {
            endedByEmergency: true,
            emergencyReason: body.emergencyReason || 'Fuerza mayor durante la sesión',
          }
        : {}),
    });

    if (body.isEmergency) {
      this.notifyBranchUsersByEmail({
        branch,
        kind: 'emergency',
        classTitle: cls.title || 'Clase',
        coachName: cls.coachName || this.buildDisplayName(coachData),
        date: cls.date,
        timeRange: `${cls.startTime} - ${cls.endTime || ''}`,
        maxSpots: cls.maxSpots || 15,
        message: body.emergencyReason || 'Imprevisto en sala',
      }).catch(() => {});
    }

    return {
      success: true,
      classId,
      attendedCount,
      enrolledCount,
      absentStudents: absentNames,
    };
  }

  async createClassAndNotify(
    coachUid: string,
    body: {
      type: string;
      title: string;
      date: string;
      startTime: string;
      durationMinutes: number;
      maxSpots: number;
      room?: string;
    },
  ) {
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);
    const coachName = this.buildDisplayName(coachData, 'Coach FrameGym');

    const endTime = this.calculateEndTime(body.startTime, body.durationMinutes);

    const newClassPayload = {
      coachUid,
      coachName,
      branchId: branch.id,
      branchName: branch.nombre,
      branchLocation: branch.ubicacionCompleta,
      type: body.type,
      title: body.title || `Clases de ${body.type}`,
      date: body.date,
      startTime: body.startTime,
      endTime,
      durationMinutes: Number(body.durationMinutes || 60),
      enrolledCount: 0,
      enrolledUsers: [],
      maxSpots: Number(body.maxSpots || 15),
      room: body.room || `Sala ${body.type}`,
      isPersonal: false,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };

    const docRef = await this.firestore.collection('staff_classes').add(newClassPayload);

    this.notifyBranchUsersByEmail({
      branch,
      kind: 'new',
      classTitle: newClassPayload.title,
      coachName,
      date: body.date,
      timeRange: `${body.startTime} - ${endTime} (${body.durationMinutes} min)`,
      maxSpots: newClassPayload.maxSpots,
      message: '',
    }).catch(() => {});

    return {
      id: docRef.id,
      ...newClassPayload,
    };
  }

  async cancelClassAndNotify(classId: string, coachUid: string, reason: string) {
    const classRef = this.firestore.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) {
      throw new NotFoundException('La clase no existe');
    }

    const classData = classSnap.data() || {};
    const coachDoc = await this.firestore.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    await classRef.delete();

    this.notifyBranchUsersByEmail({
      branch,
      kind: 'cancelled',
      classTitle: classData.title || 'Clase Grupal',
      coachName: classData.coachName || this.buildDisplayName(coachData),
      date: classData.date,
      timeRange: `${classData.startTime} - ${classData.endTime || ''}`,
      maxSpots: classData.maxSpots || 15,
      message: reason || 'Fuerza mayor',
    }).catch(() => {});

    return { success: true, classId };
  }

  private async notifyBranchUsersByEmail(params: {
    branch: BranchInfo;
    kind: ClassNoticeKind;
    classTitle: string;
    coachName: string;
    date: string;
    timeRange: string;
    maxSpots: number;
    message: string;
  }): Promise<number> {
    if (!this.mail.isConfigured()) return 0;
    try {
      const recipients = (await loadMemberContacts(this.firestore))
        .filter((c) => this.isSameBranch(c.data, params.branch))
        .map((c) => c.email);
      if (recipients.length === 0) return 0;

      const { branch, ...rest } = params;
      const sent = await this.mail.trySend(
        classNoticeEmail({
          ...rest,
          branchName: branch.nombre,
          branchLocation: branch.ubicacionCompleta,
        }),
        { bcc: recipients },
      );
      return sent ? recipients.length : 0;
    } catch (err) {
      console.error('Error preparando aviso de clase por correo:', err);
      return 0;
    }
  }
}
