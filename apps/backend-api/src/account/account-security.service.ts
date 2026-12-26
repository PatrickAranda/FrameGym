import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Firestore } from 'firebase-admin/firestore';
import * as crypto from 'crypto';
import { FIREBASE_FIRESTORE } from '../auth/auth.constants';
import {
  CODE_MAX_ATTEMPTS,
  CODE_MAX_SENDS_PER_WINDOW,
  CODE_RESEND_COOLDOWN_MS,
  CODE_SEND_WINDOW_MS,
  CODE_TTL_MS,
  CodePurpose,
  EMAIL_VERIFY_LINK_TTL_MS,
  LOCKOUT_MS,
  PASSWORD_FAILURE_WINDOW_MS,
  PASSWORD_MAX_FAILURES,
  REAUTH_TTL_MS,
  ReauthMethod,
  SECURITY_COLLECTION,
} from './account.constants';

interface StoredCode {
  hash: string;
  expiresAt: number;
  attempts: number;
  /** Dato asociado al código (p. ej. el correo nuevo). Nunca el código en claro. */
  payload?: string | null;
}

interface SecurityDoc {
  codes?: Partial<Record<CodePurpose, StoredCode | null>>;
  codeSends?: number[];
  pwdFailures?: number[];
  lockedUntil?: number;
  reauth?: { hash: string; expiresAt: number; method: ReauthMethod } | null;
  passwordChangedAt?: number;
}

/**
 * Núcleo de seguridad de "Mi Cuenta":
 *  - Códigos de 6 dígitos de un solo uso, guardados como HMAC (nunca en claro),
 *    con expiración, intentos máximos, cooldown y límite de envíos por hora.
 *  - Bloqueo temporal tras demasiados fallos de contraseña o de código.
 *  - Permiso de re-verificación (step-up) de corta duración y un solo uso,
 *    que se exige para cualquier cambio de datos sensibles o borrado de cuenta.
 * Todo el estado vive en `account_security/{uid}`, colección que solo el
 * backend (Admin SDK) puede leer o escribir.
 */
@Injectable()
export class AccountSecurityService {
  private readonly logger = new Logger(AccountSecurityService.name);
  private readonly secret: string;
  /** Inyectable para pruebas. */
  now: () => number = () => Date.now();

