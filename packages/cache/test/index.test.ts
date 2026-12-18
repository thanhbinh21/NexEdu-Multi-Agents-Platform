import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock, loggerErrorMock, loggerWarnMock, handlers } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  loggerErrorMock: vi.fn(),
  loggerWarnMock: vi.fn(),
  handlers: {} as Record<string, (error: Error) => void>,
}));

vi.mock('redis', () => ({ createClient: createClientMock }));
vi.mock('@lms/logger', () => ({ logger: { error: loggerErrorMock, warn: loggerWarnMock, info: vi.fn(), debug: vi.fn() } }));

describe('cache Redis diagnostics', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    for (const key of Object.keys(handlers)) delete handlers[key];
  });

  it('does not write initial connection errors to logs', async () => {
    vi.useFakeTimers();
    try {
      createClientMock.mockReturnValue({
        connect: vi.fn().mockRejectedValue(new Error('UPSTASH_TOKEN_SENTINEL')),
        on: vi.fn(),
      });
      const { initCache } = await import('../src/index.js');
      await initCache('rediss://private-fixture');
      expect(loggerWarnMock).toHaveBeenCalledWith({ code: 'CACHE_REDIS_INITIAL_CONNECT_FAILED' }, 'Cache Redis initial connection failed; background retry continues');
      expect(JSON.stringify(loggerWarnMock.mock.calls)).not.toContain('UPSTASH_TOKEN_SENTINEL');
    } finally { vi.clearAllTimers(); vi.useRealTimers(); }
  });

  it('does not write Redis event errors to logs', async () => {
    vi.useFakeTimers();
    try {
      createClientMock.mockImplementation(() => ({
        connect: vi.fn().mockResolvedValue(undefined),
        on: vi.fn((event: string, handler: (error: Error) => void) => { handlers[event] = handler; }),
      }));
      const { initCache } = await import('../src/index.js');
      await initCache('rediss://private-fixture');
      handlers.error?.(new Error('UPSTASH_TOKEN_SENTINEL'));
      expect(loggerErrorMock).toHaveBeenCalledWith({ code: 'CACHE_REDIS_ERROR' }, 'Cache Redis error');
      expect(JSON.stringify(loggerErrorMock.mock.calls)).not.toContain('UPSTASH_TOKEN_SENTINEL');
    } finally { vi.clearAllTimers(); vi.useRealTimers(); }
  });

  it('configures TLS keepalive pingInterval and skips oversized payloads above 512 KB', async () => {
    const getMock = vi.fn().mockResolvedValue(null);
    const setExMock = vi.fn().mockResolvedValue('OK');
    createClientMock.mockImplementation(() => ({
      isReady: true,
      connect: vi.fn().mockResolvedValue(undefined),
      get: getMock,
      setEx: setExMock,
      on: vi.fn((event: string, handler: () => void) => {
        if (event === 'ready') setTimeout(handler, 0);
      }),
    }));

    const { initCache, cacheGet } = await import('../src/index.js');
    await initCache('rediss://upstash-fixture:6379');
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(createClientMock).toHaveBeenCalledWith(expect.objectContaining({
      pingInterval: 180_000,
      socket: expect.objectContaining({
        tls: true,
        connectTimeout: 5_000,
      }),
    }));

    const largeValue = { blob: 'x'.repeat(600_000) };
    const largeResult = await cacheGet('cache:large', async () => largeValue, 300);
    expect(largeResult).toEqual(largeValue);
    expect(setExMock).not.toHaveBeenCalled();

    const exact = 'a'.repeat(512 * 1024 - 2);
    await cacheGet('cache:exact', async () => exact);
    await cacheGet('cache:oversized', async () => exact + 'a');
    expect(setExMock).toHaveBeenCalledTimes(1);
    expect(setExMock).toHaveBeenCalledWith('cache:exact', 300, JSON.stringify(exact));
    expect(loggerWarnMock).toHaveBeenCalledWith({ code: 'CACHE_VALUE_TOO_LARGE', bytes: 524289 }, expect.any(String));
    const smallValue = { ok: true };
    const smallResult = await cacheGet('cache:small', async () => smallValue, 300);
    expect(smallResult).toEqual(smallValue);
    expect(setExMock).toHaveBeenCalledWith('cache:small', 300, JSON.stringify(smallValue));
  });
});
