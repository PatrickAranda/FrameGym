import { Inject, Injectable, Logger } from '@nestjs/common';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { AUDIT_COLLECTION } from './account.constants';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export const requestMeta = (req: any): RequestMeta => {
  const fwd = String(req?.headers?.['x-forwarded-for'] || '')
    .split(',')[0]
    .trim();
  return {
    ip: (fwd || req?.ip || req?.socket?.remoteAddress || '').slice(0, 64),
    userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 256),
  };
};

/**
 * Bitácora de seguridad append-only (`account_audit`). Nunca guarda contraseñas,
 * códigos ni tokens: solo qué acción, si tuvo éxito, cuándo y desde dónde.
 */
@Injectable()
export class AccountAuditService {
  private readonly logger = new Logger(AccountAuditService.name);

  constructor(
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
  ) {}

  async log(
    uid: string,
    action: string,
    success: boolean,
    meta: RequestMeta = {},
    details: Record<string, unknown> = {},
  ) {
    try {
      await this.firestore.collection(AUDIT_COLLECTION).add({
        uid,
        action,
        success,
        ip: meta.ip || null,
        userAgent: meta.userAgent || null,
        details,
        at: FieldValue.serverTimestamp(),
      });
    } catch (e) {
      this.logger.error(
        `No se pudo registrar auditoría ${action}: ${(e as Error)?.message}`,
      );
    }
  }

  async recent(uid: string, limit = 8) {
    const snap = await this.firestore
      .collection(AUDIT_COLLECTION)
      .where('uid', '==', uid)
      .orderBy('at', 'desc')
      .limit(limit)
      .get()
      .catch(async () => {
        // Sin índice compuesto: traemos por uid y ordenamos en memoria.
        return this.firestore
          .collection(AUDIT_COLLECTION)
          .where('uid', '==', uid)
          .get();
      });
    return snap.docs
      .map((d) => {
        const x = d.data();
        const at = x.at?.toDate ? x.at.toDate().toISOString() : null;
        return { action: String(x.action), success: Boolean(x.success), at };
      })
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, limit);
  }
}
