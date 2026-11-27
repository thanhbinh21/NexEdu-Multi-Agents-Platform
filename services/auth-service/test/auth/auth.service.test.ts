import { authException } from '../../src/auth/auth-errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { AuthService } from '../../src/auth/auth.service';
import { EmailVerificationService } from '../../src/auth/email-verification.service';
import { AccountProfileService } from '../../src/auth/account-profile.service';
import { AuthSessionService } from '../../src/auth/session.service';
import { GoogleOAuthService } from '../../src/auth/google-oauth.service';

const authMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  hash: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
  postAuthEmailNotification: vi.fn(),
  redisEval: vi.fn(),
  redisGet: vi.fn(),
  redisTtl: vi.fn(),
  redisSet: vi.fn(),
  redisDel: vi.fn(),
  redisPing: vi.fn(),
  redisMarkRotation: vi.fn(),
  redisWasRotated: vi.fn(),
  loggerInfo: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('bcryptjs', () => ({ default: { compare: authMocks.compare, hash: authMocks.hash } }));
vi.mock('../../src/lib/jwt', () => ({
  generateTokenPair: authMocks.generateTokenPair,
  verifyToken: authMocks.verifyToken,
}));
vi.mock('../../src/lib/redis', () => ({
  setSession: authMocks.setSession,
  deleteSession: authMocks.deleteSession,
  getRedisClient: () => ({
    isReady: true,
    eval: authMocks.redisEval,
    get: authMocks.redisGet,
    ttl: authMocks.redisTtl,
    set: authMocks.redisSet,
    del: authMocks.redisDel,
    ping: authMocks.redisPing,
  }),
  markRefreshTokenRotated: authMocks.redisMarkRotation,
  wasRefreshTokenRotated: authMocks.redisWasRotated,
}));
vi.mock('../../src/lib/env', () => ({
  getEnv: () => ({
    JWT_SECRET: 'test-secret',
    INTERNAL_SERVICE_SECRET: 'internal-test-secret',
    PLATFORM_SERVICE_URL: 'http://localhost:3004',
    AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes',
  }),
}));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: authMocks.writeAuditLog }));
vi.mock('../../src/auth/auth-email-notification', () => ({
  postAuthEmailNotification: authMocks.postAuthEmailNotification,
}));
vi.mock('@lms/logger', () => ({ logger: {
  info: authMocks.loggerInfo,
  warn: authMocks.loggerWarn,
  error: authMocks.loggerError,
} }));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));

function createPrismaMock() {
  return {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
      create: vi.fn(),
    },
    authChallenge: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    refreshToken: {
      findUnique: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    authSession: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { findMany: vi.fn(), deleteMany: vi.fn() },
    notificationOutbox: { upsert: vi.fn() },
    passwordResetToken: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    googleOAuthState: { updateMany: vi.fn() },
    googleOAuthHandoff: { updateMany: vi.fn() },
    googleOAuthIdentity: { findUnique: vi.fn() },
    $transaction: vi.fn(),
    $executeRawUnsafe: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
  };
}

