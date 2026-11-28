import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { createInternalToken, INTERNAL_SCOPES_METADATA_KEY, type InternalScope } from '../governance';
import {
  readHeaderValue,
  readTraceId,
  readUserContextFromHeaders,
  type HeaderValue,
} from '../http/headers';

@Injectable()
export class InternalGuard implements CanActivate {
  constructor(private readonly reflector?: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & {
      userId?: string;
      userRole?: string;
      userEmail?: string;
      user?: { userId: string; userRole: string; userEmail: string };
      internalCaller?: string;
      internalScopes?: string[];
    }>();
    const headers = request.headers as Record<string, HeaderValue>;
    const traceId = readTraceId(headers);
    const providedSecret = readHeaderValue(headers['x-internal-secret']);
    const caller = readHeaderValue(headers['x-internal-call']);
    const providedToken = readHeaderValue(headers['x-internal-token']);
    const callerSecrets = readCallerSecrets();
    const requiredCallerSecret = caller === 'ai-replay-operator';
    const callerSecret = caller && callerSecrets.valid ? callerSecrets.secrets.get(caller) : undefined;
    const expected = callerSecret ?? (requiredCallerSecret || !callerSecrets.valid ? '' : process.env.INTERNAL_SERVICE_SECRET || '');
    const requiredScopes = this.reflector?.getAllAndOverride<InternalScope[]>(INTERNAL_SCOPES_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) || [];
    const knownCallers = new Set((process.env.INTERNAL_SERVICE_CALLERS || 'auth-service,course-service,learning-service,payment-service,platform-media,platform-notification,ai-service').split(',').map((item) => item.trim()).filter(Boolean));

    const sharedSecretValid = Boolean(expected && providedSecret && constantTimeEqual(providedSecret, expected));
    const scopedTokenValid = Boolean(caller && providedToken && constantTimeEqual(providedToken, createInternalToken(caller, expected)));
    if (!sharedSecretValid || !caller || !knownCallers.has(caller)) {
      const body: ApiResponse<null> = {
        success: false,
        code: 403,
        message: 'Forbidden - invalid scoped internal caller',
        data: null,
        trace_id: traceId,
      };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    const configuredScopes = readCallerScopes(caller);
    const allowedScopes = configuredScopes.explicit ? configuredScopes.scopes : defaultCallerScopes(caller);
    if (requiredScopes.length > 0 && !requiredScopes.every((scope) => allowedScopes.has(scope))) {
      const body: ApiResponse<null> = { success: false, code: 403, message: 'Forbidden - internal scope is not allowed', data: null, trace_id: traceId };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }
    // Scoped caller tokens are the default trust boundary. Set the flag to
    // false only for a deliberate compatibility window during rollout.
    if (process.env.INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false' && !scopedTokenValid) {
      const body: ApiResponse<null> = { success: false, code: 403, message: 'Forbidden - scoped caller token is required', data: null, trace_id: traceId };
      throw new HttpException(body, HttpStatus.FORBIDDEN);
    }

    // Optional user context when internal caller also forwards gateway headers.
    const user = readUserContextFromHeaders(headers);
    if (user.userId) {
      request.userId = user.userId;
      request.userRole = user.userRole;
      request.userEmail = user.userEmail;
      request.user = user;
    }
    request.internalCaller = caller;
    request.internalScopes = [...allowedScopes];
    return true;
  }
}

function readCallerScopes(caller: string): { explicit: boolean; scopes: Set<string> } {
  try {
    const rawValue = process.env.INTERNAL_SERVICE_SCOPES;
    if (!rawValue) return { explicit: false, scopes: new Set() };
    const raw = JSON.parse(rawValue) as Record<string, unknown>;
    const scopes = raw[caller];
    return { explicit: true, scopes: new Set(Array.isArray(scopes) ? scopes.filter((scope): scope is string => typeof scope === 'string') : []) };
  } catch {
    return { explicit: true, scopes: new Set() };
  }
}

function readCallerSecrets(): { valid: boolean; secrets: Map<string, string> } {
  const rawValue = process.env.INTERNAL_SERVICE_CALLER_SECRETS;
  if (rawValue === undefined || rawValue === '') return { valid: true, secrets: new Map() };
  try {
    const raw: unknown = JSON.parse(rawValue);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { valid: false, secrets: new Map() };
    const secrets = new Map<string, string>();
    for (const [caller, secret] of Object.entries(raw)) {
      if (!caller || typeof secret !== 'string' || secret.length < 1) return { valid: false, secrets: new Map() };
      secrets.set(caller, secret);
    }
    return { valid: true, secrets };
  } catch {
    return { valid: false, secrets: new Map() };
  }
}

function constantTimeEqual(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  const length = Math.max(actualBytes.length, expectedBytes.length);
  const paddedActual = Buffer.alloc(length);
  const paddedExpected = Buffer.alloc(length);
  actualBytes.copy(paddedActual);
  expectedBytes.copy(paddedExpected);
  return timingSafeEqual(paddedActual, paddedExpected) && actualBytes.length === expectedBytes.length;
}

function defaultCallerScopes(caller: string): Set<InternalScope> {
  const map: Record<string, InternalScope[]> = {
    'auth-service': ['media:readiness:read', 'notification:security:deliver', 'notification:write', 'auth:audit:write', 'payment:order:read', 'learning:enrollment:check', 'course:read'],
    'course-service': [
      'auth:user:read', 'auth:creator:read', 'auth:audit:write', 'notification:write',
      'media:readiness:read', 'media:transcription:read',
      'learning:read', 'learning:assessment:read', 'learning:producer:preflight',
      'learning:ai:metadata',
      'ai:transcription:generate',
      'ai:creator-path-thumbnail:generate',
      'learning:completion:read', 'learning:enrollment:check',
      'course:read', 'course:creator-path:manifest:read', 'course:reconciliation:read',
      'auth:admin-grants:read', 'auth:config:read',
    ],
    'learning-service': ['ai:admin-learning:read', 'auth:user:read', 'auth:creator:read', 'course:read', 'course:creator-path:manifest:read', 'course:reconciliation:read', 'payment:order:read', 'notification:write', 'notification:reminder:write', 'notification:delivery:recover', 'dlq:replay', 'learning:reconciliation:read', 'learning:ops-metrics:read', 'media:companion-attachment:manage', 'ai:operator:use', 'ai:companion:use', 'auth:admin-grants:read', 'auth:config:read', 'auth:support:read'],
    'payment-service': ['auth:user:read', 'auth:creator:read', 'auth:audit:write', 'course:read', 'course:creator-path:manifest:read', 'learning:creator-path:grant', 'payment:order:read', 'payment:ops-metrics:read', 'learning:enrollment:check', 'learning:enrollment:reconcile', 'learning:reconciliation:read', 'course:reconciliation:read', 'course:reconciliation:repair', 'notification:write', 'dlq:replay', 'auth:admin-grants:read', 'auth:config:read', 'auth:admin-reauth:consume'],
    'platform-media': ['auth:user:read', 'auth:creator:read', 'course:read', 'learning:enrollment:check', 'learning:companion-attachment:authorize', 'auth:admin-grants:read'],
    'platform-notification': ['auth:user:read', 'auth:user:broadcast-read', 'auth:admin-grants:read', 'auth:config:read'],
    'ai-service': ['agent-owner:admit', 'agent-owner:prepare', 'agent-owner:confirm', 'agent-owner:execute',
      'agent-owner:receipt', 'agent-owner:readback', 'agent-owner:invalidate', 'agent-owner:clone-cancel', 'agent-owner:context',
      'auth:admin-actor:verify', 'auth:account-status:read', 'media:companion-attachment:manage', 'auth:admin-grants:read', 'auth:ai-reauth:consume'],
    'ai-replay-operator': ['ai:jobs:replay'],
  };
  return new Set(map[caller] || []);
}
