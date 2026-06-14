import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus } from '@nestjs/common';
import type { Response, Request } from 'express';
import { Prisma } from '../../generated/prisma';
import { logger } from '../../lib/logger';

@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientInitializationError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = (request.headers['x-trace-id'] as string) || '';

    if (exception instanceof Prisma.PrismaClientInitializationError) {
      logger.error({ err: exception }, 'Prisma initialization error');
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: 503,
        message: 'Database temporarily unavailable',
        data: null,
        trace_id: traceId,
      });
      return;
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': {
          const fields = (exception.meta?.target as string[] | undefined)?.join(', ') ?? 'field';
          response.status(HttpStatus.CONFLICT).json({
            success: false,
            code: 409,
            message: `Conflict: ${fields} already exists`,
            data: null,
            trace_id: traceId,
          });
          return;
        }
        case 'P2025':
          response.status(HttpStatus.NOT_FOUND).json({
            success: false,
            code: 404,
            message: 'Record not found',
            data: null,
            trace_id: traceId,
          });
          return;
        default:
          break;
      }
    }

    logger.error({ err: exception }, 'Prisma error');
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      code: 500,
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : (exception as Error)?.message || 'Unknown error',
      data: null,
      trace_id: traceId,
    });
  }
}
