import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { GeminiGenerationService } from '../../src/ai/gemini-generation.service.js';

const requestId = '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0';
const profile = {
  capability: 'creator-metadata' as const,
  configured: true,
  enabled: true,
  provider: 'gemini',
  model: 'gemini-3.5-flash-lite',
  routeVersion: 'approved-route-v1',
  profileVersion: 'metadata-profile-v1',
  termsVersion: 'metadata-terms-v1',
  disclosure: 'Reviewed metadata is sent to the approved provider.',
  maxOutputTokens: 2_000,
};
const settled = {
  requestId,
  status: 'SETTLED' as const,
  usage: { inputTokens: 8, outputTokens: 4 },
  result: { text: '{"courseTitle":"Reviewed title"}', model: profile.model, providerCalls: 1 },
  expiresAt: '2026-10-30T18:00:00.000Z',
};

describe('GeminiGenerationService keyless compatibility facade', () => {
  it('submits the bounded metadata capability through the central typed client', async () => {
    const ai = {
      getCapabilityProfile: vi.fn(async () => profile),
      generateCapability: vi.fn(async () => settled),
    };
    const service = new GeminiGenerationService(ai as never);

    const result = await service.generate({
      purpose: 'creator-metadata', prompt: 'Reviewed course source', schema: { type: 'object' },
      requestId, maxOutputTokens: 500,
    }, 'trace-fixture');

    expect(ai.getCapabilityProfile).toHaveBeenCalledWith('creator-metadata', 'trace-fixture');
    const request = ai.generateCapability.mock.calls[0]![0];
    expect(request).toMatchObject({
      requestId,
      purpose: 'creator-metadata',
      provenance: { source: 'LEARNING_FACADE', requestId },
      inputSchema: 'gemini.text.v1',
      dataPolicy: 'GENERAL',
      consent: { termsVersion: profile.termsVersion, profileVersion: profile.profileVersion, accepted: true },
      input: { prompt: 'Reviewed course source', schema: { type: 'object' } },
      options: { maxOutputTokens: 500 },
    });
    expect(request.inputHash).toBe(serviceBodyHash(request.input));
    expect(request).not.toHaveProperty('model');
    expect(result).toMatchObject({ model: profile.model, text: settled.result.text, providerCalls: 1, usage: { inputTokens: 8, outputTokens: 4 } });
  });

  it('fails closed when the central metadata profile is disabled without submitting a request', async () => {
    const ai = {
      getCapabilityProfile: vi.fn(async () => ({ ...profile, enabled: false })),
      generateCapability: vi.fn(),
    };
    const service = new GeminiGenerationService(ai as never);

    await expect(service.generate({ purpose: 'creator-metadata', prompt: 'Reviewed source', schema: {} }))
      .rejects.toMatchObject({ status: 503 });
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('rejects legacy model overrides that do not match the central route profile', async () => {
    const ai = {
      getCapabilityProfile: vi.fn(async () => profile),
      generateCapability: vi.fn(),
    };
    const service = new GeminiGenerationService(ai as never);

    await expect(service.generate({
      purpose: 'creator-metadata', prompt: 'Reviewed source', schema: {}, model: 'caller-selected-model',
    })).rejects.toMatchObject({ status: 503 });
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('does not return a non-settled or mismatched central result as generated content', async () => {
    const ai = {
      getCapabilityProfile: vi.fn(async () => profile),
      generateCapability: vi.fn(async () => ({ ...settled, status: 'UNKNOWN' as const })),
    };
    const service = new GeminiGenerationService(ai as never);

    await expect(service.generate({ purpose: 'creator-metadata', prompt: 'Reviewed source', schema: {}, requestId }))
      .rejects.toMatchObject({ status: 503 });
  });
});
