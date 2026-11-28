import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiUseGuard } from '../../../src/integrations/auth/ai-use.guard.js';
import { AgentAccountClient } from '../../../src/integrations/auth/agent-account.client.js';
import { AiGovernanceService } from '../../../src/capabilities/ai-governance.service.js';
const account = { id: 'actor', role: 'ADMIN', status: 'ACTIVE' };
afterEach(() => vi.restoreAllMocks());
describe('AI serving access guard', () => {
  it('allows any active actor to read feature status and recover original owned work', async () => {
    const assert = vi.spyOn(AgentAccountClient.prototype, 'getAccount').mockResolvedValue(account as never);
    const enabled = vi.spyOn(AiGovernanceService.prototype, 'assertEnabled').mockRejectedValue(new Error('AI_FEATURE_DISABLED'));
    const guard = new AiUseGuard({} as never);
    for (const req of [{ method: 'GET', url: '/internal/learning-companion/capabilities' }, { method: 'POST', url: '/internal/learning-operator/tasks/t/recover' }]) {
      expect(await guard.canActivate({ switchToHttp: () => ({ getRequest: () => ({ ...req, headers: { 'x-user-id': 'actor' } }) }) } as never)).toBe(true);
    }
    expect(assert).toHaveBeenCalledTimes(2);
    expect(enabled).not.toHaveBeenCalled();
  });
  it('does not require AI capability grants for a Research child route', async () => {
    const assert = vi.spyOn(AgentAccountClient.prototype, 'getAccount').mockResolvedValue(account as never);
    vi.spyOn(AiGovernanceService.prototype, 'assertEnabled').mockResolvedValue(0);
    const guard = new AiUseGuard({} as never);
    const req = { method: 'POST', url: '/internal/learning-companion/conversations/c/research', headers: { 'x-user-id': 'actor' } };
    expect(await guard.canActivate({ switchToHttp: () => ({ getRequest: () => req }) } as never)).toBe(true);
    expect(assert).toHaveBeenCalledWith(expect.objectContaining({ userId: 'actor' }));
  });
  it('keeps owned history and cancellation readable while feature use is disabled', async () => {
    vi.spyOn(AgentAccountClient.prototype, 'getAccount').mockResolvedValue(account as never);
    const assert = vi.spyOn(AgentAccountClient.prototype, 'getAccount').mockResolvedValue(account as never);
    const guard = new AiUseGuard({} as never);
    for (const req of [{ method: 'GET', url: '/internal/learning-companion/conversations/c' }, { method: 'POST', url: '/internal/research/tasks/t/cancel' }]) {
      expect(await guard.canActivate({ switchToHttp: () => ({ getRequest: () => ({ ...req, headers: { 'x-user-id': 'actor' } }) }) } as never)).toBe(true);
    }
    expect(assert).toHaveBeenCalledTimes(2);
  });
});
