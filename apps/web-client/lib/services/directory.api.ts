// Directorio público de atletas (solo nombre, usuario, bio, foto y entrenamientos).
// Reemplaza la lectura de la colección `users` completa desde el navegador.

import { auth } from '@/lib/firebase';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export interface DirectoryEntry {
  uid: string;
  nombre: string;
  apellido: string;
  displayName: string;
  username: string;
  biografia: string;
  photoUrl: string;
  workoutsCount: number;
}

export async function fetchDirectory(): Promise<DirectoryEntry[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const token = await user.getIdToken();
  const res = await apiFetch(`${API_URL}/community/directory`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`directory ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/**
 * Carga el directorio ahora y lo refresca cada `intervalMs` y al volver a la
 * pestaña. Devuelve una función para detenerlo (igual que `onSnapshot`).
 */
export function watchDirectory(
  onData: (list: DirectoryEntry[]) => void,
  intervalMs = 5 * 60_000,
): () => void {
  let stopped = false;
  const load = () =>
    fetchDirectory()
      .then((list) => {
        if (!stopped) onData(list);
      })
      .catch(() => {});
  load();
  const timer = setInterval(load, intervalMs);
  const onVisible = () => {
    if (document.visibilityState === 'visible') load();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
