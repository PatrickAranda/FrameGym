import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { MailService } from '../mail/mail.service';
import { announcementEmail } from '../mail/mail-templates';
import { loadMemberContacts } from '../mail/recipients';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/create-announcement.dto';

@Injectable()
export class AnunciosService {
  private db = admin.firestore();
  private collectionRef = this.db.collection('anuncios');
  private usersRef = this.db.collection('users');

  constructor(private readonly mail: MailService) {}

  // 1. CREATE
  async create(createDto: CreateAnnouncementDto) {
    try {
      const nuevoAnuncio = {
        type: createDto.type || 'Informativo',
        title: createDto.title,
        content: createDto.content,
        imageUrl: createDto.imageUrl || null,
        isActive: createDto.isActive ?? true,
        createdAt: new Date().toISOString(),
      };

      const docRef = await this.collectionRef.add(nuevoAnuncio);

      if (nuevoAnuncio.isActive) {
        this.enviarAnuncioPorCorreo(nuevoAnuncio).catch((err) =>
          console.error('Error enviando correos de anuncio:', err),
        );
      }

      return { ...nuevoAnuncio, id: docRef.id };
    } catch (error) {
      console.error(error);
      throw new InternalServerErrorException('Error al crear el anuncio');
    }
  }

  // 2. READ (Solo activos para Dashboard de Usuarios)
  async findAllActive() {
    try {
      const snapshot = await this.collectionRef.where('isActive', '==', true).get();
      if (snapshot.empty) return [];
      return snapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
    } catch (error) {
      throw new InternalServerErrorException('Error al obtener los anuncios activos');
    }
  }

  // 3. READ ALL (Todos para la tabla CRUD del Administrador)
  async findAll() {
    try {
      const snapshot = await this.collectionRef.orderBy('createdAt', 'desc').get();
      if (snapshot.empty) return [];
      return snapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
    } catch (error) {
      // Fallback por si algún documento antiguo no tiene createdAt
      const snapshot = await this.collectionRef.get();
      return snapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
    }
  }

  // 4. UPDATE (Editar campos o activar/ocultar anuncio)
  async update(id: string, updateDto: UpdateAnnouncementDto) {
    try {
      const docRef = this.collectionRef.doc(id);
      const docSnap = await docRef.get();

      if (!docSnap.exists) {
        throw new NotFoundException('El anuncio no existe');
      }

      const datosActualizados: Record<string, any> = {
        updatedAt: new Date().toISOString(),
      };

      if (updateDto.type !== undefined) datosActualizados.type = updateDto.type;
      if (updateDto.title !== undefined) datosActualizados.title = updateDto.title;
      if (updateDto.content !== undefined) datosActualizados.content = updateDto.content;
      if (updateDto.imageUrl !== undefined) datosActualizados.imageUrl = updateDto.imageUrl;
      if (updateDto.isActive !== undefined) datosActualizados.isActive = updateDto.isActive;

      await docRef.update(datosActualizados);
      const updatedDoc = await docRef.get();

      return { ...updatedDoc.data(), id: updatedDoc.id };
    } catch (error) {
      console.error(error);
      throw new InternalServerErrorException('Error al actualizar el anuncio');
    }
  }

  // 5. DELETE
  async remove(id: string) {
    try {
      await this.collectionRef.doc(id).delete();
      return { deleted: true, id };
    } catch (error) {
      throw new InternalServerErrorException('Error al eliminar el anuncio');
    }
  }

  // --- AUXILIAR: ENVÍO DE CORREO (plantilla estándar FrameGym) ---
  private async enviarAnuncioPorCorreo(anuncio: {
    type: string;
    title: string;
    content: string;
    imageUrl: string | null;
  }) {
    if (!this.mail.isConfigured()) return;

    const destinatarios = (await loadMemberContacts(this.db)).map((c) => c.email);

    if (destinatarios.length === 0) return;
    await this.mail.send(announcementEmail(anuncio), { bcc: destinatarios });
  }
}
