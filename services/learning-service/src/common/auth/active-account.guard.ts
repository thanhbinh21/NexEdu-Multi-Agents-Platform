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

export async function assertActiveLearningActor(actor: { userId: string; userRole: string; traceId: string }, requireVerifiedLearner = false): Promise<void> {
    const { userId, userRole: gatewayRole, traceId } = actor;
    if (!userId) {
      throw authorizationError(HttpStatus.UNAUTHORIZED, 'Unauthorized', traceId);
    }

    try {
      const response = await fetchWithTimeout(
        `${AUTH_SERVICE_URL()}/internal/users/${encodeURIComponent(userId)}`,
        { headers: internalHeaders('learning-service', traceId) },
        AUTH_TIMEOUT_MS,
      );

      if (response.status === HttpStatus.NOT_FOUND) {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account unavailable; Learning access is restricted', traceId);
      }
      if (response.status === HttpStatus.FORBIDDEN) {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account is not authorized; Learning access is restricted', traceId);
      }
      if (!response.ok) {
        throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
      }

      const payload: unknown = await response.json();
      const data = isRecord(payload) && payload.success === true && isRecord(payload.data) ? payload.data : null;
      const accountStatuses = ['ACTIVE', 'BANNED', 'SUSPENDED'];
      const currentRole = data && typeof data.role === 'string' ? canonicalRole(data.role) : '';
      const accountRoles = ['learner', 'creator', 'admin'];
      if (
        !isRecord(payload)
        || payload.code !== response.status
        || !data
        || data.id !== userId
        || typeof data.status !== 'string'
        || !accountStatuses.includes(data.status)
        || !accountRoles.includes(currentRole)
      ) {
        throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization data is unavailable', traceId);
      }
      if (data.status !== 'ACTIVE') {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account restricted; Learning access is unavailable', traceId);
      }
      if (!gatewayRole || canonicalRole(gatewayRole) !== currentRole) {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Account role changed; Learning access is restricted', traceId);
      }
      if (requireVerifiedLearner && (currentRole !== 'learner' || typeof data.emailVerifiedAt !== 'string'
        || !Number.isFinite(Date.parse(data.emailVerifiedAt)))) {
        throw authorizationError(HttpStatus.FORBIDDEN, 'Agent access requires an ACTIVE Learner with verified email', traceId);
      }

      return;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      logger.warn({ event: 'learning.active_account_check_failed', traceId }, 'Learning active-account check failed');
      throw authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
    }
}

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  protected readonly requireVerifiedLearner: boolean = false;
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    await assertActiveLearningActor({
      userId: request.user?.userId?.trim() || readHeaderValue(request.headers['x-user-id']).trim(),
      userRole: request.user?.userRole?.trim() || readHeaderValue(request.headers['x-user-role']).trim(),
      traceId: readHeaderValue(request.headers['x-trace-id']),
    }, this.requireVerifiedLearner);
    return true;
  }
}

export const assertAgentLearningActor = (actor: { userId: string; userRole: string; traceId: string }) =>
  assertActiveLearningActor(actor, true);

@Injectable()
export class AgentAccountGuard extends ActiveAccountGuard {
  protected override readonly requireVerifiedLearner = true;

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const actor = request.user;
    const authorization = readHeaderValue(request.headers.authorization);
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const invalidSession = () => authorizationError(HttpStatus.UNAUTHORIZED, 'Session is invalid or expired', traceId);
    const unavailable = () => authorizationError(HttpStatus.SERVICE_UNAVAILABLE, 'Account authorization is unavailable', traceId);
    if (!actor?.userId || !actor.userRole || !/^Bearer [^\s,]+$/u.test(authorization)) throw invalidSession();

    // Confirm the bearer against Auth before trusting gateway actor headers.
    try {
      const response = await fetchWithTimeout(`${AUTH_SERVICE_URL()}/session`, {
        redirect: 'error',
        headers: { authorization, 'x-user-id': actor.userId, 'x-user-role': actor.userRole, 'x-trace-id': traceId },
      }, AUTH_TIMEOUT_MS);
      if (response.status === HttpStatus.UNAUTHORIZED || response.status === HttpStatus.FORBIDDEN) throw invalidSession();
      if (!response.ok) throw unavailable();
      const envelope: unknown = await response.json();
      if (!isRecord(envelope) || envelope.success !== true || envelope.code !== HttpStatus.OK
        || !isRecord(envelope.data) || !isRecord(envelope.data.user)) throw unavailable();
      const verifiedActor = envelope.data.user;
      if (verifiedActor.id !== actor.userId || typeof verifiedActor.role !== 'string'
        || canonicalRole(verifiedActor.role) !== canonicalRole(actor.userRole)) throw invalidSession();
      if (verifiedActor.emailVerified !== undefined) {
        if (typeof verifiedActor.emailVerified !== 'boolean') throw unavailable();
        if (canonicalRole(verifiedActor.role) !== 'learner' || !verifiedActor.emailVerified) {
          throw authorizationError(HttpStatus.FORBIDDEN, 'Agent access requires an ACTIVE Learner with verified email', traceId);
        }
        return true;
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw unavailable();
    }
    // Older Auth versions still require the signed current-account lookup.
    return super.canActivate(context);
  }
}
