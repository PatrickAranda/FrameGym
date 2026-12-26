import 'multer';
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { v2 as cloudinary } from 'cloudinary';

export interface MaquinaMapa {
  id: string;
  sucursalId: string;
  nombre: string;
  zona: string;
  piso: number;
  estado: 'operativa' | 'mantenimiento' | 'fuera_de_servicio';
  descripcion: string;
  imagenUrl?: string;
  x: number;
  y: number;
  reportesCount?: number;
}

@Injectable()
export class SucursalesService {
  private db = admin.firestore();

  private uploadToCloudinary(file: Express.Multer.File, folder: string): Promise<string> {
    return new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream({ folder }, (error, result) => {
        if (error) return reject(error);
        resolve(result?.secure_url || '');
      }).end(file.buffer);
    });
  }

  async getAllSucursales() {
    const sucursalesSnap = await this.db.collection('sucursales').get();
    const machinesSnap = await this.db.collection('machines').get();

    const allMachines = machinesSnap.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as MaquinaMapa[];

    return sucursalesSnap.docs.map(doc => {
      const data = doc.data();
      const sucursalId = doc.id;
      const maquinasSucursal = allMachines.filter(m => m.sucursalId === sucursalId);

      return {
        id: sucursalId,
        Nombre: data.Nombre || `Sucursal ${sucursalId}`,
        Comuna: data.Comuna || '',
        Dirección: data.Dirección || '',
        Puntuación: data.Puntuación || '',
        mapaUrl: data.mapaUrl || '',
        maquinas: maquinasSucursal,
      };
    });
  }

  async uploadMapa(sucursalId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Debes adjuntar una imagen');
    const imageUrl = await this.uploadToCloudinary(file, 'framegym_mapas');
    await this.db.collection('sucursales').doc(sucursalId).set({ mapaUrl: imageUrl, updatedAt: new Date() }, { merge: true });
    return { success: true, mapaUrl: imageUrl };
  }

  async addMaquina(sucursalId: string, body: any, file?: Express.Multer.File) {
    let imagenUrl = body.imagenUrl || '';
    if (file) {
      imagenUrl = await this.uploadToCloudinary(file, 'framegym_maquinas');
    }

    const nuevaMaquina = {
      sucursalId,
      nombre: body.nombre,
      zona: body.zona || 'General',
      piso: Number(body.piso || 1),
      estado: body.estado || 'operativa',
      descripcion: body.descripcion || '',
      imagenUrl,
      x: Number(body.x),
      y: Number(body.y),
      reportesCount: 0,
      createdAt: new Date(),
    };

    const docRef = await this.db.collection('machines').add(nuevaMaquina);
    return { id: docRef.id, ...nuevaMaquina };
  }

  async updateMaquina(sucursalId: string, maquinaId: string, body: any, file?: Express.Multer.File) {
    const docRef = this.db.collection('machines').doc(maquinaId);
    const doc = await docRef.get();
    if (!doc.exists) throw new NotFoundException('Máquina no encontrada');

    let imagenUrl = doc.data()?.imagenUrl;
    if (file) {
      imagenUrl = await this.uploadToCloudinary(file, 'framegym_maquinas');
    }

    const updateData: any = {
      nombre: body.nombre ?? doc.data()?.nombre,
      zona: body.zona ?? doc.data()?.zona,
      piso: body.piso !== undefined ? Number(body.piso) : doc.data()?.piso,
      estado: body.estado ?? doc.data()?.estado,
      descripcion: body.descripcion ?? doc.data()?.descripcion,
      x: body.x !== undefined ? Number(body.x) : doc.data()?.x,
      y: body.y !== undefined ? Number(body.y) : doc.data()?.y,
      imagenUrl,
    };

    await docRef.update(updateData);
    return { id: maquinaId, ...doc.data(), ...updateData };
  }

  async deleteMaquina(sucursalId: string, maquinaId: string) {
    await this.db.collection('machines').doc(maquinaId).delete();
    return { success: true };
  }

  async reportarAveria(sucursalId: string, maquinaId: string, body: { userId: string, comentario: string }) {
    const maqRef = this.db.collection('machines').doc(maquinaId);
    const maqDoc = await maqRef.get();
    if (!maqDoc.exists) throw new NotFoundException('Máquina no encontrada');

    const maqData = maqDoc.data();
    if (maqData?.estado === 'mantenimiento' || maqData?.estado === 'fuera_de_servicio') {
      throw new BadRequestException('Esta máquina ya se encuentra en mantenimiento o fuera de servicio.');
    }

    const ticketCode = `TCK-${Math.floor(100000 + Math.random() * 900000)}`;

    await this.db.collection('reportmachines').add({
      ticketCode,
      sucursalId,
      maquinaId,
      nombreMaquina: maqData?.nombre || 'Máquina',
      userId: body.userId || 'anonimo',
      comentario: body.comentario || 'Reporte de avería',
      estadoTicket: 'pendiente',
      createdAt: new Date(),
    });

    const reportesCount = (maqData?.reportesCount || 0) + 1;
    await maqRef.update({ reportesCount });

    return { success: true, message: 'Ticket generado con éxito', ticketCode };
  }

  async getReportesAdmin() {
    const snapshot = await this.db.collection('reportmachines').orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  async updateReporteStatus(reportId: string, estadoTicket: string) {
    const reportRef = this.db.collection('reportmachines').doc(reportId);
    const reportDoc = await reportRef.get();
    
    if (!reportDoc.exists) throw new NotFoundException('Reporte no encontrado');

    const reportData = reportDoc.data();
    await reportRef.update({ estadoTicket });

    if (estadoTicket === 'resuelto' && reportData?.maquinaId) {
      const maqRef = this.db.collection('machines').doc(reportData.maquinaId);
      await maqRef.update({ reportesCount: 0 });
    }

    return { success: true };
  }
}