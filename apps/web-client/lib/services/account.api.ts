// Cliente del módulo seguro /account del backend (Mi Cuenta).
// El permiso de re-verificación (reauthToken) solo vive en memoria: nunca se
// guarda en localStorage, cookies ni en la URL.

import { auth } from '@/lib/firebase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export interface Sucursal {
  id: string;
  nombre: string;
  direccion: string;
  comuna: string;
}

export interface AccountActivity {
  action: string;
  success: boolean;
  at: string | null;
}

export interface AccountData {
  uid: string;
  photoUrl: string | null;
  nombre: string;
  apellido: string;
  rut: string;
  email: string;
  emailVerified: boolean;
  fechaNacimiento: string;
  sucursal: Sucursal | null;
  membership: { planName: string; active: boolean; vencimiento: string | null };
  payment: {
    method: string | null;
    brand: string | null;
    last4: string | null;
    expiry: string | null;
    saved: boolean;
  } | null;
  memberSince: string | null;
  security: {
    hasPassword: boolean;
    passwordChangedAt: string | null;
    lastSignInAt: string | null;
    lockedUntil: string | null;
    activity: AccountActivity[];
  };
  sucursales: Sucursal[];
}

export class AccountApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { reauthToken?: string } = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new AccountApiError('Tu sesión expiró. Inicia sesión nuevamente.', 401);
  const token = await user.getIdToken();

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (!(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (init.reauthToken) headers['X-Reauth-Token'] = init.reauthToken;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/account${path}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string>) },
      cache: 'no-store',
    });
  } catch {
    throw new AccountApiError('No pudimos conectar con el servidor.', 0);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const raw = body?.message;
    const msg = Array.isArray(raw) ? raw[0] : raw;
    throw new AccountApiError(msg || 'Ocurrió un error inesperado.', res.status);
  }
  return body as T;
}

type ReauthResult = { reauthToken: string; expiresIn: number };
type CodeSent = { sentTo: string; expiresIn: number; resendIn?: number };
type Done = { message: string; signOut?: boolean; changed?: string[] };

export const accountApi = {
  me: () => request<AccountData>('/me'),

  verifyPassword: (password: string) =>
    request<ReauthResult>('/verify/password', { method: 'POST', body: JSON.stringify({ password }) }),
  sendCode: () => request<CodeSent>('/verify/code/send', { method: 'POST' }),
  verifyCode: (code: string) =>
    request<ReauthResult>('/verify/code', { method: 'POST', body: JSON.stringify({ code }) }),

  /** Código para entrar al panel de administración (exige rol admin). */
  sendAdminAccessCode: () =>
    request<CodeSent>('/admin-access/send', { method: 'POST' }),
  verifyAdminAccessCode: (code: string) =>
    request<{ verified: boolean }>('/admin-access/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  uploadPhoto: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ photoUrl: string }>('/photo', { method: 'POST', body: fd });
  },

  updateProfile: (
    reauthToken: string,
    data: Partial<{ nombre: string; apellido: string; rut: string; fechaNacimiento: string }>,
  ) => request<Done>('/profile', { method: 'PATCH', body: JSON.stringify(data), reauthToken }),

  startEmailChange: (reauthToken: string, newEmail: string) =>
    request<CodeSent>('/email/start', { method: 'POST', body: JSON.stringify({ newEmail }), reauthToken }),
  confirmEmailChange: (code: string) =>
    request<Done>('/email/confirm', { method: 'POST', body: JSON.stringify({ code }) }),

  /** Envía al correo de la cuenta un enlace de verificación (vence en 24 h). */
  sendEmailVerify: () => request<CodeSent>('/email/verify/send', { method: 'POST' }),

  changePassword: (reauthToken: string, newPassword: string) =>
    request<Done>('/password', { method: 'POST', body: JSON.stringify({ newPassword }), reauthToken }),

  deleteAccount: (reauthToken: string) =>
    request<Done>('/delete', { method: 'POST', body: JSON.stringify({ confirmText: 'ELIMINAR' }), reauthToken }),
};

/**
 * Confirma el enlace de verificación del correo. Es público (no necesita sesión):
 * el enlace puede abrirse en otro navegador o dispositivo.
 */
export async function confirmEmailVerifyLink(
  uid: string,
  token: string,
): Promise<{ message: string; verified: boolean }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/account/public/email/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, token }),
      cache: 'no-store',
    });
  } catch {
    throw new AccountApiError('No pudimos conectar con el servidor.', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const raw = body?.message;
    const msg = Array.isArray(raw) ? raw[0] : raw;
    throw new AccountApiError(msg || 'No pudimos verificar tu correo.', res.status);
  }
  return body;
}
