import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  InternalServerErrorException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';
import {
  FIRESTORE_QUOTA_ERROR_CODE,
  FIRESTORE_QUOTA_MESSAGE,
  isFirestoreQuotaError,
  isFirestoreQuotaRecentlyExceeded,
  markFirestoreQuotaExceeded,
} from './firestore-quota';

/**
 * Convierte la cuota agotada de Firestore en un 503 claro en vez de un 500 con
 * un stack trace enorme. El resto de errores sigue el manejo normal de Nest.
 */
@Catch()
export class FirestoreQuotaFilter
  extends BaseExceptionFilter
  implements ExceptionFilter
{
  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') {
      return super.catch(exception, host);
    }

    const quotaError = isFirestoreQuotaError(exception);
    // Muchos servicios envuelven el error en InternalServerErrorException y
    // pierden el código. Si la cuota se agotó hace poco, es casi seguro la causa.
    const wrappedQuotaError =
      !quotaError &&
      exception instanceof InternalServerErrorException &&
      isFirestoreQuotaRecentlyExceeded();

    if (!quotaError && !wrappedQuotaError) {
      return super.catch(exception, host);
    }

    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    if (quotaError) {
      markFirestoreQuotaExceeded(`${req.method} ${req.url}`);
    }

    if (res.headersSent) return;
    res.setHeader('Retry-After', '600');
    res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      code: FIRESTORE_QUOTA_ERROR_CODE,
      message: FIRESTORE_QUOTA_MESSAGE,
    });
  }
}
