import { describe, expect, it, vi } from 'vitest';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';

describe('AI governance admission', () => {
  it('applies durable feature maintenance before admitting qualification-only candidates', async () => {
    const candidates = [{ capability: 'research-text', eligibilityState: 'QUALIFICATION_ONLY' }];
    const registry = { getCapabilityCandidates: vi.fn(() => candidates) };
    const governance = { read: vi.fn().mockResolvedValue({ revision: 3, config: { features: {
      'learning-assistant': { enabled: true }, 'career-intelligence': { enabled: true }, 'research-advisor': { enabled: false },
    } } }) };
    const service = new AiCapabilityService({} as never, registry as never);
    (service as any).governance = governance;
    await expect((service as any).governedCandidates('research-text', true)).resolves.toEqual([]);
    expect(governance.read).toHaveBeenCalledTimes(1);
  });
});
