import { describe, expect, it, vi } from 'vitest';
import { AiCapabilityController } from '../../src/capabilities/ai-capability.controller.js';
import { AiCapabilityError } from '../../src/capabilities/ai-capability.service.js';

function request(keyId: string) {
  return { body: { purpose: 'creator-metadata', requestId: 'same-logical-request' }, headers: {},
    serviceAuth: { issuer: 'course-service', keyId, scopes: ['ai:capability:submit', 'ai:metadata:generate'] } } as any;
}

describe('AI capability controller', () => {
  it('uses verified issuer identity across service-auth key rotation', async () => {
    const submitCapability = vi.fn(async (callerService: string) => ({ requestId: 'same-logical-request', status: 'SETTLED', callerService }));
    const controller = new AiCapabilityController({ submitCapability } as any);

    await controller.submit('creator-metadata', request('course-key-v1'));
    await controller.submit('creator-metadata', request('course-key-v2'));

    expect(submitCapability.mock.calls.map(([caller]) => caller)).toEqual(['course-service', 'course-service']);
  });

  it('returns a numeric API error code and a stable business reason without raw details', async () => {
    const controller = new AiCapabilityController({ submitCapability: vi.fn(async () => { throw new AiCapabilityError('REQUEST_MISMATCH'); }) } as any);

    await expect(controller.submit('creator-metadata', request('course-key-v1'))).rejects.toMatchObject({
      response: { code: 409, data: { reason: 'REQUEST_MISMATCH' }, message: expect.any(String) },
      status: 409,
    });
  });
});
