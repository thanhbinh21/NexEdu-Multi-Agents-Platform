import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { ApiResponse } from '@lms/types';
import { readHeaderValue, type Request } from '../http.js';

function hasApiResponseShape(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    'code' in value &&
    'message' in value &&
    'data' in value
  );
}

@Catch()
export class LearningExceptionFilter implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<unknown>();
    const traceId = readHeaderValue(req.headers['x-trace-id']) || 'unknown';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (hasApiResponseShape(body)) {
        this.adapterHost.httpAdapter.reply(res, body, status);
        return;
      }

      const exceptionMessage = typeof body === 'string'
        ? body
        : typeof body === 'object' && body !== null && 'message' in body
          ? Array.isArray(body.message) ? body.message.join('; ') : String(body.message)
          : exception.message;
      const message = status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? 'Internal server error'
        : exceptionMessage || HttpStatus[status] || 'Request failed';
      this.adapterHost.httpAdapter.reply(
        res,
        { success: false, code: status, message, data: null, trace_id: traceId },
        status,
      );
      return;
    }

    this.adapterHost.httpAdapter.reply(
      res,
      { success: false, code: 500, message: 'Internal server error', data: null, trace_id: traceId },
      500,
    );
  }
}
