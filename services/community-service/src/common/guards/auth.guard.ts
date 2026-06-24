import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { type HeaderValue, readHeaderValue } from '../http';
import { Request } from 'express';

interface GatewayUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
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

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { user?: GatewayUserContext }>();
    const headers = req.headers as Record<string, HeaderValue>;
    const user = readUserContextFromHeaders(headers);

    if (!user.userId) {
      const traceId = readHeaderValue(headers['x-trace-id']) || 'unknown';
      const response: ApiResponse<null> = {
        success: false,
        code: 401,
        message: 'Unauthorized - missing x-user-id header',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(response, HttpStatus.UNAUTHORIZED);
    }

    req.user = user;
    return true;
  }
}
