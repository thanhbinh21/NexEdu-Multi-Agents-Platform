import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { canonicalRole } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { fetchCurrentAuthUser } from '../lib/auth-client.js';

function authorizationError(status: number, message: string, traceId: string): HttpException {
  const body: ApiResponse<null> = {
    success: false,
    code: status,
    message,
    data: null,
    trace_id: traceId,
  };
  return new HttpException(body, status);
}

function headerValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      user?: { userId?: string; userRole?: string };
    }>();
    const traceId = headerValue(request.headers['x-trace-id']);
    const userId = request.user?.userId?.trim() || headerValue(request.headers['x-user-id']).trim();
    const claimedRole = request.user?.userRole || request.userRole || headerValue(request.headers['x-user-role']);

    if (!userId) {
      throw authorizationError(HttpStatus.UNAUTHORIZED, 'Unauthorized', traceId);
    }

    const current = await fetchCurrentAuthUser(userId, traceId);
    if (current.kind === 'NOT_FOUND') {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Account unavailable; Payment access is restricted', traceId);
    }
    if (current.kind === 'FORBIDDEN') {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Account is not authorized; Payment access is restricted', traceId);
    }
    if (current.kind === 'UNAVAILABLE') {
      logger.warn({ userId, traceId }, 'Payment active-account check failed');
      throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
    }
    const currentRole = canonicalRole(current.user.role);
    if (!['ACTIVE', 'BANNED', 'SUSPENDED'].includes(current.user.status)
      || !['learner', 'creator', 'admin'].includes(currentRole)) {
      throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization data is unavailable', traceId);
    }
    if (current.user.status !== 'ACTIVE') {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Account restricted; Payment access is unavailable', traceId);
    }
    if (!claimedRole || currentRole !== canonicalRole(claimedRole)) {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Account role changed; Payment access is restricted', traceId);
    }

    return true;
  }
}
