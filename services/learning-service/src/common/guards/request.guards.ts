import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiResponse } from '@lms/types';
import { type HeaderValue, type Request, readHeaderValue } from '../http.js';

export const ROLES_METADATA_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_METADATA_KEY, roles);

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function resolveUserFromHeaders(req: Request): { userId: string; userRole: string } {
  const gatewayUserId = req.headers['x-user-id'] as string | undefined;
  const gatewayUserRole = req.headers['x-user-role'] as string | undefined;
  if (gatewayUserId) {
    return { userId: gatewayUserId, userRole: (gatewayUserRole || '').toLowerCase() };
  }

  const authorization = readHeaderValue(req.headers.authorization).trim();
  if (!authorization.toLowerCase().startsWith('bearer ')) {
    return { userId: '', userRole: '' };
  }

  const payload = decodeJwtPayload(authorization.slice(7).trim());
  if (!payload) {
    return { userId: '', userRole: '' };
  }

  return {
    userId: typeof payload.userId === 'string' ? payload.userId : '',
    userRole: typeof payload.role === 'string' ? payload.role.toLowerCase() : '',
  };
}

function fail(status: HttpStatus, message: string, traceId: string): never {
  const response: ApiResponse<null> = {
    success: false,
    code: status,
    message,
    data: null,
    trace_id: traceId,
  };
  throw new HttpException(response, status);
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const { userId, userRole } = resolveUserFromHeaders(req);
    const traceId = (req.headers['x-trace-id'] as string) || '';

    if (!userId) {
      fail(HttpStatus.UNAUTHORIZED, 'Unauthorized', traceId);
    }

    req.user = { userId, userRole };
    return true;
  }
}

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const userRole = (req.user?.userRole || '').toLowerCase();
    const allowed = roles.map((role) => role.toLowerCase()).includes(userRole);

    if (!allowed) {
      fail(HttpStatus.FORBIDDEN, 'Forbidden', (req.headers['x-trace-id'] as string) || '');
    }

    return true;
  }
}

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const headers = req.headers as Record<string, HeaderValue>;
    const providedSecret = readHeaderValue(headers['x-internal-secret']);
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET || '';
    const traceId = readHeaderValue(headers['x-trace-id']) || 'unknown';

    if (!internalSecret || !providedSecret || providedSecret !== internalSecret) {
      fail(HttpStatus.FORBIDDEN, 'Forbidden - invalid internal secret', traceId);
    }

    const user = resolveUserFromHeaders(req);
    if (user.userId) {
      req.user = user;
    }
    req.internalCaller = readHeaderValue(headers['x-internal-call']);
    return true;
  }
}
