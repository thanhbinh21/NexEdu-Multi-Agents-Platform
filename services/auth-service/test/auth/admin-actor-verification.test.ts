import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const testSecret = vi.hoisted(() => 'auth-admin-actor-test-secret-at-least-32-bytes');
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({ JWT_SECRET: testSecret }) }));

import jwt from 'jsonwebtoken';
import { AuthSessionService } from '../../src/auth/session.service';

const actorId = 'admin-actor-1';
const sessionId = 'active-session-1';

function accessToken(overrides: Record<string, unknown> = {}, options: jwt.SignOptions = {}) {
  return jwt.sign({ userId: actorId, email: 'admin@example.test', role: 'ADMIN', type: 'access', sid: sessionId, ...overrides }, testSecret,
    { algorithm: 'HS256', expiresIn: '5m', ...options });
}

function fixture(user = { id: actorId, email: 'admin@example.test', role: 'ADMIN', status: 'ACTIVE', authVersion: 3 }, activeSession = true) {
  const prisma = {
    user: { findUnique: vi.fn(async () => user) },
    authSession: { findFirst: vi.fn(async () => activeSession ? { id: sessionId } : null) },
  };
  return { service: new AuthSessionService(prisma as never), prisma };
}

beforeEach(() => vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'admin@example.test'));
afterEach(() => vi.unstubAllEnvs());

describe('AuthSessionService current Admin actor proof', () => {
  it('returns only the current Admin identity after validating the signed access token and live session', async () => {
    const { service, prisma } = fixture();

    await expect(service.verifyCurrentAdminActor(accessToken(), 'trace-admin-proof')).resolves.toEqual({
      actorId, role: 'ADMIN', active: true,
    });
    expect(prisma.authSession.findFirst).toHaveBeenCalledWith({
      where: { id: sessionId, userId: actorId, revokedAt: null, expiresAt: { gt: expect.any(Date) } },
      select: { id: true },
    });
  });

  it.each([
    ['malformed token', 'not-a-jwt'],
    ['expired token', accessToken({}, { expiresIn: -1 })],
    ['refresh token', jwt.sign({ userId: actorId, role: 'ADMIN', type: 'refresh', sid: sessionId }, testSecret, { algorithm: 'HS256', expiresIn: '5m' })],
  ])('rejects a %s without returning an actor', async (_label, token) => {
    const { service } = fixture();

    await expect(service.verifyCurrentAdminActor(token, 'trace-admin-proof')).rejects.toMatchObject({ status: 401 });
  });

  it('requires a signed session id and rejects revoked or expired current sessions', async () => {
    const withoutSid = fixture();
    await expect(withoutSid.service.verifyCurrentAdminActor(accessToken({ sid: undefined }), 'trace-admin-proof'))
      .rejects.toMatchObject({ status: 401 });
    expect(withoutSid.prisma.user.findUnique).not.toHaveBeenCalled();

    const revoked = fixture(undefined, false);
    await expect(revoked.service.verifyCurrentAdminActor(accessToken(), 'trace-admin-proof')).rejects.toMatchObject({ status: 401 });
  });

  it.each([
    ['non-Admin account', { id: actorId, email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 3 }, 'ADMIN'],
    ['inactive Admin account', { id: actorId, email: 'admin@example.test', role: 'ADMIN', status: 'SUSPENDED', authVersion: 3 }, 'ADMIN'],
    ['stale non-Admin token role', { id: actorId, email: 'admin@example.test', role: 'ADMIN', status: 'ACTIVE', authVersion: 3 }, 'LEARNER'],
  ])('denies a %s', async (_label, user, tokenRole) => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'admin@example.test');
    const { service } = fixture(user);

    await expect(service.verifyCurrentAdminActor(accessToken({ role: tokenRole }), 'trace-admin-proof'))
      .rejects.toMatchObject({ status: 403 });
  });

  it('denies an Admin outside the current email allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'other@example.test');
    const { service } = fixture();

    await expect(service.verifyCurrentAdminActor(accessToken(), 'trace-admin-proof')).rejects.toMatchObject({ status: 403 });
  });
});
