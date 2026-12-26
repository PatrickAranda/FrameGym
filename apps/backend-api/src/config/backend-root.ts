import * as fs from 'fs';
import * as path from 'path';

/**
 * Carpeta raíz del backend (apps/backend-api), la que contiene su package.json.
 *
 * Se busca subiendo desde el archivo compilado, así funciona igual si la salida
 * queda en dist/ o en dist/src/, y sin depender de la carpeta desde la que se
 * lanza el proceso. Si no se encuentra, se usa la carpeta actual.
 */
function findBackendRoot(): string {
  let dir = __dirname;
  while (true) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

export const BACKEND_ROOT = findBackendRoot();

/** Resuelve una ruta relativa a apps/backend-api (las absolutas se respetan). */
export function fromBackendRoot(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(BACKEND_ROOT, p);
}
