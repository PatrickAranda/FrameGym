import { auth } from '@/lib/firebase';
import { API_BASE_URL } from '@/lib/api-config';

const ATLAS_BASE_URL = (
  process.env.NEXT_PUBLIC_ATLAS_URL || 'http://localhost:8000'
).replace(/\/$/, '');

/** Servicios propios: solo a ellos se les envía el token de la sesión. */
const TRUSTED_BASES = [API_BASE_URL, ATLAS_BASE_URL];

const isTrusted = (url: string) =>
  TRUSTED_BASES.some((base) => url === base || url.startsWith(`${base}/`));

/**
 * `fetch` que agrega el token de Firebase cuando hay sesión. Espera a que
 * Firebase restaure la sesión, para no llamar sin token al recargar la página.
 */
export async function apiFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (isTrusted(url) && !headers.has('Authorization')) {
    await auth.authStateReady();
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(url, { ...init, headers });
}