  constructor(
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
  ) {
    const fromEnv = process.env.ACCOUNT_SECURITY_SECRET;
    if (fromEnv && fromEnv.length >= 32) {
      this.secret = fromEnv;
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'ACCOUNT_SECURITY_SECRET (mínimo 32 caracteres) es obligatorio en producción.',
      );
    } else {
      this.secret = crypto.randomBytes(32).toString('hex');
      this.logger.warn(
        'ACCOUNT_SECURITY_SECRET no está definido: se usa uno temporal. Los códigos pendientes se invalidan al reiniciar.',
      );
    }
  }

  // ------------------------------------------------------------------ helpers

  private ref(uid: string) {
    return this.firestore.collection(SECURITY_COLLECTION).doc(uid);
  }

  private hmac(value: string): string {
    return crypto.createHmac('sha256', this.secret).update(value).digest('hex');
  }

  private safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  }

  private codeHash(uid: string, purpose: CodePurpose, code: string) {
    return this.hmac(`code|${uid}|${purpose}|${code}`);
  }

  private assertNotLocked(doc: SecurityDoc) {
    const now = this.now();
    if (doc.lockedUntil && doc.lockedUntil > now) {
      const mins = Math.ceil((doc.lockedUntil - now) / 60000);
      throw new HttpException(
        `Por seguridad, la verificación está bloqueada temporalmente. Intenta de nuevo en ${mins} min.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async getState(uid: string): Promise<SecurityDoc> {
    const snap = await this.ref(uid).get();
    return (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
  }

  // ------------------------------------------------------------ email codes

  /** Cooldown y límite de envíos por hora (compartido por códigos y enlaces). */
  private checkSendLimits(doc: SecurityDoc, now: number): number[] {
    const sends = (doc.codeSends || []).filter(
      (t) => now - t < CODE_SEND_WINDOW_MS,
    );
    const last = sends.length ? Math.max(...sends) : 0;
    if (last && now - last < CODE_RESEND_COOLDOWN_MS) {
      const secs = Math.ceil((CODE_RESEND_COOLDOWN_MS - (now - last)) / 1000);
      throw new HttpException(
        `Espera ${secs} s antes de pedir otro correo.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (sends.length >= CODE_MAX_SENDS_PER_WINDOW) {
      throw new HttpException(
        'Alcanzaste el máximo de correos de verificación por hora. Intenta más tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return sends;
  }

  /** Guarda (hasheado) un secreto de un solo uso para `purpose`. */
  private async storeSecret(
    uid: string,
    purpose: CodePurpose,
    hash: string,
    ttlMs: number,
    payload?: string,
  ) {
    const now = this.now();
    await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(uid));
      const doc: SecurityDoc =
        (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
      this.assertNotLocked(doc);
      const sends = this.checkSendLimits(doc, now);

      const codes = { ...(doc.codes || {}) };
      codes[purpose] = {
        hash,
        expiresAt: now + ttlMs,
        attempts: 0,
        payload: payload ?? null,
      };
      tx.set(
        this.ref(uid),
        { codes, codeSends: [...sends, now] },
        { merge: true },
      );
    });
  }

  /**
   * Genera y guarda (hasheado) un código para `purpose`. Devuelve el código en
   * claro SOLO para que el llamador lo envíe por correo; nunca debe llegar al cliente.
   */
  async issueCode(
    uid: string,
    purpose: CodePurpose,
    payload?: string,
  ): Promise<string> {
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.storeSecret(
      uid,
      purpose,
      this.codeHash(uid, purpose, code),
      CODE_TTL_MS,
      payload,
    );
    return code;
  }

  // ------------------------------------------------------ verify-email links

  private linkHash(uid: string, token: string) {
    return this.hmac(`link|${uid}|email-verify|${token}`);
  }

  /**
   * Genera el token del enlace "Verificar mi correo" (256 bits, 24 h, un solo
   * uso). Se guarda solo su HMAC; el token en claro va únicamente en el correo.
   */
  async issueEmailVerifyToken(uid: string, email: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.storeSecret(
      uid,
      'email-verify',
      this.linkHash(uid, token),
      EMAIL_VERIFY_LINK_TTL_MS,
      email,
    );
    return token;
  }

  /**
   * Valida y CONSUME el token del enlace. Devuelve el correo al que se envió.
   * No suma intentos ni bloquea: el token es imposible de adivinar y el
   * endpoint es público (no queremos que un tercero bloquee la cuenta).
   */
  async consumeEmailVerifyToken(uid: string, token: string): Promise<string> {
    const now = this.now();
    const expected = this.linkHash(uid, token);
    const result = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(uid));
      const doc: SecurityDoc =
        (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
      const codes = { ...(doc.codes || {}) };
      const stored = codes['email-verify'];
      if (!stored || !this.safeEqual(stored.hash, expected)) {
        return { ok: false as const, expired: false };
      }
      codes['email-verify'] = null;
      tx.set(this.ref(uid), { codes }, { merge: true });
      if (stored.expiresAt <= now) {
        return { ok: false as const, expired: true };
      }
      return { ok: true as const, email: stored.payload ?? '' };
    });

    if (!result.ok) {
      throw new BadRequestException(
        result.expired
          ? 'El enlace expiró. Pide uno nuevo desde Mi Cuenta.'
          : 'El enlace no es válido o ya fue usado. Pide uno nuevo desde Mi Cuenta.',
      );
    }
    return result.email;
  }

  /**
   * Verifica un código. Es de un solo uso: si es correcto se elimina. Cada
   * intento fallido suma; al llegar al máximo el código se invalida.
   * Devuelve el `payload` guardado junto al código.
   */
  async consumeCode(
    uid: string,
    purpose: CodePurpose,
    code: string,
  ): Promise<string | null> {
    const now = this.now();
    let outcome:
      | { ok: true; payload: string | null }
      | { ok: false; message: string };

    outcome = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(uid));
      const doc: SecurityDoc =
        (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
      this.assertNotLocked(doc);

      const codes = { ...(doc.codes || {}) };
      const stored = codes[purpose];
      if (!stored) {
        return {
          ok: false as const,
          message: 'No hay un código activo. Solicita uno nuevo.',
        };
      }
      if (stored.expiresAt <= now) {
        codes[purpose] = null;
        tx.set(this.ref(uid), { codes }, { merge: true });
        return {
          ok: false as const,
          message: 'El código expiró. Solicita uno nuevo.',
        };
      }

      const valid =
        /^\d{6}$/.test(code) &&
        this.safeEqual(stored.hash, this.codeHash(uid, purpose, code));

      if (valid) {
        codes[purpose] = null;
        tx.set(this.ref(uid), { codes }, { merge: true });
        return { ok: true as const, payload: stored.payload ?? null };
      }

      const attempts = (stored.attempts || 0) + 1;
      if (attempts >= CODE_MAX_ATTEMPTS) {
        codes[purpose] = null;
        tx.set(
          this.ref(uid),
          { codes, lockedUntil: now + LOCKOUT_MS },
          { merge: true },
        );
        return {
          ok: false as const,
          message:
            'Demasiados intentos. El código fue invalidado y la verificación quedó bloqueada 15 min.',
        };
      }
      codes[purpose] = { ...stored, attempts };
      tx.set(this.ref(uid), { codes }, { merge: true });
      const left = CODE_MAX_ATTEMPTS - attempts;
      return {
        ok: false as const,
        message: `Código incorrecto. Te quedan ${left} intento${left === 1 ? '' : 's'}.`,
      };
    });

    if (!outcome.ok) throw new UnauthorizedException(outcome.message);
    return outcome.payload;
  }

  // ------------------------------------------------------- password failures

  async assertPasswordAttemptAllowed(uid: string) {
    this.assertNotLocked(await this.getState(uid));
  }

  async registerPasswordFailure(uid: string): Promise<number> {
    const now = this.now();
    return this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(uid));
      const doc: SecurityDoc =
        (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
      const failures = [
        ...(doc.pwdFailures || []).filter(
          (t) => now - t < PASSWORD_FAILURE_WINDOW_MS,
        ),
        now,
      ];
      const update: SecurityDoc = { pwdFailures: failures };
      if (failures.length >= PASSWORD_MAX_FAILURES) {
        update.lockedUntil = now + LOCKOUT_MS;
        update.pwdFailures = [];
      }
      tx.set(this.ref(uid), update, { merge: true });
      return Math.max(0, PASSWORD_MAX_FAILURES - failures.length);
    });
  }

  async clearPasswordFailures(uid: string) {
    await this.ref(uid).set({ pwdFailures: [] }, { merge: true });
  }

  // --------------------------------------------------- step-up (re-auth) token

  /** Emite un permiso de un solo uso, válido 5 min, para una acción sensible. */
  async issueReauthToken(uid: string, method: ReauthMethod) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = this.now() + REAUTH_TTL_MS;
    await this.ref(uid).set(
      {
        reauth: {
          hash: this.hmac(`reauth|${uid}|${token}`),
          expiresAt,
          method,
        },
      },
      { merge: true },
    );
    return { reauthToken: token, expiresIn: Math.floor(REAUTH_TTL_MS / 1000) };
  }

  /** Valida y CONSUME el permiso. Lanza 401 si falta, expiró o no coincide. */
  async consumeReauthToken(
    uid: string,
    token: string | undefined,
  ): Promise<ReauthMethod> {
    if (!token || token.length > 128) {
      throw new UnauthorizedException(
        'Debes verificar tu identidad antes de esta acción.',
      );
    }
    const now = this.now();
    const expected = this.hmac(`reauth|${uid}|${token}`);

    const result = await this.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(this.ref(uid));
      const doc: SecurityDoc =
        (snap.exists ? (snap.data() as SecurityDoc) : {}) || {};
      const r = doc.reauth;
      if (!r || r.expiresAt <= now || !this.safeEqual(r.hash, expected))
        return null;
      tx.set(this.ref(uid), { reauth: null }, { merge: true });
      return r.method;
    });

    if (!result) {
      throw new UnauthorizedException(
        'Tu verificación expiró o no es válida. Vuelve a verificar tu identidad.',
      );
    }
    return result;
  }

  async markPasswordChanged(uid: string) {
    await this.ref(uid).set({ passwordChangedAt: this.now() }, { merge: true });
  }

  /** Borra todo el estado de seguridad (al eliminar la cuenta). */
  async wipe(uid: string) {
    await this.ref(uid).delete();
  }
}
