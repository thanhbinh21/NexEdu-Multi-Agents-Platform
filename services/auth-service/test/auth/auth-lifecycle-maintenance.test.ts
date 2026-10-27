import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller';
import { CleanupService } from '../../src/cleanup/cleanup.service';

const limiter = vi.hoisted(() => ({ ready: vi.fn() }));
vi.mock('../../src/auth/auth-rate-limit', () => ({ isAuthRateLimiterReady: limiter.ready }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }));

describe('Auth lifecycle maintenance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reports unready when the abuse limiter is unavailable even with a healthy database', async () => {
    limiter.ready.mockResolvedValue(false);
    const status = vi.fn();
    const controller = new HealthController({ $queryRaw: vi.fn().mockResolvedValue([1]) } as any);
    const result = await controller.ready({ headers: {} } as any, { status } as any);
    expect(result.success).toBe(false);
    expect(status).toHaveBeenCalledWith(503);
    expect(result.data.ready).toBe(false);
  });

  it('requires both database and limiter before returning ready', async () => {
    limiter.ready.mockResolvedValue(true);
    const status = vi.fn();
    const query = vi.fn().mockResolvedValue([1]);
    const controller = new HealthController({ $queryRaw: query } as any);
    expect((await controller.ready({ headers: {} } as any, { status } as any)).success).toBe(true);
    query.mockRejectedValueOnce(new Error('Database unavailable'));
    expect((await controller.ready({ headers: {} } as any, { status } as any)).success).toBe(false);
    expect(status).toHaveBeenLastCalledWith(503);
  });

  it('bounds proof retention and never schedules removal of accounts or live proofs', async () => {
    const models = ['refreshToken', 'passwordResetToken', 'authChallenge', 'googleOAuthState', 'googleOAuthHandoff'];
    const db: any = Object.fromEntries(models.map(name => [name, { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) }]));
    const before = Date.now();
    await new CleanupService(db).cleanupExpiredRefreshTokens();
    for (const name of models) {
      expect(db[name].deleteMany).toHaveBeenCalledOnce();
      const expiry = db[name].deleteMany.mock.calls[0][0].where.expiresAt.lt;
      expect(expiry).toBeInstanceOf(Date);
      expect(expiry.getTime()).toBeLessThanOrEqual(Date.now());
      expect(expiry.getTime()).toBeGreaterThanOrEqual(before - 86400_000 - 1000);
    }
  });
});
