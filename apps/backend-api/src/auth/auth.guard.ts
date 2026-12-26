// En: apps/backend-api/src/auth/auth.guard.ts

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import { FIREBASE_AUTH } from './auth.constants';
import { Auth } from 'firebase-admin/auth';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;

    if (!authorization) {
      throw new HttpException('Token de autorización no provisto.', HttpStatus.UNAUTHORIZED);
    }

    const token = authorization.split('Bearer ')[1];
    if (!token) {
      throw new HttpException('Formato de token inválido.', HttpStatus.UNAUTHORIZED);
    }

    try {
      // Verificar el token con Firebase Admin
      const decodedToken = await this.firebaseAuth.verifyIdToken(token);
      
      // Añadir el usuario decodificado a la request para usarlo en el controlador
      request.user = decodedToken;
      
      return true; // Si el token es válido, permite el acceso

    } catch (error) {
      console.error('Error de verificación de token:', error);
      throw new HttpException('Token inválido o expirado.', HttpStatus.FORBIDDEN);
    }
  }
}
