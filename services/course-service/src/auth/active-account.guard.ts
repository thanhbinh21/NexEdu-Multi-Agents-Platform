import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { internalHeaders } from '@lms/nestjs-common';
import type { Request } from '../common/http.js';
import { readHeaderValue } from '../common/http.js';
import { fetchWithTimeout } from '../lib/http.js';

const AUTH_SERVICE_URL = () => (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
const AUTH_TIMEOUT_MS = 8_000;
const ACCOUNT_STATUSES = ['ACTIVE', 'BANNED', 'SUSPENDED'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const userId = request.user?.userId?.trim() || readHeaderValue(request.headers['x-user-id']).trim();

    if (!userId) throw authorizationError(HttpStatus.UNAUTHORIZED, 'Unauthorized', traceId);

    try {
      const response = await fetchWithTimeout(
        `${AUTH_SERVICE_URL()}/internal/users/${encodeURIComponent(userId)}`,
        { headers: internalHeaders('course-service', traceId) },
        AUTH_TIMEOUT_MS,
      );

      if (response.status === HttpStatus.NOT_FOUND) {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account unavailable; Course access is restricted', traceId);
      }
      if (!response.ok) {
        throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
      }

      const payload: unknown = await response.json();
      const data = isRecord(payload) && payload.success === true && payload.code === response.status && isRecord(payload.data)
        ? payload.data
        : null;
      if (
        !data
        || data.id !== userId
        || typeof data.status !== 'string'
        || !ACCOUNT_STATUSES.includes(data.status)
      ) {
        throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization data is unavailable', traceId);
      }
      if (data.status !== 'ACTIVE') {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account restricted; Course access is unavailable', traceId);
      }

      return true;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
    }
  }
}
