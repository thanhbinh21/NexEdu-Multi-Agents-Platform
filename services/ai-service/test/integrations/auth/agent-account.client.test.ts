import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBounded } from '@lms/nestjs-common';
import { AgentAccountClient } from '../../../src/integrations/auth/agent-account.client.js';
vi.mock('@lms/nestjs-common', async original => ({ ...await original<typeof import('@lms/nestjs-common')>(),
  fetchBounded: vi.fn(), selectServiceAuthKey: vi.fn(() => ({})), createServiceAuthHeaders: vi.fn(() => ({})) }));
const id = '123e4567-e89b-42d3-a456-426614174000';
const account = (values = {}) => ({ id, role: 'ADMIN', status: 'ACTIVE', ...values });
function response(data: unknown) { vi.mocked(fetchBounded).mockImplementation(async () => new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 })); }
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
describe('canonical AI actor access', () => {
  it('allows any active canonical account without email verification, role, or AI grant checks', async () => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-only-secret');
    const client = new AgentAccountClient();
    response(account());
    await expect(client.assertActive({ userId: id, userRole: 'admin', traceId: '' })).resolves.toBeUndefined();
  });
  it('rejects inactive and actor-mismatched account responses', async () => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-only-secret');
    const client = new AgentAccountClient();
    for (const override of [{ status: 'SUSPENDED' }, { id: 'other' }]) {
      response(account(override));
      await expect(client.assertActive({ userId: id, userRole: 'admin', traceId: '' })).rejects.toThrow();
    }
  });
  it('resolves worker actor roles from current Auth authority rather than impersonating a learner', async () => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-only-secret');
    const actor = { userId: id, userRole: 'learner', traceId: '' };
    response(account());
    await new AgentAccountClient().assertActive(actor);
    expect(actor.userRole).toBe('admin');
  });
});
