import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import type { Request } from '../common/http.js';
import { readHeaderValue } from '../common/http.js';
import { checkCurrentAccountAccess } from '../infrastructure/clients/auth-client.js';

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
    const request = context.switchToHttp().getRequest<Request>();
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const userId = request.user?.userId?.trim() || readHeaderValue(request.headers['x-user-id']).trim();
    const gatewayRole = request.user?.userRole?.trim() || readHeaderValue(request.headers['x-user-role']).trim();

    const decision = await checkCurrentAccountAccess(userId, gatewayRole, traceId);
    if (!decision.allowed) {
      throw authorizationError(decision.statusCode, decision.message, traceId);
    }
    return true;
  }
}
