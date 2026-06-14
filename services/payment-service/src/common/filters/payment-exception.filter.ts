import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';

function hasApiResponseShape(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    'code' in value &&
    'message' in value &&
    'data' in value &&
    'trace_id' in value
  );
}

@Catch()
export class PaymentExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const traceId = (req.headers['x-trace-id'] as string) || '';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (hasApiResponseShape(body)) {
        res.status(status).json(body);
        return;
      }

      if (status === HttpStatus.NOT_FOUND) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: `Route not found: ${req.method} ${req.url}`,
          data: null,
          trace_id: traceId,
        };
        res.status(404).json(response);
        return;
      }
    }

    logger.error({ err: exception, url: req.url, method: req.method }, 'Unhandled error');
    const response: ApiResponse<null> = {
      success: false,
      code: 500,
      message: process.env.NODE_ENV === 'production'
        ? 'Internal Server Error'
        : exception instanceof Error
          ? exception.message
          : 'Internal server error',
      data: null,
      trace_id: traceId,
    };
    res.status(500).json(response);
  }
}
