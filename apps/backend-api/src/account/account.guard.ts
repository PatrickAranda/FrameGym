import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Auth } from 'firebase-admin/auth';
import { FIREBASE_AUTH } from '../auth/auth.constants';

/**
 * Guard estricto para Mi Cuenta: además de validar el ID token, comprueba que
 * no haya sido revocado (cambio de contraseña/correo cierra todas las sesiones).
 */
@Injectable()
export class AccountAuthGuard implements CanActivate {
  constructor(@Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = String(req.headers?.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new UnauthorizedException('Sesión no válida.');
    try {
      req.user = await this.firebaseAuth.verifyIdToken(token, true);
      return true;
    } catch {
      throw new UnauthorizedException(
        'Tu sesión expiró. Inicia sesión nuevamente.',
      );
    }
  }
}
