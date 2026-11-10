import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { logger, safeLogTraceId } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { readHeaderValue } from '../http/headers';

export function isApiErrorResponse(value: unknown, statusCode: number): value is ApiResponse<unknown> {
  return typeof value === 'object'
    && value !== null
    && 'success' in value && value.success === false
    && 'code' in value && value.code === statusCode
    && 'message' in value && typeof value.message === 'string'
    && 'data' in value
    && 'trace_id' in value && typeof value.trace_id === 'string';
}

export function safeHttpExceptionMessage(statusCode: number): string {
  if (statusCode === 401) return 'Vui lòng đăng nhập lại để tiếp tục.';
  if (statusCode === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (statusCode === 404) return 'Không tìm thấy nội dung bạn yêu cầu.';
  return 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.';
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const logTraceId = safeLogTraceId(request.headers['x-trace-id']);

    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;
    if (statusCode >= 500) {
      logger.error({ errorCode: 'REQUEST_FAILED', ...(logTraceId ? { traceId: logTraceId } : {}), statusCode, method: request.method }, 'REQUEST_FAILED');
      response.status(statusCode).json({ success: false, code: statusCode,
        message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.', data: null, trace_id: traceId });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (isApiErrorResponse(exceptionResponse, status)) {
        const retryAfter = typeof exceptionResponse.data === 'object' && exceptionResponse.data !== null
          ? (exceptionResponse.data as { retryAfterSeconds?: unknown }).retryAfterSeconds
          : undefined;
        if (status === 429 && typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
          response.setHeader('Retry-After', String(Math.ceil(retryAfter)));
        }
        response.status(status).json(exceptionResponse);
        return;
      }

      response.status(status).json({
        success: false,
        code: status,
        message: safeHttpExceptionMessage(status),
        data: null,
        trace_id: traceId,
      });
      return;
    }
  }
}

/** Alias for services that imported HttpExceptionFilter by name. */
export { ApiExceptionFilter as HttpExceptionFilter };
