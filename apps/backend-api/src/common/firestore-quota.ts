// Utilidades para detectar y reaccionar a la cuota agotada de Firestore
// (gRPC código 8 = RESOURCE_EXHAUSTED, "Quota exceeded.").
//
// En el plan gratuito (Spark) Firestore permite 50.000 lecturas y 20.000
// escrituras por día. Cuando se agotan, TODAS las llamadas fallan hasta que la
// cuota se reinicia (medianoche hora del Pacífico) o se activa el plan Blaze.

const RESOURCE_EXHAUSTED = 8;

// Ventana durante la cual asumimos que un error 500 genérico se debe a la
// cuota agotada (muchos servicios envuelven el error original y pierden el código).
const TRIPPED_WINDOW_MS = 5 * 60 * 1000;

let lastQuotaErrorAt = 0;
let lastWarningAt = 0;

interface ErrorLike {
  code?: unknown;
  message?: unknown;
  cause?: unknown;
}

export function isFirestoreQuotaError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current !== 'object') return false;
    const e = current as ErrorLike;
    if (e.code === RESOURCE_EXHAUSTED || e.code === 'resource-exhausted') {
      return true;
    }
    const msg = typeof e.message === 'string' ? e.message : '';
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded')) {
      return true;
    }
    current = e.cause;
  }
  return false;
}

/** Registra que la cuota está agotada y muestra un único aviso corto cada 5 min. */
export function markFirestoreQuotaExceeded(context: string): void {
  const now = Date.now();
  lastQuotaErrorAt = now;
  if (now - lastWarningAt > TRIPPED_WINDOW_MS) {
    lastWarningAt = now;
    console.warn(
      `[Firestore] Cuota diaria agotada (RESOURCE_EXHAUSTED) en "${context}". ` +
        'La app responderá 503 hasta que se reinicie la cuota (medianoche hora del Pacífico) ' +
        'o se active el plan Blaze. Revisa: Firebase Console > Firestore > Uso.',
    );
  }
}

/** true si vimos un error de cuota hace poco (los 500 genéricos probablemente son por eso). */
export function isFirestoreQuotaRecentlyExceeded(): boolean {
  return Date.now() - lastQuotaErrorAt < TRIPPED_WINDOW_MS;
}

export const FIRESTORE_QUOTA_ERROR_CODE = 'FIRESTORE_QUOTA_EXCEEDED';
export const FIRESTORE_QUOTA_MESSAGE =
  'La base de datos alcanzó su límite diario de uso. Vuelve a intentarlo más tarde.';
