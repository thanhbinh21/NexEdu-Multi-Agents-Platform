import { describe, expect, it, vi } from 'vitest';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';

describe('Operator current governance', () => {
  it('refreshes the approved model profile while preserving native Apply authorization', async () => {
    const current = vi.fn().mockResolvedValue({ enabled: true, configured: true, provider: 'groq', model: 'openai/gpt-oss-120b',
      profileVersion: 'groq-profile-1', termsVersion: 'groq-terms-1', disclosure: 'Current consent' });
    const tasks = new OperatorTaskService({} as never, { enabled: false, allowApply: false, profileVersion: 'old' } as never,
      undefined, undefined, undefined, current);
    const actor = { userId: 'admin-1', userRole: 'admin', traceId: 'test' };
    await tasks.refreshRuntimePolicy(actor);
    expect(tasks.policy).toMatchObject({ enabled: true, providerEnabled: true, allowApply: false,
      profileVersion: 'groq-profile-1', provider: { id: 'groq', model: 'openai/gpt-oss-120b', termsVersion: 'groq-terms-1' } });
    current.mockResolvedValue({ enabled: false, configured: true, profileVersion: 'disabled' });
    await tasks.refreshRuntimePolicy(actor);
    expect(tasks.policy.enabled).toBe(false);
    expect(current).toHaveBeenCalledWith(actor);
  });
});
