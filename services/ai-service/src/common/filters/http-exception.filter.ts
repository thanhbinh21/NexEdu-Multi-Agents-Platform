import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import type { Response, Request } from 'express';
import { logger } from '../../lib/logger';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = (request.headers['x-trace-id'] as string) || '';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      // If the response is already an ApiResponse shape, pass it through
      if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null &&
        'success' in exceptionResponse &&
        'code' in exceptionResponse
      ) {
        response.status(status).json(exceptionResponse);
        return;
      }

      const message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : (exceptionResponse as any)?.message || 'Error';

      response.status(status).json({
        success: false,
        code: status,
        message: Array.isArray(message) ? message[0] : message,
        data: null,
        trace_id: traceId,
      });
      return;
    }

    // Unhandled error
    logger.error({ err: exception, url: request.url, method: request.method }, 'Unhandled error');
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      code: 500,
      message: process.env.NODE_ENV === 'production' ? 'Internal Server Error' : (exception as Error)?.message || 'Internal Server Error',
      data: null,
      trace_id: traceId,
    });
  }
}
