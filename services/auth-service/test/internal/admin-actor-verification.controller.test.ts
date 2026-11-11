import 'reflect-metadata';
import { HttpException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createInternalToken,
  createServiceAuthHeaders,
  InternalGuard,
  ServicePurpose,
  ServiceScopes,
  ServiceTokenGuard,
  SERVICE_PURPOSE_METADATA_KEY,
  SERVICE_SCOPES_METADATA_KEY,
  INTERNAL_SCOPES_METADATA_KEY,
} from '@lms/nestjs-common';
import { AdminActorVerificationController } from '../../src/admin/admin-actor-verification.controller';

const actorId = 'admin-actor-1';
const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const serviceKey = {
  keyId: 'ai-service', issuer: 'ai-service', audience: 'auth-service',
  secret: 'ai-auth-service-test-secret-with-at-least-32-bytes',
  scopes: ['auth:user:read'], purposes: ['auth-admin-actor-verify'],
};

function context(req: Record<string, any>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => AdminActorVerificationController.prototype.verify,
    getClass: () => AdminActorVerificationController,
  } as unknown as ExecutionContext;
}

afterEach(() => vi.unstubAllEnvs());

describe('AdminActorVerificationController', () => {
  it('accepts exactly an accessToken and returns only current actor proof', async () => {
    const sessions = { verifyCurrentAdminActor: vi.fn(async () => ({ actorId, role: 'ADMIN' as const, active: true as const })) };
    const controller = new AdminActorVerificationController(sessions as never);

    await expect(controller.verify({ accessToken: 'signed-access-token' }, 'trace-admin-proof')).resolves.toEqual({
      success: true, code: 200, message: 'Đã xác minh phiên Admin hiện tại.',
      data: { actorId, role: 'ADMIN', active: true }, trace_id: 'trace-admin-proof',
    });
    await expect(controller.verify({ accessToken: 'secret-token', role: 'ADMIN' }, 'trace-admin-proof'))
      .rejects.toMatchObject({ status: 400 });
    expect(sessions.verifyCurrentAdminActor).toHaveBeenCalledOnce();
  });

  it('registers both internal-secret and scoped service-auth guards with the dedicated proof contract', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AdminActorVerificationController)).toBe('internal/admin-actors');
    expect(Reflect.getMetadata(PATH_METADATA, AdminActorVerificationController.prototype.verify)).toBe('verify');
    expect(Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, AdminActorVerificationController.prototype.verify))
      .toEqual(['auth:admin-actor:verify']);
    expect(Reflect.getMetadata(SERVICE_SCOPES_METADATA_KEY, AdminActorVerificationController.prototype.verify))
      .toEqual(['auth:admin-actor:verify']);
    expect(Reflect.getMetadata(SERVICE_PURPOSE_METADATA_KEY, AdminActorVerificationController.prototype.verify))
      .toBe('auth-admin-actor-verify');
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminActorVerificationController))
      .toEqual(expect.arrayContaining([InternalGuard, ServiceTokenGuard]));
    const routeArgs = Reflect.getMetadata(ROUTE_ARGS_METADATA, AdminActorVerificationController, 'verify') as Record<string, { index: number }>;
    expect(Object.entries(routeArgs).some(([key, argument]) => key.startsWith('3:') && argument.index === 0)).toBe(true);
  });

  it('rejects a valid internal caller whose configured internal scope omits Admin actor proof', () => {
    const secret = 'auth-internal-test-secret';
    vi.stubEnv('INTERNAL_SERVICE_SECRET', secret);
    vi.stubEnv('INTERNAL_SERVICE_CALLERS', 'ai-service');
    vi.stubEnv('INTERNAL_SERVICE_SCOPES', JSON.stringify({ 'ai-service': ['auth:user:read'] }));
    vi.stubEnv('INTERNAL_REQUIRE_SCOPED_TOKEN', 'true');
    const req = { method: 'POST', originalUrl: '/internal/admin-actors/verify', headers: {
      'x-internal-call': 'ai-service', 'x-internal-secret': secret, 'x-internal-token': createInternalToken('ai-service', secret),
    } };

    expect(() => new InternalGuard(new Reflector()).canActivate(context(req))).toThrow(HttpException);
  });

  it('rejects a valid service signature whose key omits Admin actor proof scope', () => {
    vi.stubEnv('SERVICE_AUTH_AUDIENCE', 'auth-service');
    vi.stubEnv('SERVICE_AUTH_KEYS', JSON.stringify([serviceKey]));
    const path = '/internal/admin-actors/verify';
    const body = { accessToken: 'signed-access-token' };
    const binding = { method: 'POST', path, body, requestId, purpose: 'auth-admin-actor-verify' };
    const req = { method: 'POST', originalUrl: path, url: path, params: {}, body, headers: {
      ...createServiceAuthHeaders(serviceKey, binding), 'x-request-id': requestId,
    } };

    expect(() => new ServiceTokenGuard(new Reflector()).canActivate(context(req))).toThrow(HttpException);
  });
});
