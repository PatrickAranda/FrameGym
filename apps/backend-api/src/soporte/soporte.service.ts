import {
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { Firestore, Timestamp } from 'firebase-admin/firestore';
import type { CreateTicketDto } from './dto/create-ticket.dto';
import { MailService } from '../mail/mail.service';
import {
  supportTicketAnsweredEmail,
  supportTicketCreatedEmail,
} from '../mail/mail-templates';

@Injectable()
export class SoporteService {
  private collectionName = 'soporte';
  private machineReportsCollection = 'reportmachines';

  constructor(
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
    private readonly mail: MailService,
  ) {}

  private parseFirestoreDate(rawDate: any): string {
    if (!rawDate) return new Date().toISOString();
    if (typeof rawDate?.toDate === 'function') {
      return rawDate.toDate().toISOString();
    }
    if (typeof rawDate === 'string') {
      return rawDate;
    }
    return new Date().toISOString();
  }

  // =========================================================================
  // 1. SECCIÓN DE SOPORTE GENERAL (COLECCIÓN `soporte`)
  // =========================================================================
  async create(uid: string, email: string, createTicketDto: CreateTicketDto) {
    try {
      const docRef = this.firestore.collection(this.collectionName).doc();

      const nuevoTicket = {
        uid,
        userEmail: email,
        ...createTicketDto,
        fechaCreacion: Timestamp.now(),
        respuesta: null,
        fechaRespuesta: null,
      };

      await docRef.set(nuevoTicket);

      if (email) {
        this.mail
          .trySend(
            supportTicketCreatedEmail({
              ticketId: docRef.id,
              asunto: createTicketDto.titulo || 'Solicitud de soporte',
              categoria: createTicketDto.tipo,
              mensaje: createTicketDto.descripcion,
            }),
            { to: email },
          )
          .catch(() => undefined);
      }

      return { id: docRef.id, message: 'Ticket creado exitosamente' };
    } catch (error) {
      console.error('Error creando ticket:', error);
      throw new InternalServerErrorException('Error al crear el ticket');
    }
  }

  async findAllByUser(uid: string) {
    try {
      const snapshot = await this.firestore
        .collection(this.collectionName)
        .where('uid', '==', uid)
        .get();

      if (snapshot.empty) {
        return [];
      }

      const tickets = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          fechaCreacion: this.parseFirestoreDate(data.fechaCreacion),
          fechaRespuesta: data.fechaRespuesta
            ? this.parseFirestoreDate(data.fechaRespuesta)
            : null,
        };
      });

      return tickets.sort(
        (a, b) =>
          new Date(b.fechaCreacion).getTime() -
          new Date(a.fechaCreacion).getTime(),
      );
    } catch (error: any) {
      console.error('Error en findAllByUser:', error);
      throw new InternalServerErrorException(
        `Error Firestore: ${error.message}`,
      );
    }
  }

  async findAll() {
    try {
      const snapshot = await this.firestore
        .collection(this.collectionName)
        .get();

      const list = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          fechaCreacion: this.parseFirestoreDate(data.fechaCreacion),
          fechaRespuesta: data.fechaRespuesta
            ? this.parseFirestoreDate(data.fechaRespuesta)
            : null,
        };
      });

      return list.sort(
        (a, b) =>
          new Date(b.fechaCreacion).getTime() -
          new Date(a.fechaCreacion).getTime(),
      );
    } catch (error) {
      throw new InternalServerErrorException('Error al obtener reportes');
    }
  }

  async respondTicket(ticketId: string, respuesta: string) {
    const ticketRef = this.firestore
      .collection(this.collectionName)
      .doc(ticketId);

    const doc = await ticketRef.get();
    if (!doc.exists) {
      throw new NotFoundException('Ticket no encontrado');
    }

    try {
      await ticketRef.update({
        respuesta,
        fechaRespuesta: Timestamp.now(),
      });
    } catch (error) {
      throw new InternalServerErrorException('Error al guardar la respuesta');
    }

    // El ticket ya se leyó arriba: el aviso por correo no suma lecturas.
    const ticket = doc.data() || {};
    if (ticket.userEmail) {
      this.mail
        .trySend(
          supportTicketAnsweredEmail({
            ticketId,
            asunto: ticket.titulo || 'Solicitud de soporte',
            respuesta,
          }),
          { to: ticket.userEmail },
        )
        .catch(() => undefined);
    }

    return { message: 'Respuesta enviada correctamente' };
  }

  // =========================================================================
  // 2. SECCIÓN DE REPORTES DE MÁQUINAS (COLECCIÓN `reportmachines`)
  // =========================================================================
  async findAllMachineReports() {
    try {
      const snapshot = await this.firestore
        .collection(this.machineReportsCollection)
        .get();

      if (snapshot.empty) {
        return [];
      }

      const reports = snapshot.docs.map((doc) => {
        const d = doc.data() || {};
        return {
          docId: doc.id,
          id: d.id || doc.id,
          createdAt: this.parseFirestoreDate(d.createdAt),
          fecha: d.fecha || '',
          descripcion: d.descripcion || '',
          estadoTicket: d.estadoTicket || 'PENDIENTE',
          fotoUrl: d.fotoUrl || '',
          maquina: d.maquina || 'Máquina',
          maquinaId: d.maquinaId || '',
          qrcode: d.qrcode || '',
          sede: d.sede || '',
          sucursalId: String(d.sucursalId || ''),
          tipoProblema: d.tipoProblema || 'Falla general',
          userEmail: d.userEmail || '',
          userId: d.userId || '',
          userName: d.userName || 'Atleta FrameGym',
          respuestaAdmin: d.respuestaAdmin || null,
        };
      });

      return reports.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      console.error('Error obteniendo reportmachines:', error);
      throw new InternalServerErrorException(
        'Error al obtener los reportes de máquinas',
      );
    }
  }

  async updateMachineReport(
    reportDocId: string,
    body: {
      estadoTicket?: string;
      respuestaAdmin?: string | null;
      maquinaId?: string;
      nuevoEstadoMaquina?: string;
    },
  ) {
    let docRef = this.firestore
      .collection(this.machineReportsCollection)
      .doc(reportDocId);
    let snap = await docRef.get();

    if (!snap.exists) {
      const querySnap = await this.firestore
        .collection(this.machineReportsCollection)
        .where('id', '==', reportDocId)
        .limit(1)
        .get();

      if (querySnap.empty) {
        throw new NotFoundException('Reporte de máquina no encontrado');
      }
      docRef = querySnap.docs[0].ref;
      snap = querySnap.docs[0];
    }

    const prevData = snap.data() || {};
    const prevStatus = String(prevData.estadoTicket || 'PENDIENTE').toUpperCase();
    const nextStatus = String(
      body.estadoTicket ?? prevData.estadoTicket ?? 'PENDIENTE',
    ).toUpperCase();

    const updatePayload: Record<string, any> = {
      updatedAt: Timestamp.now(),
    };

    if (body.estadoTicket !== undefined) {
      updatePayload.estadoTicket = body.estadoTicket;
    }
    if (body.respuestaAdmin !== undefined) {
      updatePayload.respuestaAdmin = body.respuestaAdmin;
    }

    await docRef.update(updatePayload);

    // Actualizar la máquina en la colección `machines` (descontar -1 en reportesCount si pasa a RESUELTO y/o cambiar su estado)
    const targetMachineId = body.maquinaId || prevData.maquinaId;
    if (targetMachineId) {
      const machineRef = this.firestore
        .collection('machines')
        .doc(String(targetMachineId));
      const machineSnap = await machineRef.get();

      if (machineSnap.exists) {
        const machineData = machineSnap.data() || {};
        const machineUpdate: Record<string, any> = {};

        // Si el reporte acaba de pasar a RESUELTO (y antes no estaba resuelto), descontamos -1 de reportesCount sin bajar de 0
        if (nextStatus === 'RESUELTO' && prevStatus !== 'RESUELTO') {
          const currentCount = Number(machineData.reportesCount ?? 0);
          machineUpdate.reportesCount = Math.max(0, currentCount - 1);
        }

        // Si el admin eligió cambiar el estado operativo de la máquina
        if (body.nuevoEstadoMaquina) {
          machineUpdate.estado = body.nuevoEstadoMaquina;
        }

        if (Object.keys(machineUpdate).length > 0) {
          await machineRef.update(machineUpdate);
        }
      }
    }

    return {
      success: true,
      message: 'Reporte de máquina actualizado correctamente',
    };
  }
}