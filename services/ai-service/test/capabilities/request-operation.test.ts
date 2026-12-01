import { describe, expect, it } from 'vitest';
import type { AiCapabilityRequest } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { requestPayloadHash } from '../../src/capabilities/ai-capability.service.js';
describe('Career operation request identity', () => {
  it('preserves historical analysis hashes but makes generation a distinct idempotency payload', () => {
    const request: AiCapabilityRequest = { requestId: '123e4567-e89b-42d3-a456-426614174000', purpose: 'career-intelligence',
      resource: { kind: 'CAREER_PROFILE', id: 'actor' }, provenance: { source: 'LEARNING_FACADE' }, inputHash: serviceBodyHash({ prompt: 'test' }),
      inputSchema: 'gemini.text.v1', dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'profile', termsVersion: 'terms' },
      input: { prompt: 'test' }, options: { maxOutputTokens: 100 }, deadlineAt: '2026-11-28T00:00:00Z' };
    const historical = serviceBodyHash({ purpose: request.purpose, resource: request.resource, provenance: request.provenance,
      inputHash: request.inputHash, inputSchema: request.inputSchema, dataPolicy: request.dataPolicy, consent: request.consent,
      input: request.input, options: request.options });
    expect(requestPayloadHash(request)).toBe(historical);
    expect(requestPayloadHash({ ...request, operation: 'ANALYSIS' })).toBe(historical);
    expect(requestPayloadHash({ ...request, operation: 'ROADMAP_GENERATION' })).not.toBe(historical);
  });
});
