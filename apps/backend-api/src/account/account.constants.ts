// Parámetros de seguridad de "Mi Cuenta". Centralizados aquí para poder auditarlos.

/** Duración de un código enviado por correo (10 minutos). */
export const CODE_TTL_MS = 10 * 60 * 1000;
/** Vida del enlace de verificación de correo (24 horas). */
export const EMAIL_VERIFY_LINK_TTL_MS = 24 * 60 * 60 * 1000;
/** Intentos máximos para ingresar un mismo código antes de invalidarlo. */
export const CODE_MAX_ATTEMPTS = 5;
/** Espera mínima entre dos envíos de código al mismo usuario. */
export const CODE_RESEND_COOLDOWN_MS = 60 * 1000;
/** Envíos máximos de código por usuario dentro de la ventana. */
export const CODE_MAX_SENDS_PER_WINDOW = 5;
export const CODE_SEND_WINDOW_MS = 60 * 60 * 1000;

/** Fallos de contraseña permitidos dentro de la ventana antes de bloquear. */
export const PASSWORD_MAX_FAILURES = 5;
export const PASSWORD_FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Bloqueo temporal de la verificación tras demasiados fallos. */
export const LOCKOUT_MS = 15 * 60 * 1000;

/** Vida del permiso de re-verificación (step-up) para una acción sensible. */
export const REAUTH_TTL_MS = 5 * 60 * 1000;

/** Colecciones solo accesibles desde el backend (Admin SDK). */
export const SECURITY_COLLECTION = 'account_security';
export const AUDIT_COLLECTION = 'account_audit';

export type CodePurpose = 
  | 'reauth'
  | 'email-change'
  | 'email-verify'
  | 'admin-access';
export type ReauthMethod = 'password' | 'email-code';
