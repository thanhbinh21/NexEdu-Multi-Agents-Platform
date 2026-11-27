import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { isApiErrorResponse } from '@lms/nestjs-common';
import { logger, safeLogTraceId } from '@lms/logger';
import type { ApiResponse } from '@lms/types';

@Catch()
export class NotificationExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const traceId = (req.headers['x-trace-id'] as string) || 'unknown';
    const logTraceId = safeLogTraceId(req.headers['x-trace-id']);
    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;

    if (statusCode >= 500) {
      logger.error({ errorCode: 'REQUEST_FAILED', ...(logTraceId ? { traceId: logTraceId } : {}), statusCode, method: req.method }, 'REQUEST_FAILED');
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

      if (isApiErrorResponse(body, status)) {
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
