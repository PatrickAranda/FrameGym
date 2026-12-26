// Caché en memoria (por pestaña) para colecciones que casi no cambian:
// catálogo de ejercicios, sucursales, perfiles de comunidad.
// Antes cada página volvía a leer la colección completa al montarse, y en
// Next.js cada navegación vuelve a montar la página.

import {
  collection,
  getDocs,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

type CachedSnap = {
  docs: QueryDocumentSnapshot<DocumentData>[];
  size: number;
  empty: boolean;
  forEach: (cb: (d: QueryDocumentSnapshot<DocumentData>) => void) => void;
};

const DEFAULT_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; promise: Promise<CachedSnap> }>();

export function getDocsCached(
  collectionName: string,
  ttlMs: number = DEFAULT_TTL_MS,
): Promise<CachedSnap> {
  const hit = cache.get(collectionName);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise;

  const promise = getDocs(collection(db, collectionName)).then((snap) => {
    const docs = snap.docs;
    return {
      docs,
      size: docs.length,
      empty: docs.length === 0,
      forEach: (cb: (d: QueryDocumentSnapshot<DocumentData>) => void) =>
        docs.forEach(cb),
    };
  });
  cache.set(collectionName, { at: Date.now(), promise });
  promise.catch(() => cache.delete(collectionName));
  return promise;
}

/** Olvida una colección cacheada (por ejemplo, después de editarla). */
export function invalidateDocsCache(collectionName?: string) {
  if (collectionName) cache.delete(collectionName);
  else cache.clear();
}
