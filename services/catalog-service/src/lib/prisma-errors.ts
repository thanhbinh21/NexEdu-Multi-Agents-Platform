import type { Response } from '../common/http.js';
import { HttpException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/index.js';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';

/**
 * Xu ly loi Prisma tap trung.
 * Chuyen ma loi Prisma thanh HTTP response phu hop.
 *
 * P2002 - Vi pham rang buoc unique (slug, email da ton tai)
 * P2025 - Khong tim thay ban ghi
 * P2003 - Vi pham khoa ngoai
 */
export function handlePrismaError(
  err: unknown,
  res: Response,
  traceId: string,
  context: string,
): Response {
  if (err instanceof HttpException) {
    const status = err.getStatus();
    const resp = err.getResponse();
    const message =
      typeof resp === 'object' && resp !== null && 'message' in resp
        ? Array.isArray((resp as { message: unknown }).message)
          ? ((resp as { message: unknown[] }).message[0] as string)
          : String((resp as { message: unknown }).message)
        : err.message;
    return res.status(status).json({
      success: false,
      code: status,
      message,
      data: null,
      trace_id: traceId,
    });
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    logger.error({ err }, `${context} error`);
    const unavailable: ApiResponse<null> = {
      success: false,
      code: 503,
      message: 'Database temporarily unavailable',
      data: null,
      trace_id: traceId,
    };
    return res.status(503).json(unavailable);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const fields = (err.meta?.target as string[] | undefined)?.join(', ') ?? 'field';
        const conflict: ApiResponse<null> = {
          success: false,
          code: 409,
          message: `Conflict: ${fields} already exists`,
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }
      case 'P2025':
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Record not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      case 'P2003':
        const badRef: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Invalid reference — related record does not exist',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(badRef);
      case 'P2028':
        logger.warn({ traceId, context, code: err.code }, 'Database transaction could not complete');
        return res.status(503).json({
          success: false, code: 503, message: 'Chưa thể lưu thay đổi. Vui lòng tải lại trang rồi thử lại.',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      default:
        break;
    }
  }

  logger.error({ err }, `${context} error`);
  const serverError: ApiResponse<null> = {
    success: false,
    code: 500,
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : `${context}: ${(err as Error)?.message || 'Unknown error'}`,
    data: null,
    trace_id: traceId,
  };
  return res.status(500).json(serverError);
}
