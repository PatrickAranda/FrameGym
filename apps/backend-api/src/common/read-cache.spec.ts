import {
  cachedRead,
  invalidateReadCache,
  readCacheInvalidationMiddleware,
} from './read-cache';

describe('cachedRead', () => {
  beforeEach(() => invalidateReadCache());

  it('reutiliza el resultado dentro del TTL', async () => {
    const loader = jest.fn().mockResolvedValue('a');
    await cachedRead('k', 60_000, loader);
    await cachedRead('k', 60_000, loader);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('comparte una lectura en curso entre llamadas simultáneas', async () => {
    const loader = jest.fn().mockResolvedValue('a');
    await Promise.all([
      cachedRead('k', 60_000, loader),
      cachedRead('k', 60_000, loader),
    ]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('vuelve a leer después de una petición que modifica datos', async () => {
    const loader = jest.fn().mockResolvedValue('a');
    await cachedRead('k', 60_000, loader);
    readCacheInvalidationMiddleware(
      { method: 'POST' },
      { on: () => {} },
      () => {},
    );
    await cachedRead('k', 60_000, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('no guarda errores', async () => {
    const loader = jest
      .fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue('ok');
    await expect(cachedRead('k', 60_000, loader)).rejects.toThrow('x');
    await expect(cachedRead('k', 60_000, loader)).resolves.toBe('ok');
  });
});
