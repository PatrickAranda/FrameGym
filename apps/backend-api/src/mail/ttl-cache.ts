/**
 * Caché en memoria con vencimiento. Sirve para no repetir lecturas de
 * Firestore (por ejemplo, la lista de correos de una sede) cuando un coach
 * crea, inicia y cierra varias clases seguidas.
 */
export class TtlCache<T> {
  private readonly store = new Map<string, { at: number; value: T }>();
  constructor(private readonly ttlMs: number) {}

  async get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.value;
    const value = await load();
    this.store.set(key, { at: Date.now(), value });
    return value;
  }

  clear() {
    this.store.clear();
  }
}
