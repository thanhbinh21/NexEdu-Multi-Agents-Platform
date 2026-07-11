import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { readTraceId, readUserContextFromHeaders, type HeaderValue } from '../http/headers';

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      userEmail?: string;
      user?: { userId: string; userRole: string; userEmail: string };
    }>();
    const response = context.switchToHttp().getResponse<Response>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const user = readUserContextFromHeaders(headers);

    if (!user.userId) {
      const body: ApiResponse<null> = {
        success: false,
        code: 401,
        message: 'Unauthorized — missing x-user-id header',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.UNAUTHORIZED);
    }

    // Attach shapes used across services during migration:
    // - flat request fields (auth/community/ai decorators)
    // - request.user (course/learning)
    // - res.locals (media upload controllers)
    request.userId = user.userId;
    request.userRole = user.userRole;
    request.userEmail = user.userEmail;
    request.user = user;
    if (response?.locals) {
      response.locals.userId = user.userId;
      response.locals.userRole = user.userRole;
      response.locals.userEmail = user.userEmail;
    }
    return true;
  }
}
