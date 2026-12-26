import { Injectable, InternalServerErrorException } from '@nestjs/common';
import * as admin from 'firebase-admin';
// 👇 ESTA ES LA LÍNEA QUE TE FALTABA
import { CreateExerciseDto } from './dto/create-exercise.dto'; 
import { cachedRead, TTL } from '../common/read-cache';

export interface Exercise {
  id?: string;
  nombre: string;
  descripcion: string;
  grupoMuscular: string;
  equipamiento: string;
  mediaUrl: string;
}

@Injectable()
export class WikiMuscleService {
  // Asegúrate que este nombre coincida EXACTAMENTE con tu colección en Firebase
  private collectionName = 'atlasmuscular';

  // 1. Crear ejercicio (Corregido para devolver objeto JSON)
  async create(exercise: CreateExerciseDto) {
    try {
      const docRef = await admin.firestore().collection(this.collectionName).add(exercise);
      
      // Devolvemos un objeto JSON para que el frontend no se rompa
      return { 
        status: 'success', 
        message: 'Ejercicio guardado correctamente',
        id: docRef.id 
      };
    } catch (error) {
      throw new InternalServerErrorException('Error al crear el ejercicio');
    }
  }

  // 2. Obtener todos (para el admin)
  async findAll(): Promise<Exercise[]> {
    const snapshot = await cachedRead('col:atlasmuscular', TTL.catalog, () =>
      admin.firestore().collection(this.collectionName).get(),
    );
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exercise));
  }

  // 3. Obtener por grupo (para el usuario)
  async findByGroup(group: string): Promise<Exercise[]> {
    const snapshot = await admin.firestore()
      .collection(this.collectionName)
      .where('grupoMuscular', '==', group)
      .get();
    
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exercise));
  }

  // 4. Actualizar
  async update(id: string, data: Partial<Exercise>): Promise<void> {
    await admin.firestore().collection(this.collectionName).doc(id).update(data);
  }

  // 5. Eliminar
  async delete(id: string): Promise<void> {
    await admin.firestore().collection(this.collectionName).doc(id).delete();
  }
}