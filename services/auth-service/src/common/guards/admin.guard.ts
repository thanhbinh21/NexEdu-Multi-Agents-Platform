import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';

function readHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const headers = request.headers as Record<string, string | string[] | undefined>;
    const traceId = readHeaderValue(headers['x-trace-id']) || 'unknown';
    const userId = (request as any).userId || readHeaderValue(headers['x-user-id']);
    const userRole = (request as any).userRole || readHeaderValue(headers['x-user-role']);

    if (!userId) {
      throw new HttpException(
        { success: false, code: 401, message: 'Unauthorized', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (userRole !== 'ADMIN') {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden — admin only', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.FORBIDDEN,
      );
    }

    (request as any).userId = userId;
    (request as any).userRole = userRole;
    return true;
  }
}
