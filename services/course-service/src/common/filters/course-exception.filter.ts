import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { readHeaderValue, type Request } from '../http.js';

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
export class CourseExceptionFilter implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<unknown>();
    const traceId = readHeaderValue(req.headers['x-trace-id']);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (hasApiResponseShape(body)) {
        this.adapterHost.httpAdapter.reply(res, body, status);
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
        this.adapterHost.httpAdapter.reply(res, response, 404);
        return;
      }
    }

    if (isPayloadTooLargeError(exception)) {
      const response: ApiResponse<null> = {
        success: false,
        code: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Request body exceeds the Course service limit',
        data: null,
        trace_id: traceId,
      };
      this.adapterHost.httpAdapter.reply(res, response, HttpStatus.PAYLOAD_TOO_LARGE);
      return;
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
    this.adapterHost.httpAdapter.reply(res, response, 500);
  }
}

function isPayloadTooLargeError(exception: unknown): boolean {
  return typeof exception === 'object' && exception !== null
    && 'status' in exception && exception.status === HttpStatus.PAYLOAD_TOO_LARGE
    && 'type' in exception && exception.type === 'entity.too.large';
}
