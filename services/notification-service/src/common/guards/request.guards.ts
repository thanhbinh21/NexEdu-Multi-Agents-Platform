import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';

type GatewayHeaderValue = string | string[] | undefined;

interface GatewayUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
}

function readHeaderValue(value: GatewayHeaderValue): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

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

function readUserContextFromHeaders(headers: Record<string, GatewayHeaderValue>): GatewayUserContext {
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
  res: Response;
  headers: Record<string, GatewayHeaderValue>;
  traceId: string;
} {
  const req = context.switchToHttp().getRequest<Request>();
  const res = context.switchToHttp().getResponse<Response>();
  const headers = req.headers as Record<string, GatewayHeaderValue>;
  return {
    res,
    headers,
    traceId: readHeaderValue(headers['x-trace-id']) || 'unknown',
  };
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { res, headers, traceId } = getHttpContext(context);
    const user = readUserContextFromHeaders(headers);

    if (!user.userId) {
      fail(HttpStatus.UNAUTHORIZED, 'Unauthorized - missing x-user-id header', traceId);
    }

    res.locals.userId = user.userId;
    res.locals.userRole = user.userRole;
    res.locals.userEmail = user.userEmail;
    return true;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { res, headers, traceId } = getHttpContext(context);
    const user = readUserContextFromHeaders(headers);
    const userRole = user.userRole.toUpperCase();

    if (!user.userId) {
      fail(HttpStatus.UNAUTHORIZED, 'Unauthorized - missing x-user-id header', traceId);
    }

    if (userRole !== 'ADMIN') {
      fail(HttpStatus.FORBIDDEN, 'Forbidden - admin access required', traceId);
    }

    res.locals.userId = user.userId;
    res.locals.userRole = userRole;
    res.locals.userEmail = user.userEmail;
    return true;
  }
}

@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { res, headers, traceId } = getHttpContext(context);
    const providedSecret = readHeaderValue(headers['x-internal-secret']);
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET || '';

    if (!internalSecret || !providedSecret || providedSecret !== internalSecret) {
      fail(HttpStatus.FORBIDDEN, 'Forbidden - invalid internal secret', traceId);
    }

    res.locals.internalCaller = readHeaderValue(headers['x-internal-call']);
    return true;
  }
}
