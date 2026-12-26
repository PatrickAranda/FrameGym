// Caché en memoria para lecturas de Firestore que se repiten mucho
// (catálogos, clases, chats, lista de coaches). Cada polling del frontend
// leía colecciones completas; con esto se lee una vez por intervalo.
//
// Cualquier petición que modifica datos (POST/PUT/PATCH/DELETE) vacía la
// caché completa (ver `readCacheInvalidationMiddleware`), así lo que se
// escribe a través del backend se ve de inmediato.

interface Entry {
  at: number;
  ttl: number;
  value?: unknown;
  inFlight?: Promise<unknown>;
}

const store = new Map<string, Entry>();
let generation = 0;

export const TTL = {
  /** Catálogos que casi no cambian (ejercicios, sucursales). */
  catalog: 30 * 60 * 1000,
  /** Datos que cambian con escrituras del backend (clases, chats, usuarios). */
  live: 15 * 60 * 1000,
  /** Métricas de admin. */
  metrics: 2 * 60 * 1000,
};

export async function cachedRead<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.value !== undefined && now - hit.at < hit.ttl) {
    return hit.value as T;
  }
  if (hit?.inFlight) return hit.inFlight as Promise<T>;

  const gen = generation;
  const inFlight = loader().then(
    (value) => {
      // Si hubo una escritura mientras leíamos, no guardamos el dato viejo.
      if (gen === generation) {
        store.set(key, { at: Date.now(), ttl: ttlMs, value });
      } else {
        store.delete(key);
      }
      return value;
    },
    (err: unknown) => {
      store.delete(key);
      throw err;
    },
  );
  store.set(key, { at: now, ttl: ttlMs, inFlight });
  return inFlight;
}

export function invalidateReadCache(): void {
  generation++;
  store.clear();
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function readCacheInvalidationMiddleware(
  req: { method: string },
  res: { on: (event: string, cb: () => void) => void },
  next: () => void,
): void {
  if (MUTATING.has(req.method)) {
    invalidateReadCache();
    res.on('finish', invalidateReadCache);
  }
  next();
}
