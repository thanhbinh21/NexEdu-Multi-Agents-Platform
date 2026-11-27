import { Response } from 'express';
import { Prisma } from '../generated/prisma/index.js';
import { logger, safeLogTraceId } from '@lms/logger';
import type { ApiResponse } from '@lms/types';

/**
 * Xu ly loi Prisma tap trung cho media-service.
 * Map ma loi Prisma sang HTTP response phu hop.
 */
export function handlePrismaError(
  err: unknown,
  res: Response,
  traceId: string,
  context: string,
): Response {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const conflict: ApiResponse<null> = {
          success: false, code: 409,
          message: 'Thông tin này đã tồn tại. Hãy kiểm tra lại rồi thử lại.',
          data: null, trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }
      case 'P2025': {
        const notFound: ApiResponse<null> = {
          success: false, code: 404,
          message: 'Không tìm thấy ảnh hoặc tệp bạn yêu cầu.',
          data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }
      case 'P2003': {
        const badRef: ApiResponse<null> = {
          success: false, code: 400,
          message: 'Thông tin liên quan không hợp lệ. Hãy kiểm tra lại rồi thử lại.',
          data: null, trace_id: traceId,
        };
        return res.status(400).json(badRef);
      }
      default:
        break;
    }
  }

  const errorType = err instanceof Prisma.PrismaClientKnownRequestError
    ? 'PRISMA_KNOWN_REQUEST'
    : err instanceof Prisma.PrismaClientUnknownRequestError
      ? 'PRISMA_UNKNOWN_REQUEST'
      : err instanceof Prisma.PrismaClientInitializationError
        ? 'PRISMA_INITIALIZATION'
        : err instanceof Prisma.PrismaClientValidationError
          ? 'PRISMA_VALIDATION'
          : err instanceof Error
            ? 'ERROR'
            : 'UNKNOWN';
  const prismaCode = err instanceof Prisma.PrismaClientKnownRequestError
    && /^P\d{4}$/.test(err.code)
    ? err.code
    : undefined;
  const operation = context === 'requestPresignedUpload'
    ? 'UPLOAD_PRESIGN'
    : context === 'registerExternalMedia'
      ? 'REGISTER_EXTERNAL_MEDIA'
      : context === 'confirmUpload'
        ? 'CONFIRM_UPLOAD'
        : 'OTHER';
  const logTraceId = safeLogTraceId(traceId);
  logger.error({
    errorCode: 'MEDIA_REQUEST_FAILED',
    ...(logTraceId ? { traceId: logTraceId } : {}),
    operation,
    errorType,
    ...(prismaCode ? { prismaCode } : {}),
  }, 'Media request failed');
  const serverError: ApiResponse<null> = {
    success: false, code: 500,
    message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.',
    data: null, trace_id: traceId,
  };
  return res.status(500).json(serverError);
}
