import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class AdminGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user; // Esto viene de tu AuthGuard normal (el que verifica el token)

    if (!user || !user.uid) {
      throw new ForbiddenException('Usuario no autenticado');
    }

    // 1. Buscamos el documento del usuario en la colección 'users'
    // ASUNCIÓN: El ID del documento (gM2do...) es el mismo que el UID de autenticación.
    const userDocRef = admin.firestore().collection('users').doc(user.uid);
    const snapshot = await userDocRef.get();

    if (!snapshot.exists) {
      throw new ForbiddenException('Usuario no encontrado en base de datos');
    }

    const userData = snapshot.data();

    // 2. Verificamos que el campo "role" sea exactamente "admin"
    // Tal cual aparece en tu captura de pantalla
    if (userData?.role === 'admin') {
      return true;
    }

    throw new ForbiddenException('Acceso denegado: Se requieren permisos de Administrador');
  }
}