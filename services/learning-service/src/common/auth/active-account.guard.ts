import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { readHeaderValue, type Request } from '../http.js';
import { fetchWithTimeout } from '../../infrastructure/clients/http.js';

const AUTH_SERVICE_URL = () => (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
const AUTH_TIMEOUT_MS = 8_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

type LearningActor = { userId: string; userRole: string; traceId: string };

const accountRoles = ['learner', 'creator', 'admin'];
const invalidSession = (traceId: string) =>
  authorizationError(HttpStatus.UNAUTHORIZED, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', traceId);
const unavailable = (traceId: string) =>
  authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Không thể xác minh quyền truy cập lúc này. Vui lòng thử lại sau.', traceId);

export async function resolveAgentOwnerActor({ userId, traceId }: LearningActor): Promise<LearningActor> {
  if (!userId) throw invalidSession(traceId);

  try {
    const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/internal/users/${encodeURIComponent(userId)}`, {
      redirect: 'error',
      headers: internalHeaders('learning-service', traceId),
    }, AUTH_TIMEOUT_MS);
    if (response.status === HttpStatus.NOT_FOUND || response.status === HttpStatus.FORBIDDEN) {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Tài khoản chưa được cấp quyền truy cập.', traceId);
    }
    if (!response.ok) throw unavailable(traceId);

    const payload: unknown = await response.json();
    const data = isRecord(payload) && payload.success === true && payload.code === response.status && isRecord(payload.data)
      ? payload.data
      : null;
    const role = data && typeof data.role === 'string' ? canonicalRole(data.role) : '';
    if (!data || data.id !== userId || !accountRoles.includes(role) || typeof data.status !== 'string' || !['ACTIVE', 'BANNED', 'SUSPENDED'].includes(data.status)) {
      throw unavailable(traceId);
    }
    if (data.status !== 'ACTIVE') {
      throw authorizationError(HttpStatus.FORBIDDEN, 'Tài khoản hiện không khả dụng. Vui lòng liên hệ hỗ trợ.', traceId);
    }
    return { userId, userRole: role, traceId };
  } catch (error) {
    if (error instanceof HttpException) throw error;
    logger.warn({ event: 'learning.active_account_check_failed', traceId }, 'Learning active-account check failed');
    throw unavailable(traceId);
  }
}

export async function assertActiveLearningActor(actor: LearningActor): Promise<void> {
  const current = await resolveAgentOwnerActor(actor);
  if (canonicalRole(actor.userRole) !== current.userRole) {
    throw authorizationError(HttpStatus.FORBIDDEN, 'Quyền truy cập đã thay đổi. Vui lòng tải lại trang.', actor.traceId);
  }
}

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    await assertActiveLearningActor({
      userId: request.user?.userId?.trim() || readHeaderValue(request.headers['x-user-id']).trim(),
      userRole: request.user?.userRole?.trim() || readHeaderValue(request.headers['x-user-role']).trim(),
      traceId: readHeaderValue(request.headers['x-trace-id']),
    });
    return true;
  }
}

@Injectable()
export class AgentAccountGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const actor = request.user;
    const authorization = readHeaderValue(request.headers.authorization);
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!actor?.userId || !actor.userRole || !/^Bearer [^\s,]+$/u.test(authorization)) throw invalidSession(traceId);

    // Auth checks the bearer, current session and account status in one request.
    try {
      const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/session`, {
        redirect: 'error',
        headers: { authorization, 'x-user-id': actor.userId, 'x-user-role': actor.userRole, 'x-trace-id': traceId },
      }, AUTH_TIMEOUT_MS);
      if (response.status === HttpStatus.UNAUTHORIZED || response.status === HttpStatus.FORBIDDEN) throw invalidSession(traceId);
      if (!response.ok) throw unavailable(traceId);
      const envelope: unknown = await response.json();
      if (!isRecord(envelope) || envelope.success !== true || envelope.code !== HttpStatus.OK
        || !isRecord(envelope.data) || !isRecord(envelope.data.user)) throw unavailable(traceId);
      const verifiedActor = envelope.data.user;
      const role = typeof verifiedActor.role === 'string' ? canonicalRole(verifiedActor.role) : '';
      if (verifiedActor.id !== actor.userId || !accountRoles.includes(role)
        || role !== canonicalRole(actor.userRole)) throw invalidSession(traceId);
      return true;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw unavailable(traceId);
    }
  }
}
