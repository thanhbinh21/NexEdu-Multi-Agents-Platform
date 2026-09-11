import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { readHeaderValue, readTraceId, readUserContextFromHeaders, type HeaderValue } from '../http/headers';

export const ROLES_METADATA_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_METADATA_KEY, roles);

/** Canonical account vocabulary with legacy aliases during the role migration. */
export function canonicalRole(role?: string | null): string {
  if (!role || typeof role !== 'string') return '';
  const normalized = role.trim().toLowerCase();
  if (normalized === 'student' || normalized === 'learner') return 'learner';
  if (normalized === 'instructor' || normalized === 'creator') return 'creator';
  if (normalized === 'admin') return 'admin';
  return normalized;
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

    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      user?: { userId: string; userRole: string };
    }>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);

    const response = context.switchToHttp().getResponse<{ locals?: { userRole?: string } }>();
    const userRole = (
      request.userRole
      || request.user?.userRole
      || response?.locals?.userRole
      || readUserContextFromHeaders(headers).userRole
      || readHeaderValue(headers['x-user-role'])
    );

    const allowed = roles.some((role) => canonicalRole(role) === canonicalRole(userRole));
    if (!allowed) {
      const body: ApiResponse<null> = {
        success: false,
        code: 403,
        message: `Forbidden — required role: ${roles.join(' or ')}`,
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    return true;
  }
}

/** Convenience guard for admin-only routes (role ADMIN / admin). */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      user?: { userId: string; userRole: string };
    }>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const user = readUserContextFromHeaders(headers);
    const userId = request.userId || request.user?.userId || user.userId;
    const userRole = request.userRole || request.user?.userRole || user.userRole || '';

    if (!userId) {
      const body: ApiResponse<null> = {
        success: false,
        code: 401,
        message: 'Unauthorized',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.UNAUTHORIZED);
    }

    if (canonicalRole(userRole) !== 'admin') {
      const body: ApiResponse<null> = {
        success: false,
        code: 403,
        message: 'Forbidden — admin only',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    request.userId = userId;
    request.userRole = user.userRole || 'ADMIN';
    return true;
  }
}

/** Compatibility guard for Creator-only routes (legacy Instructor alias accepted). */
@Injectable()
export class InstructorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      user?: { userId: string; userRole: string };
    }>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const user = readUserContextFromHeaders(headers);
    const userId = request.userId || request.user?.userId || user.userId;
    const userRole = request.userRole || request.user?.userRole || user.userRole || '';

    if (!userId) {
      const body: ApiResponse<null> = {
        success: false,
        code: 401,
        message: 'Unauthorized',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.UNAUTHORIZED);
    }

    if (canonicalRole(userRole) !== 'creator' && canonicalRole(userRole) !== 'admin') {
      const body: ApiResponse<null> = {
        success: false,
        code: 403,
        message: 'Forbidden — Creator only',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    request.userId = userId;
    request.userRole = user.userRole || userRole;
    return true;
  }
}
