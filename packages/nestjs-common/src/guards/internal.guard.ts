import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { readHeaderValue, readTraceId, type HeaderValue } from '../http/headers';

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const providedSecret = readHeaderValue(headers['x-internal-secret']);
    const expected = process.env.INTERNAL_SERVICE_SECRET || '';

    if (!expected || !providedSecret || providedSecret !== expected) {
      const body: ApiResponse<null> = {
        success: false,
        code: 403,
        message: 'Forbidden — invalid internal secret',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    return true;
  }
}
