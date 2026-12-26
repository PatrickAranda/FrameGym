import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { CreateNutritionPlanDto } from './dto/create-nutrition-plan.dto';
import { MailService } from '../mail/mail.service';
import { recipesPdfEmail } from '../mail/mail-templates';

const PDFDocument = require('pdfkit');

export interface SendPdfDto {
  email: string;
  customTitle?: string;
  recipes: {
    id: string;
    title: string;
    description: string;
    instructions?: string;
    duration?: string;
    difficulty?: string;
    totalCalories: number;
    macros?: {
      protein: number;
      carbs: number;
      fats: number;
    };
  }[];
}

@Injectable()
export class NutritionService {
  private collectionRef = admin.firestore().collection('nutritional_plans');

  constructor(private readonly mail: MailService) {}

  async create(createDto: CreateNutritionPlanDto) {
    try {
      const docRef = await this.collectionRef.add({
        ...createDto,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
      return { id: docRef.id, ...createDto };
    } catch (error) {
      throw new InternalServerErrorException('Error al guardar el plan nutricional');
    }
  }

  async findAll() {
    const snapshot = await this.collectionRef.where('isActive', '==', true).get();
    if (snapshot.empty) return [];
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  async findOne(id: string) {
    const doc = await this.collectionRef.doc(id).get();
    if (!doc.exists) throw new NotFoundException('Plan nutricional no encontrado');
    return { id: doc.id, ...doc.data() };
  }

  async update(id: string, updateData: any) {
    const docRef = this.collectionRef.doc(id);
    const doc = await docRef.get();
    if (!doc.exists) throw new NotFoundException('No se puede editar: Plan no existe');
    
    await docRef.update(updateData);
    return { id, ...updateData };
  }

  async remove(id: string) {
    await this.collectionRef.doc(id).delete();
    return { message: 'Plan eliminado correctamente de la base de datos' };
  }

  async generateAndSendPdf(data: SendPdfDto): Promise<{ message: string }> {
    const { email, customTitle, recipes } = data;

    if (!this.mail.isConfigured()) {
      throw new ServiceUnavailableException(
        'El envío de correos no está configurado en el servidor.',
      );
    }

    try {
      const pdfBuffer: Buffer = await new Promise((resolve, reject) => {
        const doc = new PDFDocument({ margin: 50 });
        const buffers: Buffer[] = [];

        doc.on('data', (chunk: Buffer) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err: any) => reject(err));

        doc
          .fontSize(22)
          .fillColor('#131f5e')
          .text('FRAMEGYM - WIKIMUSCLE NUTRITION', { align: 'center' });
        doc
          .fontSize(15)
          .fillColor('#555555')
          .text(customTitle || 'Mi Preparación Personalizada', { align: 'center' });
        doc.moveDown(2);

        recipes.forEach((plan, index) => {
          doc
            .fontSize(15)
            .fillColor('#050a18')
            .text(`${index + 1}. ${plan.title}`, { underline: true });

          doc
            .fontSize(10)
            .fillColor('#666666')
            .text(
              `Tiempo: ${plan.duration || 'N/A'} | Dificultad: ${plan.difficulty || 'Fácil'} | Calorías: ${plan.totalCalories} kcal (P: ${plan.macros?.protein || 0}g, C: ${plan.macros?.carbs || 0}g, F: ${plan.macros?.fats || 0}g)`
            );
          doc.moveDown(0.5);

          doc.fontSize(11).fillColor('#131f5e').text('Ingredientes:');
          doc.fontSize(10).fillColor('#000000').text(plan.description || '');
          doc.moveDown(0.5);

          if (plan.instructions) {
            doc.fontSize(11).fillColor('#131f5e').text('Preparación:');
            doc.fontSize(10).fillColor('#000000').text(plan.instructions);
          }

          doc.moveDown(1.5);
        });

        doc.end();
      });

      await this.mail.send(
        recipesPdfEmail({
          title: customTitle || 'Plan Nutricional WikiMuscle',
          recipes,
          pdfBuffer,
        }),
        { to: email },
      );

      return { message: 'PDF generado y enviado correctamente al correo.' };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      console.error('Error al generar el PDF:', error);
      throw new InternalServerErrorException('No se pudo enviar el PDF por correo.');
    }
  }
}