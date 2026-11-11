import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import type { Request } from '../common/http.js';
import { readHeaderValue } from '../common/http.js';
import { checkCurrentAccountAccess } from '../infrastructure/clients/auth-client.js';
import { resolveDependencyDeadline, type VerifiedServiceAuth } from '@lms/nestjs-common';
import type { Request as ExpressRequest, Response } from 'express';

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
    const http = context.switchToHttp();
    const request = http.getRequest<Request & Partial<Pick<ExpressRequest, 'once' | 'removeListener' | 'aborted'>> & { serviceAuth?: VerifiedServiceAuth }>();
    const response = http.getResponse?.<Response>();
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const userId = request.user?.userId?.trim() || readHeaderValue(request.headers['x-user-id']).trim();
    const gatewayRole = request.user?.userRole?.trim() || readHeaderValue(request.headers['x-user-role']).trim();

    const controller = new AbortController();
    const abort = () => controller.abort();
    const close = () => { if (!response?.writableFinished) abort(); };
    request.once?.('aborted', abort);
    response?.once('close', close);
    if (request.aborted || response?.destroyed && !response.writableFinished) abort();
    try {
      const deadlineAt = resolveDependencyDeadline({ serverDeadlineAt: Date.now() + 5_000,
        verifiedDeadlineAtMs: request.serviceAuth?.deadlineAtMs,
        advisoryDeadline: readHeaderValue(request.headers['x-request-deadline']) });
      const decision = await checkCurrentAccountAccess(userId, gatewayRole, traceId, { deadlineAt, signal: controller.signal });
      if (!decision.allowed) throw authorizationError(decision.statusCode, decision.message, traceId);
      return true;
    } finally {
      request.removeListener?.('aborted', abort);
      response?.removeListener('close', close);
    }
  }
}
