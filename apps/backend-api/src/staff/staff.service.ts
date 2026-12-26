import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { MailService } from '../mail/mail.service';
import { loadMemberContacts } from '../mail/recipients';
import {
  classNoticeEmail,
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
export class StaffService {
  private db = admin.firestore();
  constructor(private readonly mail: MailService) {}

  private calculateEndTime(startTime: string, durationMinutes: number): string {
    const [hh, mm] = (startTime || '10:00').split(':').map(Number);
    const totalMins = (hh || 0) * 60 + (mm || 0) + Number(durationMinutes || 60);
    const endH = Math.floor(totalMins / 60) % 24;
    const endM = totalMins % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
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
    const primaryRaw = candidates[0] || '1';

    const directDoc = await this.db.collection('sucursales').doc(primaryRaw).get();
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
      this.db.collection('sucursales').get(),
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
      nombre: 'Frame Gym Independencia',
      direccion: 'Av.Independencia 808',
      comuna: 'Independencia',
      ubicacionCompleta: 'Av.Independencia 808, Independencia',
    };
  }

  private isSameBranch(userData: any, coachBranch: BranchInfo): boolean {
    const userCandidates = this.extractBranchCandidates(userData).map((c) => c.toLowerCase());
    if (userCandidates.length === 0) return false;

    const targetId = coachBranch.id.toLowerCase();
    const targetName = coachBranch.nombre.toLowerCase();
    const targetShort = targetName.replace('frame gym', '').replace('sucursal', '').trim();
    const targetComuna = coachBranch.comuna.toLowerCase().trim();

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

  private buildDisplayName(userData: any, fallback = 'Usuario FrameGym'): string {
    const full = `${userData?.nombre || ''} ${userData?.apellido || ''}`.trim();
    if (full) return full;
    if (userData?.username) return String(userData.username).trim();
    if (userData?.personalizacion?.username) return String(userData.personalizacion.username).trim();
    if (userData?.email) return String(userData.email).split('@')[0];
    return fallback;
  }

  // =========================================================================
  // 1. DASHBOARD PRINCIPAL DEL COACH (SIN CHAT, CON SESIONES PRIVADAS)
  // =========================================================================
  async getCoachDashboardData(coachUid: string) {
    const coachDoc = await this.db.collection('users').doc(coachUid).get();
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

    const classesSnap = await cachedRead('col:staff_classes', TTL.live, () =>
      this.db.collection('staff_classes').get(),
    );
    const allClasses = classesSnap.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as any) }))
      .filter(
        (c) =>
          c.status !== 'cancelled' &&
          (String(c.branchId) === String(branch.id) ||
            c.coachUid === coachUid ||
            String(c.branchName || '').toLowerCase() === branch.nombre.toLowerCase()),
      )
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));

    const todayStr = new Date().toISOString().split('T')[0];

    const pastClasses = allClasses.filter((c) => c.status === 'completed' || c.date < todayStr);
    const lastClass = pastClasses.length > 0 ? pastClasses[pastClasses.length - 1] : allClasses[0];

    const attended = Number(lastClass?.attendedCount ?? 12);
    const enrolled = Number(lastClass?.enrolledCount ?? 15);
    const percentage = enrolled > 0 ? Math.round((attended / enrolled) * 100) : 80;
    const absentCount = Math.max(0, enrolled - attended);

    const previousClassKpi = {
      id: lastClass?.id || 'prev-1',
      title: lastClass?.title || 'Entrenamiento funcional',
      dateLabel:
        lastClass?.dateLabel || `${lastClass?.date || todayStr} · ${lastClass?.startTime || '18:00'}`,
      attended,
      enrolled,
      percentage,
      absentCount,
      absentStudents: lastClass?.absentStudents || [],
    };

    const upcomingClasses = allClasses
      .filter((c) => c.date >= todayStr)
      .map((c, idx) => ({
        id: c.id,
        title: c.title,
        type: c.type || 'Clase grupal',
        sessionKind: c.isPersonal ? 'Sesión personal' : 'Clase grupal',
        date: c.date,
        startTime: c.startTime,
        endTime: c.endTime || this.calculateEndTime(c.startTime, c.durationMinutes || 60),
        durationMinutes: c.durationMinutes || 60,
        branchName: branch.nombre,
        branchAddress: branch.ubicacionCompleta,
        room: c.room || 'Sala funcional',
        enrolledCount: Number(c.enrolledCount ?? 0),
        maxSpots: Number(c.maxSpots ?? 15),
        availableSpots: Math.max(0, Number(c.maxSpots ?? 15) - Number(c.enrolledCount ?? 0)),
        startsSoon: idx === 0,
      }));

    const todayClasses = upcomingClasses.filter((c) => c.date === todayStr);
    const todayClassesCount = todayClasses.length;
    const todayTotalEnrolled = todayClasses.reduce((acc, c) => acc + c.enrolledCount, 0);

    const usersSnap = await cachedRead('col:users', TTL.live, () =>
      this.db.collection('users').get(),
    );
    const advanceStudents: any[] = [];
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

          const initials = studentDisplayName
            .split(' ')
            .filter(Boolean)
            .map((n: string) => n[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();

          advanceStudents.push({
            uid: uDoc.id,
            nombre: studentDisplayName,
            initials: initials || 'AT',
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

    // Obtener solicitudes de sesiones privadas de la sucursal
    const reqSnap = await cachedRead('col:staff_chats', TTL.live, () =>
      this.db.collection('staff_chats').get(),
    );
    const sessionRequests: any[] = [];

    reqSnap.docs.forEach((d) => {
      const data = d.data();
      if (
        (data.coachUid === coachUid || String(data.branchId) === String(branch.id)) &&
        data.pendingSessionRequest
      ) {
        sessionRequests.push(data.pendingSessionRequest);
      }
    });

    const pendingRequestsCount = sessionRequests.filter((r) => r.status === 'pending').length;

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
          pendingRequestsCount,
        },
      },
      upcomingClasses,
      allClasses,
      students: advanceStudents,
      sessionRequests,
    };
  }

  // =========================================================================
  // 2. HORARIO INTERACTIVO Y CREACIÓN DE CLASES EN `staff_classes`
  // =========================================================================
  async getCoachSchedule(coachUid: string, _weekStart?: string) {
    const coachDoc = await this.db.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    const snap = await cachedRead('col:staff_classes', TTL.live, () =>
      this.db.collection('staff_classes').get(),
    );
    const classes = snap.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as any) }))
      .filter(
        (c) =>
          c.status !== 'cancelled' &&
          (String(c.branchId) === String(branch.id) ||
            c.coachUid === coachUid ||
            String(c.branchName || '').toLowerCase() === branch.nombre.toLowerCase()),
      );

    return {
      branch,
      classes,
    };
  }

  async createClassAndNotify(body: {
    coachUid: string;
    type: string;
    title: string;
    date: string;
    startTime: string;
    durationMinutes: number;
    maxSpots: number;
    room?: string;
  }) {
    const coachDoc = await this.db.collection('users').doc(body.coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);
    const coachName = this.buildDisplayName(coachData, 'Coach FrameGym');

    const endTime = this.calculateEndTime(body.startTime, body.durationMinutes);

    const newClassPayload = {
      coachUid: body.coachUid,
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
      maxSpots: Number(body.maxSpots || 15),
      room: body.room || `Sala ${body.type}`,
      isPersonal: false,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };

    const docRef = await this.db.collection('staff_classes').add(newClassPayload);

    const notifiedCount = await this.notifyBranchUsersByEmail({
      branch,
      kind: 'new',
      classTitle: newClassPayload.title,
      coachName,
      date: body.date,
      timeRange: `${body.startTime} - ${endTime} (${body.durationMinutes} min)`,
      maxSpots: newClassPayload.maxSpots,
      message: '',
    });

    return {
      id: docRef.id,
      ...newClassPayload,
      notifiedUsersCount: notifiedCount,
    };
  }

  async cancelClassAndNotify(classId: string, coachUid: string, reason: string) {
    const classRef = this.db.collection('staff_classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) {
      throw new NotFoundException('La clase no existe');
    }

    const classData = classSnap.data() || {};
    const coachDoc = await this.db.collection('users').doc(coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);

    await classRef.delete();

    const notifiedCount = await this.notifyBranchUsersByEmail({
      branch,
      kind: 'cancelled',
      classTitle: classData.title || 'Clase Grupal',
      coachName: classData.coachName || this.buildDisplayName(coachData),
      date: classData.date,
      timeRange: `${classData.startTime} - ${classData.endTime || ''}`,
      maxSpots: classData.maxSpots || 15,
      message: reason || 'Fuerza mayor',
    });

    return {
      success: true,
      classId,
      notifiedUsersCount: notifiedCount,
    };
  }

  async updateClassAttendance(classId: string, attendedCount: number, absentStudents?: string[]) {
    const ref = this.db.collection('staff_classes').doc(classId);
    await ref.update({
      attendedCount: Number(attendedCount),
      ...(absentStudents ? { absentStudents } : {}),
      status: 'completed',
    });
    return { success: true };
  }

  async respondToPersonalSession(
    sessionId: string,
    body: {
      coachUid: string;
      studentUid?: string;
      studentName?: string;
      status: 'confirmed' | 'rescheduled' | 'cancelled' | 'rejected';
      date: string;
      startTime: string;
      durationMinutes?: number;
      notes?: string;
      coachComment?: string;
    },
  ) {
    const coachDoc = await this.db.collection('users').doc(body.coachUid).get();
    const coachData = coachDoc.exists ? coachDoc.data() || {} : {};
    const branch = await this.resolveBranchInfo(coachData);
    const coachName = this.buildDisplayName(coachData, 'Coach FrameGym');
    const duration = Number(body.durationMinutes || 60);
    const endTime = this.calculateEndTime(body.startTime, duration);

    if (body.status === 'confirmed' || body.status === 'rescheduled') {
      await this.db.collection('staff_classes').doc(sessionId).set(
        {
          coachUid: body.coachUid,
          coachName,
          studentUid: body.studentUid || '',
          studentName: body.studentName || 'Alumno Advance',
          branchId: branch.id,
          branchName: branch.nombre,
          branchLocation: branch.ubicacionCompleta,
          type: 'Personal',
          title: `Sesión 1 a 1 · ${body.studentName || 'Alumno Advance'}`,
          date: body.date,
          startTime: body.startTime,
          endTime,
          durationMinutes: duration,
          enrolledCount: 1,
          enrolledUsers: body.studentUid ? [body.studentUid] : [],
          maxSpots: 1,
          room: 'Zona Entrenamiento Personal',
          isPersonal: true,
          status: 'scheduled',
          notes: body.notes || '',
          coachComment: body.coachComment || '',
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
    }

    if (body.studentUid) {
      const docId = `${body.coachUid}_${body.studentUid}`;
      await this.db
        .collection('staff_chats')
        .doc(docId)
        .set(
          {
            coachUid: body.coachUid,
            studentUid: body.studentUid,
            branchId: branch.id,
            pendingSessionRequest: {
              id: sessionId,
              studentUid: body.studentUid,
              studentName: body.studentName || 'Alumno Advance',
              requestedDate: body.date,
              requestedTime: body.startTime,
              endTime,
              durationMinutes: duration,
              objective: body.notes || 'Sesión personalizada Plan Advance',
              coachComment: body.coachComment || '',
              status: body.status === 'cancelled' ? 'rejected' : body.status,
              respondedAt: new Date().toISOString(),
            },
          },
          { merge: true },
        );
    }

    return {
      success: true,
      sessionId,
      date: body.date,
      startTime: body.startTime,
      endTime,
      status: body.status,
    };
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
      const recipients = (await loadMemberContacts(this.db))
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
