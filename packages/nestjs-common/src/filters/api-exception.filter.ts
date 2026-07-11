import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { logger } from '@lms/logger';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = (request.headers['x-trace-id'] as string) || '';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (
        typeof exceptionResponse === 'object'
        && exceptionResponse !== null
        && 'success' in exceptionResponse
        && 'code' in exceptionResponse
      ) {
        response.status(status).json(exceptionResponse);
        return;
      }

      const message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : (exceptionResponse as { message?: string | string[] })?.message || 'Error';

      response.status(status).json({
        success: false,
        code: status,
        message: Array.isArray(message) ? message[0] : message,
        data: null,
        trace_id: traceId,
      });
      return;
    }

    logger.error({ err: exception, url: request.url, method: request.method }, 'Unhandled error');
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      code: 500,
      message:
        process.env.NODE_ENV === 'production'
          ? 'Internal Server Error'
          : (exception as Error)?.message || 'Internal Server Error',
      data: null,
      trace_id: traceId,
    });
  }
}

/** Alias for services that imported HttpExceptionFilter by name. */
export { ApiExceptionFilter as HttpExceptionFilter };
