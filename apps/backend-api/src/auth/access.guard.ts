import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Auth, DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from './auth.constants';
import {
  AccessRole,
  IS_PUBLIC_KEY,
  OWNER_KEY,
  OwnerSource,
  ROLES_KEY,
} from './access.decorators';

type AccessRequest = {
  headers: Record<string, string | string[] | undefined>;
  params?: Record<string, unknown>;
  body?: Record<string, unknown>;
  user?: DecodedIdToken;
};

const STAFF_ROLES = ['staff', 'coach', 'entrenador'];

export function normalizeRole(raw: unknown): AccessRole | null {
  const role = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
  if (role === 'admin') return 'admin';
  return STAFF_ROLES.includes(role) ? 'staff' : null;
}

/**
 * Control de acceso global: toda ruta exige sesión salvo que lleve `@Public()`.
 * Así, una ruta nueva sin decorador queda cerrada en vez de abierta.
 *
 * `@OwnerBody` no sirve en rutas multipart: el cuerpo se lee después de los
 * guards. En ese caso el controlador debe tomar el uid desde `req.user`.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth,
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.meta<boolean>(IS_PUBLIC_KEY, context)) return true;

    const req = context.switchToHttp().getRequest<AccessRequest>();
    const user = await this.authenticate(req);
    req.user = user;

    const roles = this.meta<AccessRole[]>(ROLES_KEY, context);
    if (roles?.length) {
      const role = await this.roleOf(user.uid);
      if (!role || !roles.includes(role)) {
        throw new ForbiddenException('No tienes permisos para esta acción.');
      }
    }

    const owner = this.meta<OwnerSource>(OWNER_KEY, context);
    if (owner && req[owner.in]?.[owner.field] !== user.uid) {
      if ((await this.roleOf(user.uid)) !== 'admin') {
        throw new ForbiddenException(
          'Solo puedes acceder a tus propios datos.',
        );
      }
    }
    return true;
  }

  private meta<T>(key: string, context: ExecutionContext) {
    return this.reflector.getAllAndOverride<T | undefined>(key, [
      context.getHandler(),
      context.getClass(),
    ]);
  }

  private async authenticate(req: AccessRequest): Promise<DecodedIdToken> {
    const header = req.headers.authorization;
    const token =
      typeof header === 'string' && header.startsWith('Bearer ')
        ? header.slice(7).trim()
        : '';
    if (!token)
      throw new UnauthorizedException('Inicia sesión para continuar.');
    try {
      return await this.firebaseAuth.verifyIdToken(token);
    } catch {
      throw new UnauthorizedException(
        'Tu sesión expiró. Inicia sesión nuevamente.',
      );
    }
  }

  private async roleOf(uid: string): Promise<AccessRole | null> {
    const snap = await this.firestore.collection('users').doc(uid).get();
    const data = snap.data();
    return normalizeRole(data?.role || data?.rol);
  }
}
