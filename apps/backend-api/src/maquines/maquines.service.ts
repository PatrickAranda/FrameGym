import {
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { Firestore, FieldValue } from 'firebase-admin/firestore';

export type MachineStatus = 'habilitada' | 'en_mantenimiento' | 'deshabilitada';

export type MachineSection =
  | 'Pecho'
  | 'Espalda'
  | 'Piernas'
  | 'Brazos'
  | 'Core'
  | 'Polea';

export interface MachinePayload {
  nombre: string;
  descripcion: string;
  estado: MachineStatus;
  seccion: MachineSection;
  sucursalId: string;
  imagenUrl: string;
  qrcode: string;
  reportesCount?: number;
}

@Injectable()
export class MaquinesService {
  constructor(
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
  ) {}

  private normalizeStatus(rawStatus?: string): MachineStatus {
    const s = String(rawStatus || '').toLowerCase().trim();
    if (s === 'en_mantenimiento' || s === 'mantenimiento') {
      return 'en_mantenimiento';
    }
    if (
      s === 'deshabilitada' ||
      s === 'desabilitada' ||
      s === 'fuera_de_servicio'
    ) {
      return 'deshabilitada';
    }
    return 'habilitada';
  }

  private normalizeSection(rawSection?: string): MachineSection {
    const sec = String(rawSection || '').toLowerCase().trim();
    if (sec.includes('pecho')) return 'Pecho';
    if (sec.includes('espalda')) return 'Espalda';
    if (sec.includes('pierna')) return 'Piernas';
    if (sec.includes('brazo')) return 'Brazos';
    if (sec.includes('core') || sec.includes('abdomen')) return 'Core';
    if (sec.includes('polea')) return 'Polea';
    return 'Pecho';
  }

  // Acepta cualquier URL de imagen o DataURL y normaliza enlaces de GitHub (/blob/) automáticamente
  private sanitizeImageUrl(rawUrl?: string): string {
    const clean = String(rawUrl || '').trim();
    if (!clean) return '';
    if (clean.includes('github.com') && clean.includes('/blob/')) {
      return clean
        .replace('https://github.com/', 'https://raw.githubusercontent.com/')
        .replace('http://github.com/', 'https://raw.githubusercontent.com/')
        .replace('/blob/', '/');
    }
    return clean;
  }

  // 1. Obtener todas las sucursales disponibles para el Spinner
  async getSucursales() {
    const snap = await this.firestore.collection('sucursales').get();
    if (snap.empty) {
      return [
        {
          id: '1',
          nombre: 'Frame Gym Independencia',
          comuna: 'Independencia',
          direccion: 'Av. Independencia 808',
        },
        {
          id: '2',
          nombre: 'Frame Gym Renca',
          comuna: 'Renca',
          direccion: 'Av. José Manuel Balmaceda 4168',
        },
        {
          id: '3',
          nombre: 'Frame Gym Batuco',
          comuna: 'Lampa',
          direccion: 'Garibaldi 474',
        },
      ];
    }

    return snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        nombre: d.Nombre || d.nombre || `Sucursal ${doc.id}`,
        comuna: d.Comuna || d.comuna || '',
        direccion: d.Dirección || d.Direccion || d.direccion || '',
      };
    });
  }

  // 2. Obtener máquinas filtradas por sucursalId (y limpiar campos antiguos piso, zona, x, y)
  async getMachinesBySucursal(sucursalId?: string) {
    const snap = await this.firestore.collection('machines').get();
    const list: any[] = [];

    for (const doc of snap.docs) {
      const raw = doc.data() || {};

      if (
        raw.piso !== undefined ||
        raw.zona !== undefined ||
        raw.x !== undefined ||
        raw.y !== undefined
      ) {
        await doc.ref.update({
          piso: FieldValue.delete(),
          zona: FieldValue.delete(),
          x: FieldValue.delete(),
          y: FieldValue.delete(),
          seccion: this.normalizeSection(raw.seccion || raw.zona),
          estado: this.normalizeStatus(raw.estado),
        });
      }

      const item = {
        id: doc.id,
        nombre: raw.nombre || 'Máquina sin nombre',
        descripcion: raw.descripcion || raw.descripccion || '',
        estado: this.normalizeStatus(raw.estado),
        seccion: this.normalizeSection(raw.seccion || raw.zona),
        sucursalId: String(raw.sucursalId || '1'),
        imagenUrl: this.sanitizeImageUrl(raw.imagenUrl || raw.imagenurl || ''),
        qrcode: String(raw.qrcode || raw.qrCode || ''),
        reportesCount: Number(raw.reportesCount ?? 0),
        createdAt: raw.createdAt || new Date().toISOString(),
      };

      if (!sucursalId || String(item.sucursalId) === String(sucursalId)) {
        list.push(item);
      }
    }

    return list.sort((a, b) =>
      String(a.nombre).localeCompare(String(b.nombre)),
    );
  }

  // 3. Crear una nueva máquina en la colección `machines` incluyendo `qrcode`
  async createMachine(body: MachinePayload) {
    if (!body.nombre?.trim()) {
      throw new BadRequestException('El nombre de la máquina es obligatorio.');
    }
    if (!body.sucursalId) {
      throw new BadRequestException('Debes seleccionar una sucursal.');
    }

    const newMachine = {
      nombre: body.nombre.trim(),
      descripcion: (body.descripcion || '').trim(),
      estado: this.normalizeStatus(body.estado),
      seccion: this.normalizeSection(body.seccion),
      sucursalId: String(body.sucursalId),
      imagenUrl: this.sanitizeImageUrl(body.imagenUrl),
      qrcode: (body.qrcode || '').trim(),
      reportesCount: Number(body.reportesCount ?? 0),
      createdAt: new Date().toISOString(),
    };

    const docRef = await this.firestore.collection('machines').add(newMachine);
    return {
      id: docRef.id,
      ...newMachine,
    };
  }

  // 4. Editar máquina existente y asegurar eliminación de campos antiguos
  async updateMachine(machineId: string, body: Partial<MachinePayload>) {
    const docRef = this.firestore.collection('machines').doc(machineId);
    const snap = await docRef.get();
    if (!snap.exists) {
      throw new NotFoundException('La máquina seleccionada no existe.');
    }

    const updateData: Record<string, any> = {
      piso: FieldValue.delete(),
      zona: FieldValue.delete(),
      x: FieldValue.delete(),
      y: FieldValue.delete(),
      descripccion: FieldValue.delete(),
      imagenurl: FieldValue.delete(),
    };

    if (body.nombre !== undefined) updateData.nombre = body.nombre.trim();
    if (body.descripcion !== undefined)
      updateData.descripcion = body.descripcion.trim();
    if (body.estado !== undefined)
      updateData.estado = this.normalizeStatus(body.estado);
    if (body.seccion !== undefined)
      updateData.seccion = this.normalizeSection(body.seccion);
    if (body.sucursalId !== undefined)
      updateData.sucursalId = String(body.sucursalId);
    if (body.imagenUrl !== undefined)
      updateData.imagenUrl = this.sanitizeImageUrl(body.imagenUrl);
    if (body.qrcode !== undefined) updateData.qrcode = body.qrcode.trim();
    if (body.reportesCount !== undefined)
      updateData.reportesCount = Number(body.reportesCount);

    await docRef.update(updateData);

    const updatedSnap = await docRef.get();
    const d = updatedSnap.data() || {};
    return {
      id: updatedSnap.id,
      nombre: d.nombre,
      descripcion: d.descripcion,
      estado: d.estado,
      seccion: d.seccion,
      sucursalId: d.sucursalId,
      imagenUrl: d.imagenUrl,
      qrcode: d.qrcode || '',
      reportesCount: Number(d.reportesCount ?? 0),
      createdAt: d.createdAt,
    };
  }

  // 5. Cambiar rápidamente el estado ("habilitada", "en_mantenimiento", "deshabilitada")
  async updateMachineStatus(machineId: string, estado: MachineStatus) {
    return this.updateMachine(machineId, { estado });
  }

  // 6. Eliminar máquina
  async deleteMachine(machineId: string) {
    const docRef = this.firestore.collection('machines').doc(machineId);
    const snap = await docRef.get();
    if (!snap.exists) {
      throw new NotFoundException('La máquina no existe.');
    }
    await docRef.delete();
    return { success: true, id: machineId };
  }
}