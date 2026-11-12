import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock, loggerErrorMock, loggerWarnMock, handlers } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  loggerErrorMock: vi.fn(),
  loggerWarnMock: vi.fn(),
  handlers: {} as Record<string, (error: Error) => void>,
}));

vi.mock('redis', () => ({ createClient: createClientMock }));
vi.mock('@lms/logger', () => ({ logger: { error: loggerErrorMock, warn: loggerWarnMock, info: vi.fn() } }));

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
});
