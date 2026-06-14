import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';

function readHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const headers = request.headers as Record<string, string | string[] | undefined>;
    const traceId = readHeaderValue(headers['x-trace-id']) || 'unknown';
    const providedSecret = readHeaderValue(headers['x-internal-secret']);

    if (!providedSecret || providedSecret !== process.env.INTERNAL_SERVICE_SECRET) {
      throw new HttpException(
        {
          success: false,
          code: 403,
          message: 'Forbidden — invalid internal secret',
          data: null,
          trace_id: traceId,
        } as ApiResponse<null>,
        HttpStatus.FORBIDDEN,
      );
    }

    return true;
  }
}
