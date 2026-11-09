import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { isApiErrorResponse, safeHttpExceptionMessage } from '@lms/nestjs-common';
import { logger, safeLogTraceId } from '@lms/logger';
import { readHeaderValue, type Request } from '../http.js';

@Catch()
export class LearningExceptionFilter implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<unknown>();
    const traceId = readHeaderValue(req.headers['x-trace-id']) || 'unknown';
    const statusCode = exception instanceof HttpException ? exception.getStatus() : 500;

    if (statusCode >= 500) {
      const logTraceId = safeLogTraceId(req.headers['x-trace-id']);
      logger.error({ errorCode: 'REQUEST_FAILED', ...(logTraceId ? { traceId: logTraceId } : {}), statusCode, method: req.method }, 'REQUEST_FAILED');
      this.adapterHost.httpAdapter.reply(
        res,
        { success: false, code: statusCode, message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.', data: null, trace_id: traceId },
        statusCode,
      );
      return;
    }

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (isApiErrorResponse(body, statusCode)) {
        this.adapterHost.httpAdapter.reply(res, body, statusCode);
        return;
      }
    }

    this.adapterHost.httpAdapter.reply(
      res,
      { success: false, code: statusCode, message: safeHttpExceptionMessage(statusCode), data: null, trace_id: traceId },
      statusCode,
    );
  }
}
