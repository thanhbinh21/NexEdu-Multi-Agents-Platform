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
    const statusCode = exception instanceof HttpException
      ? exception.getStatus()
      : isPayloadTooLargeError(exception) ? HttpStatus.PAYLOAD_TOO_LARGE : 500;

    if (statusCode >= 500) {
      logger.error({ traceId, statusCode, method: req.method }, 'REQUEST_FAILED');
      const response: ApiResponse<null> = {
        success: false,
        code: statusCode,
        message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.',
        data: null,
        trace_id: traceId,
      };
      this.adapterHost.httpAdapter.reply(res, response, statusCode);
      return;
    }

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
          message: 'Không tìm thấy nội dung bạn yêu cầu. Hãy kiểm tra lại rồi thử lại.',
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
        message: 'Yêu cầu có dung lượng quá lớn. Hãy giảm kích thước rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      this.adapterHost.httpAdapter.reply(res, response, HttpStatus.PAYLOAD_TOO_LARGE);
      return;
    }

    if (exception instanceof HttpException && statusCode < 500) {
      const response: ApiResponse<null> = {
        success: false,
        code: statusCode,
        message: 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      this.adapterHost.httpAdapter.reply(res, response, statusCode);
      return;
    }

  }
}

function isPayloadTooLargeError(exception: unknown): boolean {
  return typeof exception === 'object' && exception !== null
    && 'status' in exception && exception.status === HttpStatus.PAYLOAD_TOO_LARGE
    && 'type' in exception && exception.type === 'entity.too.large';
}
