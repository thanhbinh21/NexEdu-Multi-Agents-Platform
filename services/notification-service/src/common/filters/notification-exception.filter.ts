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
export class NotificationExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const traceId = (req.headers['x-trace-id'] as string) || 'unknown';
    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;

    if (statusCode >= 500) {
      logger.error({ traceId, statusCode, method: req.method }, 'REQUEST_FAILED');
      const response: ApiResponse<null> = {
        success: false,
        code: statusCode,
        message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.',
        data: null,
        trace_id: traceId,
      };
      res.status(statusCode).json(response);
      return;
    }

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
          message: 'Không tìm thấy nội dung bạn yêu cầu. Hãy kiểm tra lại rồi thử lại.',
          data: null,
          trace_id: traceId,
        };
        res.status(404).json(response);
        return;
      }
    }

    if (exception instanceof HttpException && statusCode < 500) {
      const response: ApiResponse<null> = {
        success: false,
        code: statusCode,
        message: 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      res.status(statusCode).json(response);
      return;
    }

  }
}
