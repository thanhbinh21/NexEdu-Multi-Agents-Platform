import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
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

    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;
    if (statusCode >= 500) {
      logger.error({ traceId, statusCode, method: request.method }, 'REQUEST_FAILED');
      response.status(statusCode).json({ success: false, code: statusCode,
        message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.', data: null, trace_id: traceId });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (
        typeof exceptionResponse === 'object'
        && exceptionResponse !== null
        && 'success' in exceptionResponse
        && 'code' in exceptionResponse
      ) {
        const retryAfter = (exceptionResponse as { data?: { retryAfterSeconds?: unknown } }).data?.retryAfterSeconds;
        if (status === 429 && typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
          response.setHeader('Retry-After', String(Math.ceil(retryAfter)));
        }
        response.status(status).json(exceptionResponse);
        return;
      }

      response.status(status).json({
        success: false,
        code: status,
        message: status === 401 ? 'Vui lòng đăng nhập lại để tiếp tục.'
          : status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
          : status === 404 ? 'Không tìm thấy nội dung bạn yêu cầu.'
          : 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
        data: null,
        trace_id: traceId,
      });
      return;
    }
  }
}

/** Alias for services that imported HttpExceptionFilter by name. */
export { ApiExceptionFilter as HttpExceptionFilter };
