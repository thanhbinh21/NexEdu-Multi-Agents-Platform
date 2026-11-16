import 'reflect-metadata';
import { HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createServiceAuthHeaders,
  createUserIntentProof,
  RequireUserIntent,
  ServicePurpose,
  ServiceScopes,
  ServiceTokenGuard,
  type ServiceAuthKey,
  type UserIntentKey,
} from '../../src/index';

const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const taskId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
const actorId = 'da53672f-74eb-49c4-bf65-d7b4bbb2986e';
const serviceKey: ServiceAuthKey = {
  keyId: 'ai-to-learning-v1', issuer: 'ai-service', audience: 'learning-service',
  secret: 'test-only-service-auth-secret-with-at-least-32-bytes',
};
const intentKey: UserIntentKey = {
  keyId: 'learning-user-intent-v1', issuer: 'learning-service', audience: 'learning-service',
  secret: 'test-only-user-intent-secret-with-at-least-32-bytes',
};

class GuardRoutes { read() {} confirm() {} }
ServiceScopes('course:agent-public:read')(GuardRoutes.prototype, 'read', Object.getOwnPropertyDescriptor(GuardRoutes.prototype, 'read')!);
ServicePurpose('course-agent-snapshot')(GuardRoutes.prototype, 'read', Object.getOwnPropertyDescriptor(GuardRoutes.prototype, 'read')!);
ServiceScopes('agent-owner:confirm')(GuardRoutes.prototype, 'confirm', Object.getOwnPropertyDescriptor(GuardRoutes.prototype, 'confirm')!);
ServicePurpose('owner-confirm')(GuardRoutes.prototype, 'confirm', Object.getOwnPropertyDescriptor(GuardRoutes.prototype, 'confirm')!);
RequireUserIntent()(GuardRoutes.prototype, 'confirm', Object.getOwnPropertyDescriptor(GuardRoutes.prototype, 'confirm')!);

function context(method: keyof GuardRoutes, req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => GuardRoutes.prototype[method],
    getClass: () => GuardRoutes,
  } as unknown as ExecutionContext;
}

const envKeys = ['SERVICE_AUTH_AUDIENCE', 'SERVICE_AUTH_KEYS', 'SERVICE_INTENT_AUDIENCE', 'SERVICE_INTENT_KEYS'] as const;
const before = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
afterEach(() => {
  for (const key of envKeys) {
    const value = before[key];
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

describe('ServiceTokenGuard', () => {
  it('checks server-configured audience, scope, and purpose without accepting caller-selected scopes', () => {
    process.env.SERVICE_AUTH_AUDIENCE = 'course-service';
    process.env.SERVICE_AUTH_KEYS = JSON.stringify([{ ...serviceKey, audience: 'course-service', scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] }]);
    const binding = { method: 'GET', path: '/internal/roadmaps/agent-snapshot', requestId, purpose: 'course-agent-snapshot' };
    const headers = createServiceAuthHeaders({ ...serviceKey, audience: 'course-service' }, binding);
    const req: Record<string, any> = { method: 'GET', originalUrl: binding.path, url: binding.path, params: {}, body: {},
      headers: { ...headers, 'x-trace-id': 'trace-1' } };

    expect(new ServiceTokenGuard(new Reflector()).canActivate(context('read', req))).toBe(true);
    req.body = { unexpected: true };
    expect(() => new ServiceTokenGuard(new Reflector()).canActivate(context('read', req))).toThrow(HttpException);
    req.body = undefined;
    expect(new ServiceTokenGuard(new Reflector()).canActivate(context('read', req))).toBe(true);
    process.env.SERVICE_AUTH_KEYS = JSON.stringify([{ ...serviceKey, audience: 'course-service', scopes: ['course:read'], purposes: ['course-agent-snapshot'] }]);
    expect(() => new ServiceTokenGuard(new Reflector()).canActivate(context('read', req))).toThrow(HttpException);
  });

  it('requires a distinct Learning user-intent proof for owner confirmation', () => {
    process.env.SERVICE_AUTH_AUDIENCE = 'learning-service';
    process.env.SERVICE_AUTH_KEYS = JSON.stringify([{ ...serviceKey, scopes: ['agent-owner:confirm'], purposes: ['owner-confirm'] }]);
    process.env.SERVICE_INTENT_AUDIENCE = 'learning-service';
    process.env.SERVICE_INTENT_KEYS = JSON.stringify([intentKey]);
    const binding = { method: 'POST', path: `/internal/agent-owner/tasks/${taskId}/confirm`, body: { taskId, requestId }, requestId, purpose: 'owner-confirm' };
    const headers = createServiceAuthHeaders(serviceKey, binding);
    const proof = createUserIntentProof(intentKey, { ...binding, actorId, taskId });
    const req: Record<string, any> = { method: 'POST', originalUrl: binding.path, url: binding.path, params: { taskId }, body: binding.body,
      headers: { ...headers, 'x-service-intent': proof } };

    expect(new ServiceTokenGuard(new Reflector()).canActivate(context('confirm', req))).toBe(true);
    expect(req.userIntent).toMatchObject({ actorId, taskId, requestId });
    delete req.headers['x-service-intent'];
    expect(() => new ServiceTokenGuard(new Reflector()).canActivate(context('confirm', req))).toThrow(HttpException);
    req.headers['x-service-intent'] = proof;
    req.userId = 'foreign-actor';
    expect(() => new ServiceTokenGuard(new Reflector()).canActivate(context('confirm', req))).toThrow(HttpException);
  });
});
