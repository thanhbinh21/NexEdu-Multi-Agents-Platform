import { describe, expect, it, vi } from 'vitest';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';

describe('AI governance admission', () => {
  it('applies durable feature maintenance before admitting qualification-only candidates', async () => {
    const candidates = [{ capability: 'research-text', eligibilityState: 'QUALIFICATION_ONLY' }];
    const registry = { getCapabilityCandidates: vi.fn(() => candidates) };
    const governance = { read: vi.fn().mockResolvedValue({ revision: 3, config: { features: {
      'learning-assistant': { enabled: false }, 'career-intelligence': { enabled: true },
      'creator-assistance': { enabled: true }, 'image-generation': { enabled: true }, transcription: { enabled: true },
    } } }) };
    const service = new AiCapabilityService({} as never, registry as never);
    (service as any).governance = governance;
    await expect((service as any).governedCandidates('research-text', true)).resolves.toEqual([]);
    expect(governance.read).toHaveBeenCalledTimes(1);
  });

  it('serializes feature admission with an admin pause before creating a new request', async () => {
    const tx = {
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 0),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
    };
    const prisma = { $transaction: vi.fn(async (work: (db: unknown) => unknown) => work(tx)) };
    const governance = { assertEnabled: vi.fn(async () => { throw { code: 'AI_FEATURE_DISABLED' }; }) };
    const service = new AiCapabilityService(prisma as never, undefined, undefined, undefined, undefined, undefined, undefined,
      governance as never);
    const request = { requestId: 'career-request', purpose: 'career-intelligence', operation: 'ANALYSIS' };

    await expect((service as any).createRequest('career-service', request, 'hash', { provider: 'deepseek' },
      { generation: 1, state: 'ACTIVE' }, new Date())).rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED' });

    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(governance.assertEnabled).toHaveBeenCalledWith('career-intelligence', tx);
  });
});
