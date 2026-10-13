import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { canonicalRole, readTraceId, readUserContextFromHeaders, type HeaderValue } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { isAdminEmailAllowed } from './admin-email-allowlist';

type AuthRequest = Request & {
  userId?: string;
  userRole?: string;
  userEmail?: string;
  user?: { userId: string; userRole: string; userEmail: string };
};

@Injectable()
export class CurrentAccountGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const gatewayUser = readUserContextFromHeaders(headers);
    const userId = request.userId || request.user?.userId || gatewayUser.userId;
    const claimedRole = request.userRole || request.user?.userRole || gatewayUser.userRole;

    if (!userId) throw this.error(HttpStatus.UNAUTHORIZED, 'Unauthorized', traceId);

    let account: { id: string; email: string; role: string; status: string } | null;
    try {
      account = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, status: true },
      });
    } catch {
      throw this.error(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is temporarily unavailable', traceId);
    }
    if (!account) throw this.error(HttpStatus.UNAUTHORIZED, 'Account is unavailable', traceId);
    if (account.status !== 'ACTIVE') {
      throw this.error(HttpStatus.FORBIDDEN, 'Account restricted; refresh your session after account recovery', traceId);
    }
    if (!claimedRole || canonicalRole(claimedRole) !== canonicalRole(account.role)) {
      throw this.error(HttpStatus.FORBIDDEN, 'Account role changed; refresh your session before continuing', traceId);
    }
    if (canonicalRole(account.role) === 'admin' && !isAdminEmailAllowed(account.email)) {
      throw this.error(HttpStatus.FORBIDDEN, 'Admin account is not authorized', traceId);
    }

    request.userId = account.id;
    request.userRole = account.role;
    request.user = { userId: account.id, userRole: account.role, userEmail: account.email };
    if (response?.locals) {
      response.locals.userId = account.id;
      response.locals.userRole = account.role;
      response.locals.userEmail = account.email;
    }
    return true;
  }

  private error(status: HttpStatus, message: string, traceId: string): HttpException {
    const body: ApiResponse<null> = { success: false, code: status, message, data: null, trace_id: traceId };
    return new HttpException(body, status);
  }
}
