import { describe, expect, it, vi } from 'vitest';
import { CompanionService, type CompanionRuntimeConfig } from '../../src/learning-companion/companion.service.js';

describe('Companion current governance profile', () => {
  it('refreshes model consent and availability without a restart or legacy actor allowlist', async () => {
    const runtime = vi.fn().mockResolvedValue({ enabled: true, profileVersion: 'groq-profile-1', termsVersion: 'groq-terms-1' });
    const config = { enabled: false, mode: 'OFF', reason: 'OFF', maxSlots: 2, maxLiveJobs: 4,
      payloadRetentionMs: 86400000, metadataRetentionMs: 86400000, leaseMs: 10000, turnTimeoutMs: 60000, retrievalTimeoutMs: 8000 } as CompanionRuntimeConfig;
    const service = new CompanionService({} as never, config, {} as never, {} as never, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, runtime);
    const actor = { userId: 'admin-1', userRole: 'admin', traceId: 'governance-test' };
    expect(await service.capabilities(actor)).toMatchObject({ enabled: true, profileVersion: 'groq-profile-1', termsVersion: 'groq-terms-1' });
    expect(await service.capabilities({ ...actor, userRole: 'creator' })).toMatchObject({ enabled: true, profileVersion: 'groq-profile-1' });
    runtime.mockResolvedValue({ enabled: true, profileVersion: 'deepseek-profile-2', termsVersion: 'deepseek-terms-2' });
    expect(await service.capabilities(actor)).toMatchObject({ enabled: true, profileVersion: 'deepseek-profile-2' });
    runtime.mockResolvedValue({ enabled: false, profileVersion: 'deepseek-profile-2', termsVersion: 'deepseek-terms-2' });
    expect(await service.capabilities(actor)).toMatchObject({ enabled: false, profileVersion: null });
    expect(runtime).toHaveBeenCalledWith(actor);
  });
});
