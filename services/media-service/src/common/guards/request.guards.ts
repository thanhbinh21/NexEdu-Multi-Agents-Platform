import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { StorageService } from '../../storage/storage.service.js';

type GatewayHeaderValue = string | string[] | undefined;

interface GatewayUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
}

export const ROLES_METADATA_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_METADATA_KEY, roles);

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
  req: Request;
  res: Response;
  headers: Record<string, GatewayHeaderValue>;
  traceId: string;
} {
  const req = context.switchToHttp().getRequest<Request>();
  const res = context.switchToHttp().getResponse<Response>();
  const headers = req.headers as Record<string, GatewayHeaderValue>;
  return {
    req,
    res,
    headers,
    traceId: readHeaderValue(headers['x-trace-id']) || '',
  };
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { res, headers, traceId } = getHttpContext(context);
    const user = readUserContextFromHeaders(headers);

    if (!user.userId) {
      fail(HttpStatus.UNAUTHORIZED, 'Unauthorized - missing x-user-id header', traceId || 'unknown');
    }

    res.locals.userId = user.userId;
    res.locals.userRole = user.userRole;
    res.locals.userEmail = user.userEmail;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const { res, traceId } = getHttpContext(context);
    const userRole = ((res.locals.userRole as string) || '').toLowerCase();
    const allowed = roles.some((role) => role.toLowerCase() === userRole);

    if (!allowed) {
      fail(HttpStatus.FORBIDDEN, `Forbidden - required role: ${roles.join(' or ')}`, traceId);
    }

    return true;
  }
}

@Injectable()
export class LocalUploadRoutesGuard implements CanActivate {
  constructor(private readonly storageService: StorageService) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.storageService.shouldEnableLocalRoutes()) return true;

    const { req, traceId } = getHttpContext(context);
    fail(HttpStatus.NOT_FOUND, `Route ${req.method} ${req.path} not found`, traceId || 'unknown');
  }
}
