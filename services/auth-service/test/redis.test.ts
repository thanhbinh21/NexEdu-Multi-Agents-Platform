import { describe, expect, it, vi } from 'vitest';

const { client, logger, createClientMock } = vi.hoisted(() => {
  const instance = { isReady: true, on: vi.fn(), connect: vi.fn(), setEx: vi.fn(), get: vi.fn(), del: vi.fn(), quit: vi.fn() };
  return {
    client: instance,
    logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
    createClientMock: vi.fn(() => instance),
  };
});
vi.mock('redis', () => ({ createClient: createClientMock }));
vi.mock('@lms/logger', () => ({ logger }));
import { initRedis, setSession, getSession, deleteSession, closeRedis } from '../src/lib/redis.js';

describe('Auth session diagnostics', () => {
  it('configures keepalive pingInterval and bounded reconnectStrategy that never stops permanently', async () => {
    await initRedis('rediss://user:private-password@upstash.test:6379');
    const options = createClientMock.mock.calls[0]?.[0] as {
      pingInterval?: number;
      socket?: { tls?: boolean; connectTimeout?: number; reconnectStrategy?: (retries: number) => number | false };
    };
    expect(options?.pingInterval).toBe(180_000);
    expect(options?.socket?.tls).toBe(true);
    expect(options?.socket?.connectTimeout).toBe(5_000);
    expect(options?.socket?.reconnectStrategy?.(1)).toBe(500);
    expect(options?.socket?.reconnectStrategy?.(4)).toBe(2000);
    expect(options?.socket?.reconnectStrategy?.(20)).toBe(5000);
    await closeRedis();
  });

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