describe('AuthService containment policy', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    const sessions = new AuthSessionService(prisma as any);
    service = new AuthService(
      prisma as any,
      new EmailVerificationService(prisma as any),
      new AccountProfileService(prisma as any),
      sessions,
      new GoogleOAuthService(prisma as any, sessions),
    );
    authMocks.compare.mockResolvedValue(true);
    authMocks.hash.mockResolvedValue('hashed-new-password');
    authMocks.generateTokenPair.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
    authMocks.postAuthEmailNotification.mockResolvedValue({ messageId: 'mail-1', simulated: false });
    authMocks.redisEval.mockResolvedValue([1, 1, 900, 86400]);
    authMocks.redisGet.mockResolvedValue('0');
    authMocks.redisTtl.mockResolvedValue(300);
    authMocks.redisSet.mockResolvedValue('OK');
    authMocks.redisDel.mockResolvedValue(1);
    authMocks.redisPing.mockResolvedValue('PONG');
    authMocks.redisMarkRotation.mockResolvedValue(true);
    authMocks.redisWasRotated.mockResolvedValue(false);
    authMocks.writeAuditLog.mockResolvedValue({ id: 'audit-1' });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.authSession.create.mockResolvedValue({ id: 'session-1' });
    prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
    prisma.notificationOutbox.upsert.mockResolvedValue({ id: 'outbox-1' });
    prisma.$transaction.mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
  });

  it('records that an avatar was explicitly customized, including when it is cleared', async () => {
    prisma.user.update.mockResolvedValue({
      id: 'creator-1', email: 'creator@example.test', name: 'Creator', username: 'creator', avatar: null, role: 'CREATOR',
    });
    const req = { headers: { 'x-user-id': 'creator-1' } } as any;

    await service.updateAvatar(req, { avatarUrl: 'https://media.example.test/avatar.webp' }, 'trace-avatar-set');
    expect(prisma.user.update).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 'creator-1' },
      data: { avatar: 'https://media.example.test/avatar.webp', avatarCustomized: true },
    }));

    await service.updateAvatar(req, { avatarUrl: null }, 'trace-avatar-clear');
    expect(prisma.user.update).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 'creator-1' },
      data: { avatar: null, avatarCustomized: true },
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('denies public Creator registration without an invitation ticket', async () => {
    await expect(service.register({
      email: 'creator@example.test', password: 'A-long-password-for-registration1!', name: 'Creator', accountType: 'CREATOR',
    }, 'trace-register')).rejects.toMatchObject({ status: 403 });

    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it('returns a pending registration challenge without creating an account or session', async () => {
    const result = await service.register({
      email: 'learner@example.test', password: 'A-long-password-for-registration1!', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-pending');

    expect(result.code).toBe(202);
    expect(result.data).toMatchObject({
      verificationRequired: true,
      challengeTicket: expect.any(String),
      expiresAt: expect.any(String),
      resendAvailableAt: expect.any(String),
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('does not mint tokens for a %s account during login', async (status) => {
    const user = {
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status,
    };
    prisma.user.findMany.mockResolvedValue([user]);

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'INVALID_CREDENTIALS' } } });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('runs bcrypt for an unknown email before returning the generic credential error', async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await expect(service.login({ email: 'unknown@example.test', password: 'wrong-password' }, 'trace-login-unknown'))
      .rejects.toMatchObject({ status: 401 });

    expect(authMocks.compare).toHaveBeenCalledWith('wrong-password', expect.any(String));
  });

  it('records an unknown login failure under an HMAC key without retaining the address', async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await expect(service.login({ email: 'unknown@example.test', password: 'wrong-password' }, 'trace-login-unknown-audit'))
      .rejects.toMatchObject({ status: 401 });

    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: expect.stringMatching(/^[a-f0-9]{64}$/), actorRole: 'SYSTEM', action: 'AUTH_LOGIN_FAILURE',
      resourceType: 'AUTH_DIAGNOSTIC', resourceId: expect.stringMatching(/^[a-f0-9]{64}$/),
      payload: { stage: 'PASSWORD_LOGIN', reason: 'INVALID_CREDENTIALS' }, traceId: 'trace-login-unknown-audit',
    }), prisma);
    expect(JSON.stringify(authMocks.writeAuditLog.mock.calls)).not.toContain('unknown@example.test');
  });

  it('does not mint login tokens for an active Admin outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.user.findMany.mockResolvedValue([{
      id: 'admin-1', email: 'blocked@example.test', password: 'hash', name: 'Admin', username: 'admin', role: 'ADMIN', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', password: 'hash', name: 'Admin', username: 'admin', avatar: null, role: 'ADMIN', status: 'ACTIVE',
    });

    await expect(service.login({ email: 'blocked@example.test', password: 'password123' }, 'trace-login-admin-denied'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('revokes and rejects a refresh token for a %s account', async (status) => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status },
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1', sessionId: null } });
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('does not rotate refresh tokens for an active Admin outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE',
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'admin-1' });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh-admin-denied'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it('hashes the refresh token before storing it in the database on login and refresh', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'STUDENT', status: 'ACTIVE',
    });

    await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        token: expect.stringMatching(/^[a-f0-9]{64}$/), // SHA-256 hex hash
        userId: 'user-1',
      }),
    });
  });

  it('creates a PASSWORD session family and records its login audit before issuing credentials', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'LEARNER', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-family');

    const tokenPayload = authMocks.generateTokenPair.mock.calls[0]?.[0];
    expect(tokenPayload.sid).toEqual(expect.any(String));
    expect(prisma.authSession.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      id: tokenPayload.sid, userId: 'user-1', method: 'PASSWORD', persistence: 'SESSION',
      createdAt: expect.any(Date), lastSeenAt: expect.any(Date), expiresAt: expect.any(Date), revokedAt: null,
    }) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ sessionId: tokenPayload.sid }) });
    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'user-1', actorRole: 'LEARNER', action: 'USER_LOGIN', resourceType: 'USER', resourceId: 'user-1',
      payload: { method: 'PASSWORD', authSecurityEventVersion: 1 }, traceId: 'trace-login-family',
    }), prisma);
  });

  it('uses a short-lived refresh session when remember-me is disabled', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    await service.login({ email: 'learner@example.test', password: 'password123', rememberMe: false }, 'trace-login');

    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), 24 * 60 * 60);
    const expiry = prisma.refreshToken.create.mock.calls[0]?.[0]?.data?.expiresAt as Date;
    expect(expiry.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
    expect(expiry.getTime()).toBeLessThan(Date.now() + 25 * 60 * 60 * 1000);
  });

  it('defaults to a session-only login with authoritative persistence and expiry metadata', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'LEARNER', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    const result = await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-session');

    expect(result.data.session).toMatchObject({ persistence: 'session', expiresAt: expect.any(String) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ persistence: 'SESSION', expiresAt: expect.any(Date) }),
    });
    expect(authMocks.redisDel).toHaveBeenCalledWith(expect.stringMatching(/^auth:login-failures:15m:[a-f0-9]{64}$/));
    expect(authMocks.redisDel.mock.invocationCallOrder[0]).toBeLessThan(authMocks.generateTokenPair.mock.invocationCallOrder[0]);
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1' }), 'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
    );
  });

  it('does not issue a login session when the password changes after password verification', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'old-hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'new-hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-reset-race'))
      .rejects.toMatchObject({ status: 401 });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(authMocks.setSession).not.toHaveBeenCalled();
  });

  it.each([false, true])('reports email verification (%s) on a valid current session', async emailVerified => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
      emailVerifiedAt: emailVerified ? new Date('2026-10-27T00:00:00.000Z') : null,
    });

    const result = await (service as any).getSession({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    }, 'trace-session');

    expect(result.data.user).toMatchObject({ id: 'user-1', role: 'LEARNER', emailVerified });
    expect(result.data.sessionRevision).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects a revoked signed session before returning the session projection', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access', sid: 'revoked-session' });
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.authSession.findFirst.mockResolvedValue(null);

    await expect((service as any).getSession({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    }, 'trace-session-revoked'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'SESSION_INVALID' } } });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'user-1',
      authSessions: { some: { id: 'revoked-session', revokedAt: null, expiresAt: { gt: expect.any(Date) } } },
    } }));
    expect(prisma.authSession.findFirst).not.toHaveBeenCalled();
  });

  it('does not project a refresh token as a current browser session', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'refresh' });

    await expect((service as any).getSession({
      headers: { authorization: 'Bearer refresh-token', 'x-user-id': 'user-1' },
    }, 'trace-session-refresh'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'SESSION_INVALID' } } });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('reports hasPassword from Auth metadata and Google link from the owner identity row', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'google@example.test', status: 'ACTIVE', emailVerifiedAt: null, legacyAuthAllowed: true, passwordSetAt: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ id: 'google-id' });

    const result = await (service as any).getSecurityState({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    }, 'trace-security');

    expect(result.data).toEqual({ emailVerifiedAt: null, legacyAuthAllowed: true, hasPassword: false, googleLinked: true });
  });

  it('rejects a revoked signed session before returning private security state', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access', sid: 'revoked-session' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 0,
      password: 'password-hash', passwordSetAt: new Date(), emailVerifiedAt: null, legacyAuthAllowed: true,
    });
    prisma.authSession.findFirst.mockResolvedValue(null);

    await expect((service as any).getSecurityState({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    }, 'trace-security-revoked'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'SESSION_INVALID' } } });
  });

  it('creates a private PASSWORD_SETUP link only for an active account without a password', async () => {
    vi.useFakeTimers();
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'google@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 2,
      password: 'placeholder', passwordSetAt: null, emailVerifiedAt: null,
    });
    prisma.passwordResetToken.create.mockResolvedValue({ id: 'reset-1' });

    const result = await service.setupPassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-setup');

    expect(result.code).toBe(200);
    expect(result.data).toEqual({ requested: true });
    expect(prisma.passwordResetToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'user-1', purpose: 'PASSWORD_SETUP', tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/), expiresAt: expect.any(Date),
    }), select: { id: true } });
    expect(authMocks.postAuthEmailNotification).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('rejects password setup for an account that already has a password', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 0,
      password: 'existing-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });

    await expect(service.setupPassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-setup-already-set'))
      .rejects.toMatchObject({ status: 409, response: { data: { reason: 'PASSWORD_ALREADY_SET' } } });
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
  });

  it('requires the current password and shared invalidation path when changing a password', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });
    authMocks.compare.mockResolvedValueOnce(false);

    await expect(service.changePassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      currentPassword: 'wrong', newPassword: 'New-password-123!',
    }, 'trace-change-wrong'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'CURRENT_PASSWORD_INVALID' } } });
    expect(prisma.user.update).not.toHaveBeenCalled();

    authMocks.compare.mockResolvedValueOnce(true);
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    }).mockResolvedValueOnce({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'old-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    }).mockResolvedValueOnce({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });
    const result = await service.changePassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      currentPassword: 'correct-current', newPassword: 'New-password-123!',
    }, 'trace-change-good');

    expect(result.success).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: {
      password: 'hashed-new-password', passwordSetAt: expect.any(Date), authVersion: { increment: 1 },
    } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(prisma.googleOAuthHandoff.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
  });

  it('rejects a common compromised password before checking the current session password', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
      password: 'current-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.changePassword({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      currentPassword: 'current-password', newPassword: 'passwordpassword',
    }, 'trace-change-compromised'))
      .rejects.toMatchObject({ status: 400, response: { data: { reason: 'PASSWORD_POLICY_VIOLATION' } } });

    expect(authMocks.compare).not.toHaveBeenCalled();
    expect(authMocks.hash).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('issues a five-minute reauthentication ticket bound to the current session', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 3,
      password: 'password-hash', passwordSetAt: new Date(), emailVerifiedAt: new Date(),
    });

    const result = await service.reauthenticate({
      headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' },
    } as any, { currentPassword: 'current-password' }, 'trace-reauth-password');

    expect(result.code).toBe(200);
    expect(result.data.reauthTicket).toHaveLength(43);
    expect(prisma.authChallenge.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      purpose: 'REAUTH', userId: 'user-1', email: 'learner@example.test', authVersion: 3,
      sessionRevision: expect.stringMatching(/^[a-f0-9]{64}$/), ticketHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      expiresAt: expect.any(Date),
    }) });
    const stored = prisma.authChallenge.create.mock.calls[0]?.[0]?.data;
    expect(stored.ticketHash).not.toBe(result.data.reauthTicket);
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('issues tokens from current account identity inside the session lock', async () => {
    prisma.user.findMany.mockResolvedValue([{
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    }]);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER', status: 'ACTIVE',
    });

    const result = await service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login-current-identity');

    expect(result.data.user.role).toBe('LEARNER');
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', sid: expect.any(String) }),
      'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
    );
    expect(prisma.$executeRawUnsafe.mock.invocationCallOrder[0])
      .toBeLessThan(authMocks.generateTokenPair.mock.invocationCallOrder[0]);
  });

  it('does not extend a session-only refresh token during rotation', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'session-refresh', token: 'refresh', expiresAt,
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    const result = await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh');

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ expiresAt }) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data: expect.objectContaining({ persistence: 'SESSION' }) });
    expect(result.data.session).toEqual({ persistence: 'session', expiresAt: expiresAt.toISOString() });
    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), expect.any(Number));
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
  });

  it('mints refreshed tokens from the current role after acquiring the per-user session lock', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'CREATOR', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.refresh({ refreshToken: 'refresh' }, 'trace-refresh-current-role');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(authMocks.generateTokenPair).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', sid: expect.any(String) }),
      'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
    );
    expect(authMocks.setSession).toHaveBeenCalledWith('user-1', expect.objectContaining({ role: 'LEARNER' }), expect.any(Number));
  });

  it('throttles last-seen writes to one per five minutes during refresh', async () => {
    const now = Date.now();
    const expiresAt = new Date(now + 60_000);
    const session = {
      id: 'session-1', userId: 'user-1', method: 'PASSWORD', revokedAt: null,
      expiresAt, lastSeenAt: new Date(now - 60_000),
    };
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'stored-hash', userId: 'user-1', sessionId: session.id, consumedAt: null,
      expiresAt, persistence: 'SESSION', session, user: { id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' },
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1', sid: session.id });

    await service.refresh({ refreshToken: 'refresh-token' }, 'trace-refresh-last-seen');

    const update = prisma.authSession.updateMany.mock.calls[0]?.[0];
    expect(update).toMatchObject({
      where: { id: 'session-1', revokedAt: null, lastSeenAt: { lt: expect.any(Date) } },
      data: { lastSeenAt: expect.any(Date) },
    });
    expect((update.data.lastSeenAt as Date).getTime() - (update.where.lastSeenAt.lt as Date).getTime()).toBe(300_000);
  });

  it('uses the shared lock, password update, refresh revocation, and audit for public reset', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: 'reset-1', userId: 'user-1', usedAt: null, expiresAt,
    });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });

    const result = await service.confirmPasswordReset({ token: 'raw-token', newPassword: 'New-password-123!' }, 'trace-public-reset');

    expect(result.success).toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' }, data: {
        password: 'hashed-new-password', passwordSetAt: expect.any(Date), authVersion: { increment: 1 }, emailVerifiedAt: expect.any(Date),
      },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1', sessionId: null } });
    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'user-1', actorRole: 'LEARNER', action: 'USER_PASSWORD_RESET', resourceId: 'user-1',
      payload: { passwordReset: true, method: 'PUBLIC_RESET', authSecurityEventVersion: 1 }, traceId: 'trace-public-reset',
    }), prisma);
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
  });

  it('rejects a common compromised password for reset and password setup before reading the token', async () => {
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: 'reset-1', userId: 'user-1', purpose: 'PASSWORD_SETUP', usedAt: null, expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'LEARNER', status: 'ACTIVE', passwordSetAt: null });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.confirmPasswordReset({ token: 'raw-token', newPassword: 'passwordpassword' }, 'trace-reset-compromised'))
      .rejects.toMatchObject({ status: 400, response: { data: { reason: 'PASSWORD_POLICY_VIOLATION' } } });

    expect(authMocks.hash).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('accepts a legacy plaintext refresh token once and rotates it to a hash', async () => {
    const legacyToken = {
      id: 'legacy-refresh', token: 'legacy-token', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' },
      sessionId: null, consumedAt: null, createdAt: new Date(Date.now() - 60_000), persistence: 'SESSION',
    };
    prisma.refreshToken.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(legacyToken)
      .mockResolvedValueOnce(legacyToken);
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });

    const result = await service.refresh({ refreshToken: 'legacy-token' }, 'trace-refresh');

    expect(result.success).toBe(true);
    expect(prisma.refreshToken.findUnique).toHaveBeenNthCalledWith(2, {
      where: { token: 'legacy-token' }, include: { user: true, session: true },
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'legacy-refresh', sessionId: null, consumedAt: null }),
      data: { consumedAt: expect.any(Date) },
    }));
    expect(prisma.authSession.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'user-1', method: 'LEGACY' }) });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ token: expect.stringMatching(/^[a-f0-9]{64}$/) }),
    });
  });

  it('applies the refresh grace and late-reuse family revoke to the adopted legacy predecessor', async () => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-10-29T00:00:00.000Z');
    vi.setSystemTime(startedAt);
    const rawToken = 'legacy-token-for-family-reuse';
    const expiresAt = new Date(startedAt.getTime() + 60_000);
    const record: any = {
      id: 'legacy-refresh', token: rawToken, userId: 'user-1', sessionId: null, consumedAt: null,
      createdAt: new Date(startedAt.getTime() - 60_000), expiresAt, persistence: 'SESSION', session: null,
    };
    const user = { id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' };
    let session: any = null;
    prisma.refreshToken.findUnique.mockImplementation(async ({ where }: any) => {
      if (where.token && where.token !== record.token) return null;
      if (where.id && where.id !== record.id) return null;
      return { ...record, user, session };
    });
    prisma.refreshToken.updateMany.mockImplementation(async ({ where, data }: any) => {
      if (where.id !== record.id || where.token !== record.token) return { count: 0 };
      if (where.consumedAt === null && record.consumedAt === null) {
        record.consumedAt = data.consumedAt;
        return { count: 1 };
      }
      if (where.consumedAt instanceof Date && record.consumedAt?.getTime() === where.consumedAt.getTime()) {
        Object.assign(record, data);
        return { count: 1 };
      }
      return { count: 0 };
    });
    prisma.authSession.create.mockImplementation(async ({ data }: any) => {
      session = { ...data };
      return session;
    });
    prisma.authSession.updateMany.mockImplementation(async ({ where, data }: any) => {
      if (!session || where.id !== session.id || where.userId !== user.id || session.revokedAt) return { count: 0 };
      Object.assign(session, data);
      return { count: 1 };
    });
    prisma.user.findUnique.mockResolvedValue(user);
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });

    await service.refresh({ refreshToken: rawToken }, 'trace-legacy-first-rotate');
    expect(record.token).toMatch(/^[a-f0-9]{64}$/);
    expect(record.sessionId).toEqual(expect.any(String));
    expect(session.method).toBe('LEGACY');

    vi.setSystemTime(startedAt.getTime() + 5_000);
    await expect(service.refresh({ refreshToken: rawToken }, 'trace-legacy-grace'))
      .rejects.toMatchObject({ status: 409 });
    expect(authMocks.generateTokenPair).toHaveBeenCalledOnce();
    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();

    vi.setSystemTime(startedAt.getTime() + 10_001);
    await expect(service.refresh({ refreshToken: rawToken }, 'trace-legacy-late-reuse'))
      .rejects.toMatchObject({ status: 401 });
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith({
      where: { id: session.id, userId: 'user-1', revokedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { revokedAt: expect.any(Date) },
    });
    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_REFRESH_REUSE', resourceId: 'user-1' }), prisma);
    expect(prisma.notificationOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ metadata: expect.objectContaining({ securityEventType: 'REFRESH_REUSE' }) }),
    }));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('classifies a consumed refresh token using the clock after acquiring the user lock', async () => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-10-29T00:00:00.000Z');
    vi.setSystemTime(startedAt);
    const session = {
      id: 'session-1', userId: 'user-1', method: 'PASSWORD', revokedAt: null,
      expiresAt: new Date(startedAt.getTime() + 60_000),
    };
    const user = { id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' };
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'stored-hash', userId: user.id, sessionId: session.id,
      consumedAt: startedAt, expiresAt: session.expiresAt, persistence: 'SESSION', session, user,
    });
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.$executeRawUnsafe.mockImplementation(async () => {
      vi.setSystemTime(startedAt.getTime() + 11_000);
      return 1;
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: user.id, sid: session.id });

    await expect(service.refresh({ refreshToken: 'replayed-refresh-token' }, 'trace-refresh-delayed-lock'))
      .rejects.toMatchObject({ status: 401 });

    expect(prisma.authSession.updateMany).toHaveBeenCalledWith({
      where: { id: session.id, userId: user.id, revokedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.authSession.updateMany.mock.calls[0][0].data.revokedAt.getTime())
      .toBe(startedAt.getTime() + 11_000);
    expect(authMocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_REFRESH_REUSE', resourceId: user.id }), prisma,
    );
  });

  it('rejects an expired reauthentication proof after waiting for the user lock before Google link', async () => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-10-29T00:00:00.000Z');
    vi.setSystemTime(startedAt);
    const accessToken = 'access-token';
    const sessionId = 'session-1';
    const sessionRevision = createHash('sha256').update(accessToken).digest('hex');
    const user = {
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', password: 'password-hash',
      passwordSetAt: startedAt, emailVerifiedAt: startedAt, authVersion: 1,
    };
    authMocks.verifyToken.mockReturnValue({ type: 'access', userId: user.id, sid: sessionId, exp: Math.floor((startedAt.getTime() + 60_000) / 1000) });
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.authSession.findFirst.mockResolvedValue({ id: sessionId });
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', userId: user.id, authVersion: user.authVersion,
      sessionRevision, sessionId, consumedAt: null, expiresAt: new Date(startedAt.getTime() + 5 * 60_000),
    });
    prisma.authChallenge.updateMany.mockResolvedValue({ count: 1 });
    prisma.$executeRawUnsafe.mockImplementation(async () => {
      vi.setSystemTime(startedAt.getTime() + 5 * 60_000 + 1);
      return 1;
    });
    vi.spyOn(service, 'startGoogleAuthorization').mockResolvedValue({
      authorizationUrl: 'https://accounts.google.test/authorize', codeVerifier: 'verifier', pkceCookieName: 'cookie',
    });

    await expect(service.startGoogleLink(
      { headers: { authorization: `Bearer ${accessToken}`, 'x-user-id': user.id } } as any,
      { reauthTicket: 'r'.repeat(32) },
      'trace-link-delayed-lock',
    )).rejects.toMatchObject({ status: 401 });

    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(service.startGoogleAuthorization).not.toHaveBeenCalled();
  });

  it('does not revoke a session with an expired proof after waiting for the user lock', async () => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-10-29T00:00:00.000Z');
    vi.setSystemTime(startedAt);
    const accessToken = 'access-token';
    const sessionRevision = createHash('sha256').update(accessToken).digest('hex');
    const user = {
      id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', password: 'password-hash',
      passwordSetAt: startedAt, emailVerifiedAt: startedAt, authVersion: 1,
    };
    const currentSession = {
      id: 'current-session', userId: user.id, method: 'PASSWORD', revokedAt: null,
      expiresAt: new Date(startedAt.getTime() + 60 * 60_000),
    };
    const targetSession = {
      id: 'target-session', userId: user.id, method: 'GOOGLE', revokedAt: null,
      expiresAt: new Date(startedAt.getTime() + 60 * 60_000),
    };
    authMocks.verifyToken.mockReturnValue({ type: 'access', userId: user.id, sid: currentSession.id });
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.authSession.findFirst.mockImplementation(async ({ where }: any) => (
      where.id === currentSession.id ? currentSession : where.id === targetSession.id ? targetSession : null
    ));
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', userId: user.id, authVersion: user.authVersion,
      sessionRevision, sessionId: currentSession.id, consumedAt: null, expiresAt: new Date(startedAt.getTime() + 5 * 60_000),
    });
    prisma.authChallenge.updateMany.mockResolvedValue({ count: 1 });
    prisma.$executeRawUnsafe.mockImplementation(async () => {
      vi.setSystemTime(startedAt.getTime() + 5 * 60_000 + 1);
      return 1;
    });

    await expect(service.revokeSession(
      { headers: { authorization: `Bearer ${accessToken}`, 'x-user-id': user.id } } as any,
      targetSession.id,
      { reauthTicket: 'r'.repeat(32) },
      'trace-revoke-delayed-lock',
    )).rejects.toMatchObject({ status: 401 });

    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
  });

  it('increments authVersion and invalidates outstanding proofs when logging out', async () => {
    authMocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });

    const result = await service.logout({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, 'trace-logout');

    expect(result.success).toBe(true);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { authVersion: { increment: 1 } } });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1', sessionId: null } });
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith({ where: { userId: 'user-1', revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(prisma.googleOAuthHandoff.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', consumedAt: null } }));
    expect(authMocks.deleteSession).toHaveBeenCalledWith('user-1');
  });

  it('keeps the legacy become-educator endpoint as a non-mutating forbidden response', async () => {
    await expect(service.becomeEducator({ headers: { 'x-user-id': 'user-1' } } as any, 'trace-role'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  describe('Password Recovery flow', () => {
    it('returns a generic non-enumerating message on forgotPassword request', async () => {
      vi.useFakeTimers();
      prisma.user.findMany.mockResolvedValue([{
        id: 'user-1', email: 'user@example.test', status: 'ACTIVE',
      }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue({ usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'user@example.test', role: 'LEARNER', status: 'ACTIVE', passwordSetAt: new Date() });

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      expect(authMocks.postAuthEmailNotification).not.toHaveBeenCalled();
      await vi.runAllTimersAsync();
      expect(authMocks.postAuthEmailNotification).toHaveBeenCalledWith(
        '/internal/notification/password-reset-email',
        expect.objectContaining({ email: 'user@example.test', token: expect.stringMatching(/^[a-f0-9]{64}$/), expiresInMinutes: 15, purpose: 'PASSWORD_RESET' }),
        'auth-password-reset/pr-1',
        'trace-reset',
      );
      vi.useRealTimers();
    });

    it('returns the same generic response even if email does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await service.requestPasswordReset({ email: 'unknown@example.test' }, 'trace-reset');
      expect(res.success).toBe(true);
      expect(res.code).toBe(200);
      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(authMocks.postAuthEmailNotification).not.toHaveBeenCalled();
    });

    it('retains the reset token when delivery status is uncertain', async () => {
      vi.useFakeTimers();
      prisma.user.findMany.mockResolvedValue([{ id: 'user-1', email: 'user@example.test', status: 'ACTIVE' }]);
      prisma.passwordResetToken.create.mockResolvedValue({ id: 'pr-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue({ usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'user@example.test', role: 'LEARNER', status: 'ACTIVE', passwordSetAt: new Date() });
      authMocks.postAuthEmailNotification.mockImplementationOnce((_path: string, payload: Record<string, unknown>) => {
        const error = new Error('notification unavailable');
        Object.assign(error, {
          code: 'HTTP_502',
          config: { data: JSON.stringify(payload) },
          response: { status: 502, data: { data: { reason: 'AUTH_EMAIL_DELIVERY_UNCERTAIN' } } },
        });
        return Promise.reject(error);
      });

      const res = await service.requestPasswordReset({ email: 'user@example.test' }, 'trace-reset');
      await vi.runAllTimersAsync();

      expect(res.code).toBe(200);
      expect(res.message).toBe('If the account is eligible, password instructions will be sent.');
      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', usedAt: null }, data: { usedAt: expect.any(Date) },
      });
      expect(prisma.passwordResetToken.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'pr-1', usedAt: null } }));
      vi.useRealTimers();
      expect(authMocks.loggerWarn).toHaveBeenCalledWith({
        resetRecordId: 'pr-1', responseStatus: 502, reason: 'AUTH_EMAIL_DELIVERY_UNCERTAIN', errorCode: 'HTTP_502', traceId: 'trace-reset',
      }, 'Auth password email delivery failed');
      const serializedLogs = JSON.stringify(authMocks.loggerError.mock.calls);
      expect(serializedLogs).not.toContain('user@example.test');
      expect(serializedLogs).not.toMatch(/[a-f0-9]{64}/);
    });

    it('skips a reset email when its token was consumed before asynchronous dispatch', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        usedAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
      });

      await (service as any).sendPasswordResetEmail({
        recordId: 'pr-stale', email: 'user@example.test', token: 'private-reset-token',
        purpose: 'PASSWORD_RESET', traceId: 'trace-stale-reset',
      });

      expect(authMocks.postAuthEmailNotification).not.toHaveBeenCalled();
    });

    it('invalidates the exact reset record after a permanent mail rejection', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        usedAt: null, expiresAt: new Date(Date.now() + 60_000),
      });
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
      authMocks.postAuthEmailNotification.mockRejectedValueOnce({
        code: 'HTTP_503', response: { status: 503, data: { data: { reason: 'AUTH_EMAIL_REJECTED' } } },
      });

      await (service as any).sendPasswordResetEmail({
        recordId: 'pr-rejected', email: 'user@example.test', token: 'private-reset-token',
        purpose: 'PASSWORD_RESET', traceId: 'trace-rejected-reset',
      });

      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'pr-rejected', usedAt: null }, data: { usedAt: expect.any(Date) },
      });
    });
  });
});


it('Auth errors use approved messages without echoing technical diagnostics', () => {
  const response = authException(401, 'INVALID_CREDENTIALS', 'SQL provider configuration private', 'auth-trace').getResponse();
  expect(response).toMatchObject({ success: false, code: 401, data: { reason: 'INVALID_CREDENTIALS' }, trace_id: 'auth-trace' });
  expect(JSON.stringify(response)).not.toMatch(/SQL|provider|configuration|private/);
  expect(authException(429, 'RATE_LIMITED', 'internal limiter', 'trace', { retryAfterSeconds: 30 }).getResponse())
    .toMatchObject({ code: 429, data: { reason: 'RATE_LIMITED', retryAfterSeconds: 30 } });
  expect(authException(409, 'CREATOR_PROFILE_REQUIRED', 'internal details', 'trace-profile').getResponse())
    .toMatchObject({
      code: 409,
      message: 'Hãy mở hồ sơ Creator đầy đủ trong danh sách ứng viên để duyệt hoặc cấp lại lời mời.',
      data: { reason: 'CREATOR_PROFILE_REQUIRED' },
    });
});
