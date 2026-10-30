import { CanActivate, HttpException, HttpStatus, Injectable, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import type { InternalScope } from '../governance';
import { readHeaderValue, readTraceId, type HeaderValue } from '../http/headers';
import {
  parseServiceAuthKeys,
  parseUserIntentKeys,
  SERVICE_AUTH_BODY_MAX_BYTES,
  serviceBodyHash,
  verifyServiceAuthToken,
  verifyUserIntentProof,
  type ServiceAuthRequest,
  type VerifiedServiceAuth,
  type VerifiedUserIntent,
} from '../http/service-auth';

export const SERVICE_SCOPES_METADATA_KEY = 'service_auth_scopes';
export const SERVICE_PURPOSE_METADATA_KEY = 'service_auth_purpose';
export const REQUIRE_USER_INTENT_METADATA_KEY = 'service_auth_require_user_intent';

export const ServiceScopes = (...scopes: InternalScope[]) => SetMetadata(SERVICE_SCOPES_METADATA_KEY, scopes);
export const ServicePurpose = (purpose: string) => SetMetadata(SERVICE_PURPOSE_METADATA_KEY, purpose);
export const RequireUserIntent = () => SetMetadata(REQUIRE_USER_INTENT_METADATA_KEY, true);

type ServiceRequest = Request & {
  originalUrl?: string;
  serviceAuth?: VerifiedServiceAuth & { scopes: string[] };
  userIntent?: VerifiedUserIntent;
};

@Injectable()
export class ServiceTokenGuard implements CanActivate {
  constructor(private readonly reflector?: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ServiceRequest>();
    const headers = request.headers as Record<string, HeaderValue>;
    const requiredScopes = this.reflector?.getAllAndOverride<string[]>(SERVICE_SCOPES_METADATA_KEY, [context.getHandler(), context.getClass()]) ?? [];
    const requiredPurpose = this.reflector?.getAllAndOverride<string>(SERVICE_PURPOSE_METADATA_KEY, [context.getHandler(), context.getClass()]);
    const requiresIntent = this.reflector?.getAllAndOverride<boolean>(REQUIRE_USER_INTENT_METADATA_KEY, [context.getHandler(), context.getClass()]) ?? false;
    const audience = process.env.SERVICE_AUTH_AUDIENCE || '';
    const allKeys = parseServiceAuthKeys();
    const keys = allKeys.filter((key) => key.audience === audience && Array.isArray(key.scopes) && Array.isArray(key.purposes));
    const token = readHeaderValue(headers['x-service-auth']);
    const requestId = requestIdFrom(request, headers);
    const parsedBody = request.body;
    const body = request.method.toUpperCase() === 'GET' && typeof parsedBody === 'object' && parsedBody !== null
      && !Array.isArray(parsedBody) && Object.keys(parsedBody).length === 0 ? undefined : parsedBody;
    const path = request.originalUrl || request.url || request.path || '/';

    let bodyBytes = Number.POSITIVE_INFINITY;
    try { bodyBytes = new TextEncoder().encode(JSON.stringify(body === undefined ? null : body)).byteLength; } catch { /* rejected below */ }
    if (!audience || requiredScopes.length === 0 || !requiredPurpose || !requestId || bodyBytes > SERVICE_AUTH_BODY_MAX_BYTES) return this.reject(request, headers);

    const binding: ServiceAuthRequest = { method: request.method, path, body, requestId, purpose: requiredPurpose };
    const verified = verifyServiceAuthToken(token, keys, binding);
    if (!verified) return this.reject(request, headers);
    const key = keys.find((candidate) => candidate.keyId === verified.keyId);
    if (!key || !requiredScopes.every((scope) => key.scopes!.includes(scope)) || !key.purposes!.includes(requiredPurpose)) return this.reject(request, headers);
    request.serviceAuth = { ...verified, scopes: [...key.scopes!] };

    if (requiresIntent) {
      const intentKeys = parseUserIntentKeys().filter((candidate) => candidate.audience === (process.env.SERVICE_INTENT_AUDIENCE || audience));
      if (intentKeys.some((intentKey) => allKeys.some((serviceKey) => intentKey.secret === serviceKey.secret))) return this.reject(request, headers);
      const taskId = request.params?.taskId || (typeof body === 'object' && body !== null && !Array.isArray(body) && typeof (body as Record<string, unknown>).taskId === 'string'
        ? (body as Record<string, string>).taskId : '');
      const userIntent = verifyUserIntentProof(readHeaderValue(headers['x-service-intent']), intentKeys, {
        ...binding, taskId,
        ...(typeof (request as ServiceRequest & { userId?: unknown }).userId === 'string' ? { actorId: (request as ServiceRequest & { userId: string }).userId } : {}),
      });
      if (!taskId || !userIntent) return this.reject(request, headers);
      request.userIntent = userIntent;
    }
    return true;
  }

  private reject(request: ServiceRequest, headers: Record<string, HeaderValue>): never {
    const body: ApiResponse<null> = {
      success: false, code: HttpStatus.FORBIDDEN, message: 'Yêu cầu nội bộ không được xác thực.', data: null, trace_id: readTraceId(headers),
    };
    throw new HttpException(body, HttpStatus.FORBIDDEN);
  }
}

function requestIdFrom(request: ServiceRequest, headers: Record<string, HeaderValue>): string {
  const body = request.body;
  const bodyRequestId = typeof body === 'object' && body !== null && !Array.isArray(body) && typeof (body as Record<string, unknown>).requestId === 'string'
    ? (body as Record<string, string>).requestId : '';
  const headerRequestId = readHeaderValue(headers['x-request-id']);
  if (bodyRequestId && headerRequestId && bodyRequestId !== headerRequestId) return '';
  return bodyRequestId || headerRequestId;
}
