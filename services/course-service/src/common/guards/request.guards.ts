import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiResponse } from '@lms/types';
import { type HeaderValue, type Request, readHeaderValue } from '../http.js';

interface GatewayUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
}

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

function readUserContextFromHeaders(headers: Record<string, HeaderValue>): GatewayUserContext {
  const gatewayUserId = readHeaderValue(headers['x-user-id']);
  const gatewayUserRole = readHeaderValue(headers['x-user-role']);
  const gatewayUserEmail = readHeaderValue(headers['x-user-email']);

  if (gatewayUserId) {
    return {
      userId: gatewayUserId,
      userRole: gatewayUserRole,
      userEmail: gatewayUserEmail,
    };
  }

  const authorization = readHeaderValue(headers.authorization);
  if (!authorization || !authorization.toLowerCase().startsWith('bearer ')) {
    return { userId: '', userRole: '', userEmail: '' };
  }

  const token = authorization.slice(7).trim();
  const payload = decodeJwtPayload(token);
  if (!payload) return { userId: '', userRole: '', userEmail: '' };

  return {
    userId: typeof payload.userId === 'string' ? payload.userId : '',
    userRole: typeof payload.role === 'string' ? payload.role : '',
    userEmail: typeof payload.email === 'string' ? payload.email : '',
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

function getHttpContext(context: ExecutionContext): {
  req: Request;
  headers: Record<string, HeaderValue>;
  traceId: string;
} {
  const req = context.switchToHttp().getRequest<Request>();
  const headers = req.headers;
  return {
    req,
    headers,
    traceId: readHeaderValue(headers['x-trace-id']) || '',
  };
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { req, headers, traceId } = getHttpContext(context);
    const user = readUserContextFromHeaders(headers);

    if (!user.userId) {
      fail(HttpStatus.UNAUTHORIZED, 'Unauthorized - missing x-user-id header', traceId || 'unknown');
    }

    req.user = user;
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

    const { req, traceId } = getHttpContext(context);
    const userRole = (req.user?.userRole || '').toLowerCase();
    const allowed = roles.some((role) => role.toLowerCase() === userRole);

    if (!allowed) {
      fail(HttpStatus.FORBIDDEN, `Forbidden - required role: ${roles.join(' or ')}`, traceId);
    }

    return true;
  }
}

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { req, headers, traceId } = getHttpContext(context);
    const providedSecret = readHeaderValue(headers['x-internal-secret']);
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET || '';

    if (!internalSecret || !providedSecret || providedSecret !== internalSecret) {
      fail(HttpStatus.FORBIDDEN, 'Forbidden - invalid internal secret', traceId || 'unknown');
    }

    const user = readUserContextFromHeaders(headers);
    if (user.userId) {
      req.user = user;
    }
    req.internalCaller = readHeaderValue(headers['x-internal-call']);
    return true;
  }
}
