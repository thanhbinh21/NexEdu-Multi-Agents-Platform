import { describe, expect, it } from 'vitest';
import { generateTokenPair, verifyToken } from '../../src/lib/jwt';

describe('JWT refresh deadlines', () => {
  it('honors a server-owned refresh expiry when minting a token pair', () => {
    const issuedAt = Math.floor(Date.now() / 1000);
    const pair = generateTokenPair({ userId: 'user-1', email: 'user@example.test', role: 'LEARNER' }, 'test-secret', '1800s');
    const payload = verifyToken(pair.refreshToken, 'test-secret') as ({ exp?: number; type?: string } | null);

    expect(payload?.type).toBe('refresh');
    expect(payload?.exp).toBeGreaterThan(issuedAt);
    expect((payload?.exp ?? 0) - issuedAt).toBeLessThanOrEqual(1800);
  });

  it('caps access tokens at the remaining session lifetime', () => {
    const issuedAt = Math.floor(Date.now() / 1000);
    const pair = generateTokenPair(
      { userId: 'user-1', email: 'user@example.test', role: 'LEARNER' },
      'test-secret', '60s', '60s',
    );
    const payload = verifyToken(pair.accessToken, 'test-secret') as ({ exp?: number; iat?: number; type?: string } | null);

    expect(payload?.type).toBe('access');
    expect(payload?.exp).toBeLessThanOrEqual(issuedAt + 60);
    expect((payload?.exp ?? 0) - (payload?.iat ?? 0)).toBeLessThanOrEqual(60);
  });
});
