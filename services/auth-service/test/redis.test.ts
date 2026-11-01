import { describe, expect, it, vi } from 'vitest';

const { client, logger } = vi.hoisted(() => ({
  client: { isReady: true, on: vi.fn(), connect: vi.fn(), setEx: vi.fn(), get: vi.fn(), del: vi.fn(), quit: vi.fn() },
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('redis', () => ({ createClient: () => client }));
vi.mock('@lms/logger', () => ({ logger }));
import { initRedis, setSession, getSession, deleteSession, closeRedis } from '../src/lib/redis.js';

describe('Auth session diagnostics', () => {
  it('keeps session identifiers and raw exceptions out of success and failure logs', async () => {
    const actor = 'private-user@example.com';
    const secret = 'rediss://user:private-password@host';
    await initRedis(secret);
    await setSession(actor, { token: 'private-token' });
    await deleteSession(actor);
    for (const method of [client.setEx, client.get, client.del]) method.mockRejectedValueOnce(new Error(secret));
    await setSession(actor, {});
    expect(await getSession(actor)).toBeNull();
    await deleteSession(actor);
    client.isReady = false;
    expect(await getSession(actor)).toBeNull();
    await deleteSession(actor);
    const diagnostics = JSON.stringify(Object.values(logger).flatMap(method => method.mock.calls));
    expect(diagnostics).not.toContain(actor);
    expect(diagnostics).not.toContain(secret);
    expect(diagnostics).not.toContain('private-token');
    await closeRedis();
  });
});
