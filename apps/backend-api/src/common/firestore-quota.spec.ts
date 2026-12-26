import { ArgumentsHost, InternalServerErrorException } from '@nestjs/common';
import { FirestoreQuotaFilter } from './firestore-quota.filter';
import {
  FIRESTORE_QUOTA_ERROR_CODE,
  isFirestoreQuotaError,
} from './firestore-quota';

function quotaError() {
  return Object.assign(new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.'), {
    code: 8,
  });
}

function httpHost() {
  const res = {
    headersSent: false,
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', url: '/x' }),
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;
  return { host, res };
}

describe('isFirestoreQuotaError', () => {
  it('detecta el error gRPC 8 de Firestore', () => {
    expect(isFirestoreQuotaError(quotaError())).toBe(true);
  });
  it('detecta el error dentro de cause', () => {
    expect(isFirestoreQuotaError(new Error('x', { cause: quotaError() }))).toBe(
      true,
    );
  });
  it('ignora otros errores', () => {
    expect(isFirestoreQuotaError(new Error('otro'))).toBe(false);
    expect(isFirestoreQuotaError(null)).toBe(false);
  });
});

describe('FirestoreQuotaFilter', () => {
  beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));

  it('responde 503 con código claro ante cuota agotada', () => {
    const { host, res } = httpHost();
    new FirestoreQuotaFilter().catch(quotaError(), host);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: FIRESTORE_QUOTA_ERROR_CODE }),
    );
  });

  it('trata un 500 genérico como cuota si la cuota se agotó hace poco', () => {
    const { host, res } = httpHost();
    new FirestoreQuotaFilter().catch(new InternalServerErrorException(), host);
    expect(res.status).toHaveBeenCalledWith(503);
  });
});
