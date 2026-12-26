import { ForbiddenException, Injectable } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { cachedRead, TTL } from '../common/read-cache';
import { MaquinesService } from '../maquines/maquines.service';
import { StaffService } from '../staff/staff.service';
import {
  addDays,
  allowedSections,
  daysUntil,
  displayName,
  hasActivePlan,
  isoDay,
  OpsRole,
  resolveOpsRole,
  toDate,
} from './atlas-ops.helpers';

/**
 * Datos que Atlas necesita para responder en las vistas de admin y staff.
 *
 * Cuidado con la cuota de Firestore: aquí no hay polling. Solo se lee cuando
 * alguien le pregunta algo a Atlas, y solo las secciones que pide la
 * herramienta que eligió el modelo. Cada colección pasa por `cachedRead`,
 * compartiendo las claves `col:*` que ya usan staff y user, así que una
 * pregunta seguida de otra no vuelve a leer Firestore.
 */
@Injectable()
export class AtlasOpsService {
  private db = admin.firestore();

  constructor(
    private readonly maquinesService: MaquinesService,
    private readonly staffService: StaffService,
  ) {}

  // ---------------------------------------------------------------------
  // Lecturas con caché
  // ---------------------------------------------------------------------
  private users() {
    return cachedRead('col:users', TTL.live, () =>
      this.db.collection('users').get(),
    );
  }
  private branches() {
    return cachedRead('col:sucursales', TTL.catalog, () =>
      this.db.collection('sucursales').get(),
    );
  }
  private classes() {
    return cachedRead('col:staff_classes', TTL.live, () =>
      this.db.collection('staff_classes').get(),
    );
  }
  private supportTickets() {
    return cachedRead('col:soporte', TTL.metrics, () =>
      this.db.collection('soporte').get(),
    );
  }
  private machineReports() {
    return cachedRead('col:reportmachines', TTL.metrics, () =>
      this.db.collection('reportmachines').get(),
    );
  }
  private machines() {
    return cachedRead('atlas:machines', TTL.metrics, () =>
      this.maquinesService.getMachinesBySucursal(),
    );
  }
  private activeAnnouncements() {
    return cachedRead('atlas:anuncios-activos', TTL.metrics, () =>
      this.db.collection('anuncios').where('isActive', '==', true).get(),
    );
  }
  private coachDashboard(uid: string) {
    return cachedRead(`atlas:staff:${uid}`, TTL.metrics, () =>
      this.staffService.getCoachDashboardData(uid),
    );
  }

  /** El rol sale de `users` (no del cliente): staff no puede pedir datos de admin. */
  async resolveRole(uid: string): Promise<{ role: OpsRole; nombre: string }> {
    const snap = await this.users();
    const doc = snap.docs.find((d) => d.id === uid);
    const data = doc?.data() || {};
    const role = resolveOpsRole(data.role || data.rol);
    if (!role) {
      throw new ForbiddenException(
        'Atlas de operaciones es solo para admin y staff',
      );
    }
    return {
      role,
      nombre: displayName(data, role === 'admin' ? 'Administrador' : 'Coach'),
    };
  }

  async getContext(uid: string, rawSections?: string) {
    const { role, nombre } = await this.resolveRole(uid);
    const sections = allowedSections(role, rawSections);
    const data: Record<string, unknown> = {};

    for (const s of sections) {
      data[s] =
        role === 'admin'
          ? await this.adminSection(s)
          : await this.staffSection(uid, s);
    }

    return {
      role,
      nombre,
      generadoEn: new Date().toISOString(),
      sections: data,
    };
  }

