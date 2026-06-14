import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';

function readHeaderValue(value: string | string[] | undefined): string {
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

function extractTokenFromCookie(headers: Record<string, string | string[] | undefined>): string | null {
  const cookie = readHeaderValue(headers.cookie);
  if (!cookie) return null;
  const match = cookie.match(/accessToken=([^;]+)/);
  return match ? match[1].trim() : null;
}

function readUserIdFromHeaders(headers: Record<string, string | string[] | undefined>): string {
  const headerId = readHeaderValue(headers['x-user-id']);
  if (headerId) return headerId;

  const auth = readHeaderValue(headers.authorization);
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    const payload = decodeJwtPayload(token);
    if (payload) return (payload.userId as string) || (payload.user_id as string) || '';
  }

  const cookieToken = extractTokenFromCookie(headers);
  if (cookieToken) {
    const payload = decodeJwtPayload(cookieToken);
    if (payload) return (payload.userId as string) || (payload.user_id as string) || '';
  }

  return '';
}

function readUserRoleFromHeaders(headers: Record<string, string | string[] | undefined>): string {
  const headerRole = readHeaderValue(headers['x-user-role']);
  if (headerRole) return headerRole;

  const auth = readHeaderValue(headers.authorization);
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    const payload = decodeJwtPayload(token);
    if (payload) return (payload.role as string) || (payload.user_role as string) || '';
  }

  const cookieToken = extractTokenFromCookie(headers);
  if (cookieToken) {
    const payload = decodeJwtPayload(cookieToken);
    if (payload) return (payload.role as string) || (payload.user_role as string) || '';
  }

  return '';
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const headers = request.headers as Record<string, string | string[] | undefined>;
    const userId = readUserIdFromHeaders(headers);

    if (!userId) {
      throw new HttpException(
        {
          success: false,
          code: 401,
          message: 'Unauthorized — missing x-user-id header',
          data: null,
          trace_id: readHeaderValue(headers['x-trace-id']) || 'unknown',
        } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Store userId and userRole on request for downstream use
    (request as any).userId = userId;
    (request as any).userRole = readUserRoleFromHeaders(headers);

    return true;
  }
}
