import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServiceAuthHeaders, parseServiceAuthKeys, selectServiceAuthKey, verifyServiceAuthToken } from '@lms/nestjs-common';
import { loadServiceAuthConfig, loadServiceClientAuthConfig } from '../../src/integrations/service-client-auth.config.js';

describe('AI service-auth config', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('keeps key ids and signed scope/purpose claims while secrets come from named env refs', () => {
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_LEARNING', 'learning-test-secret-with-at-least-32-bytes');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_AUTH_ELIGIBILITY', 'auth-eligibility-test-secret-with-32-bytes');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_AUTH_ADMIN_PROOF', 'auth-admin-test-secret-with-32-bytes');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_COURSE', 'course-test-secret-with-at-least-32-bytes');

    const raw = loadServiceClientAuthConfig(process.env);
    const keys = parseServiceAuthKeys(raw);
    expect(keys.map(({ keyId, issuer, audience, scopes, purposes }) => ({ keyId, issuer, audience, scopes, purposes }))).toEqual([
      { keyId: 'ai-to-learning-g1-20261110', issuer: 'ai-service', audience: 'learning-service',
        scopes: ['agent-owner:admit', 'agent-owner:prepare', 'agent-owner:confirm', 'agent-owner:execute', 'agent-owner:receipt',
          'agent-owner:readback', 'agent-owner:invalidate', 'agent-owner:context', 'agent-owner:clone-cancel'],
        purposes: ['agent-owner:admit', 'agent-owner:prepare', 'agent-owner:confirm', 'agent-owner:execute', 'agent-owner:receipt',
          'agent-owner:readback', 'agent-owner:invalidate', 'agent-owner:context', 'agent-owner:clone-cancel'] },
      { keyId: 'ai-to-auth-g1-20261110', issuer: 'ai-service', audience: 'auth-service',
        scopes: ['auth:agent-eligibility:read'], purposes: ['auth-agent-eligibility-read'] },
      { keyId: 'ai-admin-actor-proof-dev-20261112', issuer: 'ai-service', audience: 'auth-service',
        scopes: ['auth:admin-actor:verify'], purposes: ['auth-admin-actor-verify'] },
      { keyId: 'ai-to-course-g1-20261110', issuer: 'ai-service', audience: 'course-service',
        scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] },
    ]);
    const key = selectServiceAuthKey(raw, 'ai-service', 'auth-service', 'auth:admin-actor:verify', 'auth-admin-actor-verify');
    expect(key).toMatchObject({ keyId: 'ai-admin-actor-proof-dev-20261112', issuer: 'ai-service', audience: 'auth-service' });
    const request = { method: 'POST', path: '/internal/admin-actors/verify', body: { accessToken: 'opaque' },
      requestId: '11111111-1111-4111-8111-111111111111', purpose: 'auth-admin-actor-verify' };
    const headers = createServiceAuthHeaders(key!, request);
    expect(verifyServiceAuthToken(headers['x-service-auth']!, [key!], request)).toMatchObject({
      keyId: 'ai-admin-actor-proof-dev-20261112', issuer: 'ai-service', audience: 'auth-service', purpose: 'auth-admin-actor-verify',
    });
  });

  it('omits keys whose referenced secret is missing or too short', () => {
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_LEARNING', 'short');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_AUTH_ELIGIBILITY', '');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_AUTH_ADMIN_PROOF', '');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_COURSE', '');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_LEARNING', '');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_COURSE', '');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_REPLAY', '');
    const raw = loadServiceClientAuthConfig(process.env);
    expect(JSON.parse(raw)).toEqual([]);
    expect(JSON.parse(loadServiceAuthConfig(process.env).keys)).toEqual([]);
  });

  it('keeps inbound caller metadata typed and accepts the same scoped receiver signature', () => {
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_LEARNING', 'learning-inbound-test-secret-32-bytes');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_COURSE', 'course-inbound-test-secret-with-32-bytes');
    vi.stubEnv('AI_SERVICE_AUTH_SECRET_INBOUND_REPLAY', 'replay-inbound-test-secret-with-32-bytes');
    const config = loadServiceAuthConfig(process.env);
    const keys = parseServiceAuthKeys(config.keys);
    const key = keys.find(candidate => candidate.keyId === 'learning-to-ai-g1r2-20261110')!;
    expect(config.audience).toBe('ai-service');
    expect(keys.map(({ keyId, issuer, audience, scopes, purposes }) => ({ keyId, issuer, audience, scopes, purposes }))).toEqual([
      { keyId: 'learning-to-ai-g1r2-20261110', issuer: 'learning-service', audience: 'ai-service',
        scopes: ['ai:operator:use', 'ai:companion:use', 'ai:capability:read', 'ai:capability:submit', 'ai:career:generate',
          'ai:metadata:generate', 'ai:metadata:generate:titles'],
        purposes: ['ai:operator:use', 'ai:companion:use', 'ai:capability:get', 'ai:capability:submit', 'ai:capability:profile'] },
      { keyId: 'course-to-ai-g1r2-20261110', issuer: 'course-service', audience: 'ai-service',
        scopes: ['ai:capability:read', 'ai:capability:submit', 'ai:metadata:generate', 'ai:metadata:generate:titles', 'ai:draft:generate'],
        purposes: ['ai:capability:get', 'ai:capability:submit', 'ai:capability:profile'] },
      { keyId: 'ai-background-replay-operator-dev-20261112', issuer: 'ai-replay-operator', audience: 'ai-service',
        scopes: ['ai:jobs:replay'], purposes: ['ai-background-job-replay'] },
    ]);
    const request = { method: 'POST', path: '/learning-companion/conversations', body: { fixture: true },
      requestId: '11111111-1111-4111-8111-111111111111', purpose: 'ai:companion:use' };
    const headers = createServiceAuthHeaders(key, request);
    expect(verifyServiceAuthToken(headers['x-service-auth']!, keys, request)).not.toBeNull();
  });
});
