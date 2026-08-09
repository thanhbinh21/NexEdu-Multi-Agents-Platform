import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import {
  readHeaderValue,
  readTraceId,
  readUserContextFromHeaders,
  type HeaderValue,
} from '../http/headers';

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      userEmail?: string;
      user?: { userId: string; userRole: string; userEmail: string };
      internalCaller?: string;
    }>();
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

    // Optional user context when internal caller also forwards gateway headers.
    const user = readUserContextFromHeaders(headers);
    if (user.userId) {
      request.userId = user.userId;
      request.userRole = user.userRole;
      request.userEmail = user.userEmail;
      request.user = user;
    }
    request.internalCaller = readHeaderValue(headers['x-internal-call']);
    return true;
  }
}