  // ---------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------
  private async branchNames(): Promise<Record<string, string>> {
    const snap = await this.branches();
    const map: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const b = d.data();
      map[d.id] = b.Nombre || b.nombre || `Sucursal ${d.id}`;
    });
    return map;
  }

  private async members() {
    const [usersSnap, branchMap] = await Promise.all([
      this.users(),
      this.branchNames(),
    ]);
    const now = new Date();
    return usersSnap.docs
      .map((doc) => {
        const d = doc.data() || {};
        const role = String(d.role || d.rol || 'usuario').toLowerCase();
        if (resolveOpsRole(role)) return null;
        const branchId = String(d.sucursalId || d.sedeId || d.branchId || '');
        const venc =
          toDate(d.vencimiento) ||
          toDate(d.planExpiresAt) ||
          toDate(d.fechaVencimiento);
        const registro =
          toDate(d.FechaRegistro) ||
          toDate(d.fechaRegistro) ||
          toDate(d.createdAt);
        const planName =
          d.planName || d.membresia || d.plan || 'SIN PLAN ACTIVO';
        return {
          uid: doc.id,
          nombre: displayName(d),
          email: d.email || d.profile?.email || '',
          rut: d.rut || d.profile?.rut || '',
          plan: hasActivePlan(planName)
            ? String(planName).toUpperCase()
            : 'SIN PLAN ACTIVO',
          planActivo: hasActivePlan(planName),
          vencimiento: venc ? isoDay(venc) : null,
          diasParaVencer: venc ? daysUntil(venc, now) : null,
          sucursal:
            branchMap[branchId] || d.sucursalNombre || d.sede || 'Sin sucursal',
          inactivo:
            String(d.inactivo || '').toLowerCase() === 'on' ||
            String(d.deshabilitado || '').toLowerCase() === 'on',
          registro: registro ? isoDay(registro) : null,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }

  private async pendingTickets() {
    const snap = await this.supportTickets();
    return snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        const fecha = toDate(d.fechaCreacion) || toDate(d.createdAtIso);
        return {
          id: doc.id,
          tipo: d.tipo || 'Consulta',
          categoria: d.categoriaModulo || 'GENERAL',
          titulo: d.titulo || 'Sin título',
          descripcion: String(d.descripcion || '').slice(0, 180),
          usuario:
            d.userName || String(d.userEmail || '').split('@')[0] || 'Socio',
          fecha: fecha ? isoDay(fecha) : null,
          respondido: Boolean(d.respuesta),
          estado: d.estadoTicket || (d.respuesta ? 'RESUELTO' : 'PENDIENTE'),
        };
      })
      .filter((t) => !t.respondido)
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  }

  private async pendingMachineReports(branchId?: string) {
    const snap = await this.machineReports();
    return snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        const fecha = toDate(d.createdAt) || toDate(d.fecha);
        return {
          id: doc.id,
          maquina: d.maquina || 'Máquina',
          problema: d.tipoProblema || 'Falla general',
          descripcion: String(d.descripcion || '').slice(0, 160),
          sede: d.sede || '',
          sucursalId: String(d.sucursalId || ''),
          estado: String(d.estadoTicket || 'PENDIENTE').toUpperCase(),
          fecha: fecha ? isoDay(fecha) : null,
        };
      })
      .filter((r) => r.estado !== 'RESUELTO')
      .filter((r) => !branchId || r.sucursalId === String(branchId));
  }

  private async machineState(branchId?: string) {
    const [list, branchMap] = await Promise.all([
      this.machines(),
      this.branchNames(),
    ]);
    return (list as any[])
      .filter((m) => !branchId || String(m.sucursalId) === String(branchId))
      .map((m) => ({
        nombre: m.nombre,
        estado: m.estado,
        seccion: m.seccion,
        sucursal: branchMap[String(m.sucursalId)] || `Sucursal ${m.sucursalId}`,
        reportes: Number(m.reportesCount || 0),
      }));
  }

  private async classWindow() {
    const snap = await this.classes();
    const today = isoDay(new Date());
    const in7 = isoDay(addDays(new Date(), 7));
    const ago14 = isoDay(addDays(new Date(), -14));
    const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    const proximas = all
      .filter(
        (c) => c.status !== 'cancelled' && c.date >= today && c.date <= in7,
      )
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
      )
      .map((c) => ({
        titulo: c.title || c.type || 'Clase',
        fecha: c.date,
        hora: c.startTime || '',
        coach: c.coachName || '',
        sucursal: c.branchName || '',
        inscritos: Number(c.enrolledCount ?? 0),
        cupos: Number(c.maxSpots ?? 15),
      }));
    const completadas = all
      .filter((c) => c.status === 'completed' && c.date >= ago14)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((c) => ({
        titulo: c.title || c.type || 'Clase',
        fecha: c.date,
        coach: c.coachName || '',
        sucursal: c.branchName || '',
        asistieron: Number(c.attendedCount ?? 0),
        inscritos: Number(c.enrolledCount ?? 0),
      }));
    const canceladas = all.filter(
      (c) => c.status === 'cancelled' && c.date >= ago14,
    ).length;
    return {
      hoy: today,
      proximas,
      completadas,
      canceladasUltimos14: canceladas,
    };
  }

  private async adminSection(section: string): Promise<unknown> {
    switch (section) {
      case 'socios':
        return this.members();
      case 'vencimientos': {
        const list = await this.members();
        return list
          .filter((m) => m.planActivo && m.diasParaVencer !== null)
          .filter(
            (m) =>
              (m.diasParaVencer as number) >= -14 &&
              (m.diasParaVencer as number) <= 30,
          )
          .sort(
            (a, b) =>
              (a.diasParaVencer as number) - (b.diasParaVencer as number),
          );
      }
      case 'maquinas': {
        const [maquinas, reportes] = await Promise.all([
          this.machineState(),
          this.pendingMachineReports(),
        ]);
        return { maquinas, reportesPendientes: reportes };
      }
      case 'soporte':
        return this.pendingTickets();
      case 'clases':
        return this.classWindow();
      case 'anuncios': {
        const snap = await this.activeAnnouncements();
        return snap.docs.map((d) => {
          const a = d.data() || {};
          return {
            titulo: a.title || '',
            tipo: a.type || 'Informativo',
            creado: a.createdAt || null,
          };
        });
      }
      case 'resumen':
      default: {
        const [members, tickets, reports, machines, classes] =
          await Promise.all([
            this.members(),
            this.pendingTickets(),
            this.pendingMachineReports(),
            this.machineState(),
            this.classWindow(),
          ]);
        const weekAgo = isoDay(addDays(new Date(), -7));
        const activos = members.filter((m) => m.planActivo);
        return {
          socios: members.length,
          sociosConPlan: activos.length,
          nuevosUltimos7: members.filter(
            (m) => m.registro && m.registro >= weekAgo,
          ).length,
          vencenEn7: activos.filter(
            (m) =>
              m.diasParaVencer !== null &&
              m.diasParaVencer >= 0 &&
              m.diasParaVencer <= 7,
          ).length,
          vencidosUltimos7: activos.filter(
            (m) =>
              m.diasParaVencer !== null &&
              m.diasParaVencer < 0 &&
              m.diasParaVencer >= -7,
          ).length,
          cuentasInactivas: members.filter((m) => m.inactivo).length,
          ticketsSoportePendientes: tickets.length,
          reportesMaquinaPendientes: reports.length,
          maquinasEnMantenimiento: machines.filter(
            (m) => m.estado === 'en_mantenimiento',
          ).length,
          maquinasDeshabilitadas: machines.filter(
            (m) => m.estado === 'deshabilitada',
          ).length,
          maquinasTotales: machines.length,
          clasesHoy: classes.proximas.filter((c) => c.fecha === classes.hoy)
            .length,
          clasesProximos7: classes.proximas.length,
        };
      }
    }
  }

  // ---------------------------------------------------------------------
  // Staff: solo su sucursal y sus clases
  // ---------------------------------------------------------------------
  private async staffSection(uid: string, section: string): Promise<unknown> {
    const dash: any = await this.coachDashboard(uid);
    const coach = dash.coach || {};
    const today = isoDay(new Date());
    const in7 = isoDay(addDays(new Date(), 7));

    switch (section) {
      case 'agenda':
        return (dash.upcomingClasses || [])
          .filter((c: any) => c.date <= in7)
          .map((c: any) => ({
            titulo: c.title,
            tipo: c.sessionKind,
            fecha: c.date,
            hora: `${c.startTime}–${c.endTime}`,
            sala: c.room,
            inscritos: c.enrolledCount,
            cupos: c.maxSpots,
            disponibles: c.availableSpots,
          }));
      case 'asistencia':
        return (dash.allClasses || [])
          .filter((c: any) => c.status === 'completed' || c.date < today)
          .slice(-10)
          .reverse()
          .map((c: any) => ({
            titulo: c.title || c.type || 'Clase',
            fecha: c.date,
            asistieron: Number(c.attendedCount ?? 0),
            inscritos: Number(c.enrolledCount ?? 0),
            ausentes: Array.isArray(c.absentStudents)
              ? c.absentStudents.length
              : 0,
            registrada: c.status === 'completed',
          }));
      case 'alumnos':
        return (dash.students || []).map((s: any) => ({
          nombre: s.nombre,
          email: s.email,
          plan: s.planName,
          vencimiento: s.vencimiento || null,
          objetivo: s.objetivo,
          peso: s.peso,
        }));
      case 'solicitudes':
        return (dash.sessionRequests || [])
          .filter((r: any) => r.status === 'pending')
          .map((r: any) => ({
            alumno: r.studentName || r.studentUid || 'Alumno',
            fecha: r.requestedDate || r.date || null,
            hora: r.requestedTime || r.startTime || null,
            objetivo: r.objective || r.notes || '',
          }));
      case 'maquinas': {
        const [maquinas, reportes] = await Promise.all([
          this.machineState(coach.branchId),
          this.pendingMachineReports(coach.branchId),
        ]);
        return { maquinas, reportesPendientes: reportes };
      }
      case 'resumen':
      default:
        return {
          coach: coach.nombreCompleto,
          sucursal: coach.branchName,
          ubicacion: coach.branchLocation,
          clasesHoy: dash.kpis?.todayAgenda?.classesCount ?? 0,
          inscritosHoy: dash.kpis?.todayAgenda?.totalEnrolled ?? 0,
          ultimaClase: dash.kpis?.previousClass ?? null,
          alumnosAdvance: dash.kpis?.assignedStudents?.totalActive ?? 0,
          sociosSucursal: dash.kpis?.assignedStudents?.branchTotalUsers ?? 0,
          solicitudesPendientes:
            dash.kpis?.assignedStudents?.pendingRequestsCount ?? 0,
        };
    }
  }
}
