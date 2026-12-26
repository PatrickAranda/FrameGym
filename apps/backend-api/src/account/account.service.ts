import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Auth } from 'firebase-admin/auth';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from '../auth/auth.constants';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { formatRut, validateRut } from '../utils/rut.utils';
import { AccountAuditService, RequestMeta } from './account-audit.service';
import { AccountMailerService, maskEmail } from './account-mailer.service';
import { AccountSecurityService } from './account-security.service';
import {
  CODE_RESEND_COOLDOWN_MS,
  CODE_TTL_MS,
  EMAIL_VERIFY_LINK_TTL_MS,
} from './account.constants';
import { UpdateProfileDto } from './dto/account.dto';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Comprueba la firma real del archivo (no solo el mimetype que manda el cliente). */
const looksLikeImage = (buf: Buffer) => {
  if (!buf || buf.length < 12) return false;
  const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp =
    buf.subarray(0, 4).toString() === 'RIFF' &&
    buf.subarray(8, 12).toString() === 'WEBP';
  return jpeg || png || webp;
};

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth,
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
    private readonly security: AccountSecurityService,
    private readonly audit: AccountAuditService,
    private readonly mailer: AccountMailerService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private userRef(uid: string) {
    return this.firestore.collection('users').doc(uid);
  }

  private async loadUser(uid: string) {
    const snap = await this.userRef(uid).get();
    const data = snap.data();
    if (!snap.exists || !data || data.accountStatus === 'deleted') {
      throw new NotFoundException('No encontramos tu cuenta.');
    }
    return data;
  }

  private branchIdOf(u: any): string {
    return String(
      u?.personalizacion?.sucursal ||
        u?.personalizacion?.medidas?.sucursal ||
        u?.sucursal ||
        u?.sucursalId ||
        '',
    ).trim();
  }

  /**
   * Resumen de la tarjeta usada en la membresía. Nunca se devuelve el número
   * completo: solo marca, últimos 4 dígitos y vencimiento.
   */
  private paymentSummary(u: any) {
    const card = u?.savedCard || null;
    const method = u?.lastPaymentMethod ? String(u.lastPaymentMethod) : null;
    const digits = String(card?.cardNumber || '').replace(/\D/g, '');
    const last4 =
      String(card?.last4 || '')
        .replace(/\D/g, '')
        .slice(-4) ||
      (digits ? digits.slice(-4) : '') ||
      (method?.match(/(\d{4})\s*$/)?.[1] ?? '');
    let brand: string | null = null;
    if (/^4/.test(digits)) brand = 'Visa';
    else if (/^(5[1-5]|2[2-7])/.test(digits)) brand = 'Mastercard';
    else if (/^3[47]/.test(digits)) brand = 'American Express';
    else if (method && /webpay/i.test(method)) brand = 'Webpay';
    if (!last4 && !method) return null;
    return {
      method,
      brand,
      last4: last4 || null,
      expiry:
        card?.expiry && card.expiry !== 'WEBPAY' ? String(card.expiry) : null,
      saved: Boolean(card?.cardNumber || card?.last4),
    };
  }

  // ======================================================== lectura del perfil

  async getAccount(uid: string) {
    const [u, authUser, security, branchesSnap, activity] = await Promise.all([
      this.loadUser(uid),
      this.firebaseAuth.getUser(uid),
      this.security.getState(uid),
      this.firestore.collection('sucursales').get(),
      this.audit.recent(uid),
    ]);

    const sucursales = branchesSnap.docs
      .map((d) => {
        const b = d.data() || {};
        return {
          id: d.id,
          nombre: String(b.Nombre || b.nombre || `Sucursal ${d.id}`),
          direccion: String(b['Dirección'] || b.Direccion || b.direccion || ''),
          comuna: String(b.Comuna || b.comuna || ''),
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre));

    const branchId = this.branchIdOf(u);
    const planName = String(u.planName || 'SIN PLAN ACTIVO');
    const now = Date.now();

    // Se devuelve una lista cerrada de campos: nunca el documento completo
    // (evita filtrar tarjeta guardada, tokens u otros datos internos).
    return {
      uid,
      photoUrl: u.photoUrl || u.profile?.photoUrl || authUser.photoURL || null,
      nombre: u.nombre || '',
      apellido: u.apellido || '',
      rut: u.rut || '',
      email: authUser.email || u.email || '',
      emailVerified: authUser.emailVerified,
      fechaNacimiento:
        u.personalizacion?.fechaNacimiento || u.fechaNacimiento || '',
      sucursal: sucursales.find((s) => s.id === branchId) || null,
      membership: {
        planName,
        active: planName !== 'SIN PLAN ACTIVO',
        vencimiento: u.vencimiento || null,
      },
      payment: this.paymentSummary(u),
      memberSince: u.fechaRegistro?.toDate
        ? u.fechaRegistro.toDate().toISOString()
        : null,
      security: {
        hasPassword: authUser.providerData.some(
          (p) => p.providerId === 'password',
        ),
        passwordChangedAt: security.passwordChangedAt
          ? new Date(security.passwordChangedAt).toISOString()
          : null,
        lastSignInAt: authUser.metadata.lastSignInTime || null,
        lockedUntil:
          security.lockedUntil && security.lockedUntil > now
            ? new Date(security.lockedUntil).toISOString()
            : null,
        activity,
      },
      sucursales,
    };
  }

  // ================================================= verificación (step-up)

  async verifyPassword(uid: string, password: string, meta: RequestMeta) {
    await this.security.assertPasswordAttemptAllowed(uid);
    const authUser = await this.firebaseAuth.getUser(uid);
    if (!authUser.email)
      throw new BadRequestException('Tu cuenta no tiene correo asociado.');

    const apiKey = process.env.FIREBASE_WEB_API_KEY;
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'La verificación por contraseña no está configurada. Usa el código por correo.',
      );
    }

    let ok = false;
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: authUser.email,
            password,
            returnSecureToken: false,
          }),
        },
      );
      const body: any = await res.json().catch(() => ({}));
      ok = res.ok && body?.localId === uid;
      if (
        !res.ok &&
        String(body?.error?.message || '').startsWith('TOO_MANY_ATTEMPTS')
      ) {
        throw new HttpException(
          'Demasiados intentos. Intenta más tarde o usa el código por correo.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.error(
        `Error verificando contraseña: ${(e as Error)?.message}`,
      );
      throw new ServiceUnavailableException(
        'No pudimos verificar tu contraseña. Intenta nuevamente.',
      );
    }

    if (!ok) {
      const left = await this.security.registerPasswordFailure(uid);
      await this.audit.log(uid, 'reauth.password', false, meta);
      throw new UnauthorizedException(
        left > 0
          ? `Contraseña incorrecta. Te quedan ${left} intento${left === 1 ? '' : 's'}.`
          : 'Demasiados intentos. La verificación quedó bloqueada 15 min.',
      );
    }

    await this.security.clearPasswordFailures(uid);
    await this.audit.log(uid, 'reauth.password', true, meta);
    return this.security.issueReauthToken(uid, 'password');
  }

  async sendReauthCode(uid: string, meta: RequestMeta) {
    const authUser = await this.firebaseAuth.getUser(uid);
    if (!authUser.email)
      throw new BadRequestException('Tu cuenta no tiene correo asociado.');
    const code = await this.security.issueCode(uid, 'reauth');
    await this.mailer.sendCode(
      authUser.email,
      code,
      'confirmar un cambio en tu cuenta',
      CODE_TTL_MS / 60000,
    );
    await this.audit.log(uid, 'reauth.code_sent', true, meta);
    return {
      sentTo: maskEmail(authUser.email),
      expiresIn: CODE_TTL_MS / 1000,
      resendIn: CODE_RESEND_COOLDOWN_MS / 1000,
    };
  }

  async verifyReauthCode(uid: string, code: string, meta: RequestMeta) {
    try {
      await this.security.consumeCode(uid, 'reauth', code);
    } catch (e) {
      await this.audit.log(uid, 'reauth.code', false, meta);
      throw e;
    }
    await this.audit.log(uid, 'reauth.code', true, meta);
    return this.security.issueReauthToken(uid, 'email-code');
  }

  // ============================================ acceso al panel de administración

  async sendAdminAccessCode(uid: string, meta: RequestMeta) {
    const authUser = await this.firebaseAuth.getUser(uid);
    if (!authUser.email)
      throw new BadRequestException('Tu cuenta no tiene correo asociado.');
    const code = await this.security.issueCode(uid, 'admin-access');
    await this.mailer.sendCode(
      authUser.email,
      code,
      'entrar al panel de administración',
      CODE_TTL_MS / 60000,
    );
    await this.audit.log(uid, 'admin.code_sent', true, meta);
    return {
      sentTo: maskEmail(authUser.email),
      expiresIn: CODE_TTL_MS / 1000,
      resendIn: CODE_RESEND_COOLDOWN_MS / 1000,
    };
  }

  async verifyAdminAccessCode(uid: string, code: string, meta: RequestMeta) {
    try {
      await this.security.consumeCode(uid, 'admin-access', code);
    } catch (e) {
      await this.audit.log(uid, 'admin.access', false, meta);
      throw e;
    }
    await this.audit.log(uid, 'admin.access', true, meta);
    return { verified: true };
  }

  // ============================================ verificar el correo actual

  /** Base del enlace: FRONTEND_URL en producción, el frontend local en desarrollo. */
  private verifyLinkBase(): string {
    const base = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
    if (base) return base;
    if (process.env.NODE_ENV !== 'production') return 'http://localhost:3001';
    throw new ServiceUnavailableException(
      'Falta FRONTEND_URL en el servidor para armar el enlace de verificación.',
    );
  }

  async sendEmailVerifyLink(uid: string, meta: RequestMeta) {
    const authUser = await this.firebaseAuth.getUser(uid);
    if (!authUser.email) {
      throw new BadRequestException('Tu cuenta no tiene correo asociado.');
    }
    if (authUser.emailVerified) {
      throw new BadRequestException('Tu correo ya está verificado.');
    }
    const base = this.verifyLinkBase();
    const token = await this.security.issueEmailVerifyToken(
      uid,
      authUser.email,
    );
    const link = `${base}/verificar-correo?uid=${encodeURIComponent(uid)}&token=${encodeURIComponent(token)}`;
    await this.mailer.sendVerifyLink(
      authUser.email,
      link,
      EMAIL_VERIFY_LINK_TTL_MS / 3_600_000,
    );
    await this.audit.log(uid, 'email.verify_sent', true, meta);
    return {
      sentTo: maskEmail(authUser.email),
      expiresIn: EMAIL_VERIFY_LINK_TTL_MS / 1000,
      resendIn: CODE_RESEND_COOLDOWN_MS / 1000,
    };
  }

  /**
   * Endpoint público (se abre desde el correo, quizá en otro dispositivo sin
   * sesión): valida el token del enlace y marca el correo como verificado.
   */
  async confirmEmailVerifyLink(uid: string, token: string, meta: RequestMeta) {
    let authUser: Awaited<ReturnType<Auth['getUser']>>;
    try {
      authUser = await this.firebaseAuth.getUser(uid);
    } catch {
      throw new BadRequestException('El enlace no es válido.');
    }
    if (authUser.emailVerified) {
      return { message: 'Tu correo ya estaba verificado.', verified: true };
    }
    let email: string;
    try {
      email = await this.security.consumeEmailVerifyToken(uid, token);
    } catch (e) {
      await this.audit.log(uid, 'email.verify', false, meta);
      throw e;
    }
    // El enlace solo vale para el correo al que se envió.
    if (!email || email.toLowerCase() !== String(authUser.email).toLowerCase()) {
      throw new BadRequestException(
        'Tu correo cambió después de enviar este enlace. Pide uno nuevo desde Mi Cuenta.',
      );
    }
    await this.firebaseAuth.updateUser(uid, { emailVerified: true });
    await this.audit.log(uid, 'email.verify', true, meta);
    return { message: '¡Listo! Tu correo quedó verificado.', verified: true };
  }

  // ============================================== cambios de datos sensibles

  async updatePhoto(
    uid: string,
    file: Express.Multer.File | undefined,
    meta: RequestMeta,
  ) {
    if (!file?.buffer) throw new BadRequestException('Selecciona una imagen.');
    if (file.size > MAX_PHOTO_BYTES)
      throw new BadRequestException('La imagen no puede superar 5 MB.');
    if (
      !ALLOWED_IMAGE_TYPES.includes(file.mimetype) ||
      !looksLikeImage(file.buffer)
    ) {
      throw new BadRequestException(
        'Formato no permitido. Usa JPG, PNG o WEBP.',
      );
    }
    await this.loadUser(uid);
    const result = await this.cloudinary.uploadFile(file);
    await this.userRef(uid).update({ photoUrl: result.secure_url });
    await this.firebaseAuth
      .updateUser(uid, { photoURL: result.secure_url })
      .catch(() => undefined);
    await this.audit.log(uid, 'profile.photo', true, meta);
    return { photoUrl: result.secure_url };
  }

  async updateProfile(
    uid: string,
    reauthToken: string | undefined,
    dto: UpdateProfileDto,
    meta: RequestMeta,
  ) {
    const user = await this.loadUser(uid);
    const update: Record<string, unknown> = {};
    const changed: string[] = [];

    if (dto.nombre !== undefined && dto.nombre.trim() !== user.nombre) {
      update.nombre = dto.nombre.trim();
      changed.push('nombre');
    }
    if (dto.apellido !== undefined && dto.apellido.trim() !== user.apellido) {
      update.apellido = dto.apellido.trim();
      changed.push('apellido');
    }
    if (dto.rut !== undefined) {
      if (!validateRut(dto.rut))
        throw new BadRequestException('El RUT ingresado no es válido.');
      const rut = formatRut(dto.rut);
      if (rut !== user.rut) {
        const dup = await this.firestore
          .collection('users')
          .where('rut', '==', rut)
          .get();
        if (dup.docs.some((d) => d.id !== uid)) {
          throw new ConflictException(
            'Ese RUT ya está registrado en otra cuenta.',
          );
        }
        update.rut = rut;
        changed.push('rut');
      }
    }
    if (dto.fechaNacimiento !== undefined) {
      const d = new Date(`${dto.fechaNacimiento}T12:00:00Z`);
      const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
      if (
        isNaN(d.getTime()) ||
        d.toISOString().slice(0, 10) !== dto.fechaNacimiento ||
        age < 14 ||
        age > 100
      ) {
        throw new BadRequestException(
          'La fecha de nacimiento no es válida (edad entre 14 y 100 años).',
        );
      }
      if (dto.fechaNacimiento !== user.personalizacion?.fechaNacimiento) {
        update['personalizacion.fechaNacimiento'] = dto.fechaNacimiento;
        changed.push('fechaNacimiento');
      }
    }
    // La sede no se cambia desde Mi Cuenta: es un trámite de Membresía
    // (Cambio de Sede), que revisa la administración.

    if (!changed.length)
      return { message: 'No hay cambios para guardar.', changed };

    // El permiso se consume solo cuando hay un cambio real y válido.
    await this.security.consumeReauthToken(uid, reauthToken);
    await this.userRef(uid).update(update);
    if (update.nombre || update.apellido) {
      const displayName =
        `${update.nombre ?? user.nombre ?? ''} ${update.apellido ?? user.apellido ?? ''}`.trim();
      await this.firebaseAuth
        .updateUser(uid, { displayName })
        .catch(() => undefined);
    }
    await this.audit.log(uid, 'profile.update', true, meta, {
      fields: changed,
    });
    if (user.email) {
      void this.mailer.sendNotice(
        user.email,
        'Datos de cuenta actualizados',
        `Se actualizaron estos datos de tu cuenta: ${changed.join(', ')}.`,
      );
    }
    return { message: 'Tus datos se actualizaron correctamente.', changed };
  }

  async startEmailChange(
    uid: string,
    reauthToken: string | undefined,
    rawEmail: string,
    meta: RequestMeta,
  ) {
    const newEmail = rawEmail.trim().toLowerCase();
    const authUser = await this.firebaseAuth.getUser(uid);
    if (newEmail === String(authUser.email || '').toLowerCase()) {
      throw new BadRequestException('Ese ya es tu correo actual.');
    }
    const existing = await this.firebaseAuth
      .getUserByEmail(newEmail)
      .catch(() => null);
    if (existing && existing.uid !== uid) {
      throw new ConflictException('Ese correo ya está en uso por otra cuenta.');
    }

    await this.security.consumeReauthToken(uid, reauthToken);
    const code = await this.security.issueCode(uid, 'email-change', newEmail);
    await this.mailer.sendCode(
      newEmail,
      code,
      'confirmar tu nuevo correo en FrameGym',
      CODE_TTL_MS / 60000,
    );
    await this.audit.log(uid, 'email.change_requested', true, meta);
    return { sentTo: maskEmail(newEmail), expiresIn: CODE_TTL_MS / 1000 };
  }

  async confirmEmailChange(uid: string, code: string, meta: RequestMeta) {
    let newEmail: string | null;
    try {
      newEmail = await this.security.consumeCode(uid, 'email-change', code);
    } catch (e) {
      await this.audit.log(uid, 'email.change', false, meta);
      throw e;
    }
    if (!newEmail)
      throw new BadRequestException('Solicita nuevamente el cambio de correo.');

    const existing = await this.firebaseAuth
      .getUserByEmail(newEmail)
      .catch(() => null);
    if (existing && existing.uid !== uid)
      throw new ConflictException('Ese correo ya está en uso por otra cuenta.');

    const oldEmail = (await this.firebaseAuth.getUser(uid)).email || '';
    await this.firebaseAuth.updateUser(uid, {
      email: newEmail,
      emailVerified: true,
    });
    await this.userRef(uid).update({ email: newEmail });
    await this.firebaseAuth.revokeRefreshTokens(uid);
    await this.audit.log(uid, 'email.change', true, meta);
    if (oldEmail) {
      void this.mailer.sendNotice(
        oldEmail,
        'Tu correo fue cambiado',
        `El correo de tu cuenta FrameGym se cambió a ${maskEmail(newEmail)}. Se cerraron todas tus sesiones.`,
      );
    }
    return {
      message:
        'Correo actualizado. Inicia sesión nuevamente con tu nuevo correo.',
      signOut: true,
    };
  }

  async changePassword(
    uid: string,
    reauthToken: string | undefined,
    newPassword: string,
    meta: RequestMeta,
  ) {
    const authUser = await this.firebaseAuth.getUser(uid);
    await this.security.consumeReauthToken(uid, reauthToken);
    await this.firebaseAuth.updateUser(uid, { password: newPassword });
    await this.firebaseAuth.revokeRefreshTokens(uid);
    await this.security.markPasswordChanged(uid);
    await this.audit.log(uid, 'password.change', true, meta);
    if (authUser.email) {
      void this.mailer.sendNotice(
        authUser.email,
        'Contraseña actualizada',
        'La contraseña de tu cuenta FrameGym fue cambiada y se cerraron todas tus sesiones.',
      );
    }
    return {
      message: 'Contraseña actualizada. Inicia sesión con tu nueva contraseña.',
      signOut: true,
    };
  }

  /**
   * Eliminación de cuenta (soft delete):
   *  - Se elimina el usuario de Firebase Authentication (ya no puede iniciar sesión).
   *  - El documento `users/{uid}` se conserva marcado como eliminado para
   *    respaldar boletas/pedidos/pagos, pero se quitan los datos personales
   *    activos (correo, RUT, foto, tarjeta guardada) y la membresía queda inactiva.
   *    RUT y correo se guardan aparte para auditoría, y quedan libres para un nuevo registro.
   */
  async deleteAccount(
    uid: string,
    reauthToken: string | undefined,
    meta: RequestMeta,
  ) {
    const user = await this.loadUser(uid);
    await this.security.consumeReauthToken(uid, reauthToken);

    await this.userRef(uid).update({
      accountStatus: 'deleted',
      deletedAt: FieldValue.serverTimestamp(),
      deletedEmail: user.email || null,
      deletedRut: user.rut || null,
      email: FieldValue.delete(),
      rut: FieldValue.delete(),
      photoUrl: FieldValue.delete(),
      savedCard: FieldValue.delete(),
      planName: 'SIN PLAN ACTIVO',
      planCancelledReason: 'account_deleted',
    });
    await this.firebaseAuth.deleteUser(uid);
    await this.security.wipe(uid);
    await this.audit.log(uid, 'account.delete', true, meta);
    if (user.email) {
      void this.mailer.sendNotice(
        user.email,
        'Cuenta eliminada',
        'Tu cuenta FrameGym fue eliminada. Ya no podrás iniciar sesión con ella.',
      );
    }
    return { message: 'Tu cuenta fue eliminada.', signOut: true };
  }
}
