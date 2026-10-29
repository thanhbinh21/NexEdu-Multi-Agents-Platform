import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ redis: { isReady: true, eval: vi.fn(), get: vi.fn(), ttl: vi.fn(), ping: vi.fn(), set: vi.fn(), del: vi.fn() } }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({ AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes' }) }));
vi.mock('../../src/lib/redis', () => ({ getRedisClient: () => mocks.redis }));

import { reserveLoginAttempt, clearLoginFailures, claimAuthFailureDiagnostic, consumeEmailActionBudget, isAuthRateLimiterReady, recordLoginFailure, takeChallengeResendCooldown } from '../../src/auth/auth-rate-limit';

describe('Auth email and login rate limits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redis.isReady = true;
    mocks.redis.eval.mockResolvedValue([1, 1, 900, 86400]);
    mocks.redis.get.mockResolvedValue('0');
    mocks.redis.ttl.mockResolvedValue(300);
    mocks.redis.ping.mockResolvedValue('PONG');
    mocks.redis.set.mockResolvedValue('OK');
  });

  it('uses hashed email keys and atomically consumes the shared send budget', async () => {
    await consumeEmailActionBudget(' Learner@Example.test ', 'trace-budget');

    const [, { keys, arguments: args }] = mocks.redis.eval.mock.calls[0] as [string, { keys: string[]; arguments: string[] }];
    expect(keys).toHaveLength(2);
    expect(keys.every((key) => !key.includes('learner') && !key.includes('Example'))).toBe(true);
    expect(args).toEqual(['900', '3', '86400', '20']);
  });

  it('returns a retry deadline when the shared 15-minute budget is exhausted', async () => {
    mocks.redis.eval.mockResolvedValue([4, 4, 321, 1200]);

    await expect(consumeEmailActionBudget('learner@example.test', 'trace-budget'))
      .rejects.toMatchObject({ status: 429, response: { code: 429, data: { reason: 'RATE_LIMITED', retryAfterSeconds: 321 } } });
  });

  it('fails closed when Redis is unavailable', async () => {
    mocks.redis.isReady = false;

    await expect(consumeEmailActionBudget('learner@example.test', 'trace-budget'))
      .rejects.toMatchObject({ status: 503, response: { code: 503, data: { reason: 'RATE_LIMITER_UNAVAILABLE' } } });
  });

  it('atomically refuses a login reservation when ten guesses are already outstanding or failed', async () => {
    mocks.redis.eval.mockResolvedValue([-1, 300]);

    await expect(reserveLoginAttempt('learner@example.test', 'trace-login'))
      .rejects.toMatchObject({ status: 429, response: { data: { reason: 'RATE_LIMITED', retryAfterSeconds: 300 } } });
    expect(mocks.redis.get).not.toHaveBeenCalled();
  });

  it('reports Redis readiness from the rate-limiter connection', async () => {
    await expect(isAuthRateLimiterReady()).resolves.toBe(true);
    mocks.redis.ping.mockRejectedValueOnce(new Error('down'));
    await expect(isAuthRateLimiterReady()).resolves.toBe(false);
  });

  it('reserves before password verification and does not charge the same failure twice', async () => {
    mocks.redis.eval.mockResolvedValue([2, 900]);
    mocks.redis.get.mockResolvedValue('2');
    await reserveLoginAttempt('learner@example.test', 'trace-login');
    await recordLoginFailure('learner@example.test', 'trace-login');
    expect(mocks.redis.eval).toHaveBeenCalledOnce();
    expect(mocks.redis.eval).toHaveBeenCalledWith(expect.stringContaining('INCR'), {
      keys: [expect.stringMatching(/^auth:login-failures:15m:[a-f0-9]{64}$/)],
      arguments: ['900', '10'],
    });
  });

  it('clears the reserved failure budget only after successful authentication', async () => {
    await clearLoginFailures('learner@example.test', 'trace-login');
    expect(mocks.redis.del).toHaveBeenCalledWith(expect.stringMatching(/^auth:login-failures:15m:[a-f0-9]{64}$/));
    mocks.redis.isReady = false;
    await expect(reserveLoginAttempt('learner@example.test', 'trace-login')).rejects.toMatchObject({ status: 503 });
    await expect(clearLoginFailures('learner@example.test', 'trace-login')).rejects.toMatchObject({ status: 503 });
  });

  it('acquires a challenge resend cooldown with Redis NX and expiry', async () => {
    await takeChallengeResendCooldown('challenge-1', 'trace-resend');

    expect(mocks.redis.set).toHaveBeenCalledWith('auth:challenge-resend:60s:challenge-1', '1', { EX: 60, NX: true });
  });

  it('limits auth failure diagnostics to one pseudonymous key per stage window', async () => {
    const accountKey = await claimAuthFailureDiagnostic(' Learner@Example.test ', 'PASSWORD_LOGIN');

    expect(accountKey).toMatch(/^[a-f0-9]{64}$/);
    expect(accountKey).not.toContain('learner');
    expect(mocks.redis.set).toHaveBeenCalledWith(`auth:diagnostic:15m:PASSWORD_LOGIN:${accountKey}`, '1', { EX: 900, NX: true });
  });
});
