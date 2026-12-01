import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/auth/auth.service.js';
import { EmailVerificationService } from '../../src/auth/email-verification.service.js';
import { AccountProfileService } from '../../src/auth/account-profile.service.js';
import { AuthSessionService } from '../../src/auth/session.service.js';
import { GoogleOAuthService } from '../../src/auth/google-oauth.service.js';
import { hashOAuthSecret } from '../../src/auth/google-oauth.js';

const mocks = vi.hoisted(() => ({
  createGoogleAuthorizationRequest: vi.fn(),
  verifyGoogleIdToken: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('../../src/auth/google-oauth.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/auth/google-oauth.js')>()),
  createGoogleAuthorizationRequest: mocks.createGoogleAuthorizationRequest,
  verifyGoogleIdToken: mocks.verifyGoogleIdToken,
}));
vi.mock('../../src/lib/env.js', () => ({
  getEnv: () => ({
    JWT_SECRET: 'test-secret',
    GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    GOOGLE_REDIRECT_URL: 'http://localhost:8000/auth/google/callback',
    WEB_APP_URL: 'http://localhost:3000',
    AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes',
  }),
}));
vi.mock('../../src/lib/jwt.js', () => ({ generateTokenPair: mocks.generateTokenPair, verifyToken: mocks.verifyToken }));
vi.mock('../../src/lib/redis.js', () => ({
  setSession: mocks.setSession,
  deleteSession: mocks.deleteSession,
  markRefreshTokenRotated: vi.fn().mockResolvedValue(true),
  wasRefreshTokenRotated: vi.fn().mockResolvedValue(false),
  getRedisClient: () => null,
}));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

function createPrismaMock() {
  return {
    user: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    refreshToken: { create: vi.fn() },
    authSession: { create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    notificationOutbox: { upsert: vi.fn() },
    googleOAuthState: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    googleOAuthIdentity: { findUnique: vi.fn(), create: vi.fn() },
    creatorAccessRequest: { findUnique: vi.fn() },
    googleOAuthHandoff: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    authChallenge: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    $executeRawUnsafe: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
}

function mockEmailVerificationUpdate(prisma: ReturnType<typeof createPrismaMock>, user: { id: string; emailVerifiedAt: Date | null }) {
  prisma.user.update.mockImplementation(async ({ where, data }) => {
    if (where.id !== user.id || (where.emailVerifiedAt === null && user.emailVerifiedAt !== null)) {
      throw Object.assign(new Error('No record was found for an update'), { code: 'P2025' });
    }
    Object.assign(user, data);
    return user;
  });
  prisma.user.updateMany.mockImplementation(async ({ where, data }) => {
    if (where.id !== user.id || where.emailVerifiedAt !== null || user.emailVerifiedAt !== null) return { count: 0 };
    Object.assign(user, data);
    return { count: 1 };
  });
}

describe('AuthService Google OAuth boundary', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    vi.clearAllMocks();
    prisma = createPrismaMock();
    const sessions = new AuthSessionService(prisma as never);
    service = new AuthService(
      prisma as never,
      new EmailVerificationService(prisma as never),
      new AccountProfileService(prisma as never),
      sessions,
      new GoogleOAuthService(prisma as never, sessions),
    );
    prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
    mocks.createGoogleAuthorizationRequest.mockReturnValue({
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=raw-state',
      state: 'raw-state', nonce: 'raw-nonce', codeVerifier: 'raw-code-verifier',
    });
    mocks.generateTokenPair.mockReturnValue({ accessToken: 'access-token', refreshToken: 'refresh-token' });
    mocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access' });
    mocks.writeAuditLog.mockImplementation(async (input: { action: string }) => ({ id: `audit-${input.action}` }));
    prisma.authSession.create.mockResolvedValue({ id: 'session-google' });
    prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
    prisma.notificationOutbox.upsert.mockResolvedValue({ id: 'outbox-google' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id_token: 'signed-google-token' }) }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    expect(globalThis.fetch === originalFetch).toBe(true);
  });

  it('rejects an already consumed state before exchanging a provider code or writing identity', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({ id: 'state-used', consumedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) });
    await expect(service.completeGoogleCallback({ code: 'replayed-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'replay' })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
  });

  it('rejects a concurrent loser claiming the same state before provider exchange', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({ id: 'state-race', consumedAt: null, expiresAt: new Date(Date.now() + 60_000) });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.completeGoogleCallback({ code: 'race-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'state-race' })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
  });

  it('denies an inactive Google identity before creating a session handoff', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({ id: 'inactive-state', consumedAt: null, expiresAt: new Date(Date.now() + 60_000), codeVerifierHash: hashOAuthSecret('raw-code-verifier'), nonceHash: 'nonce-hash', intent: 'LOGIN' });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({ sub: 'inactive-subject', email: 'inactive@example.test', emailVerified: true });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'inactive-user' });
    prisma.user.findUnique.mockResolvedValue({ id: 'inactive-user', status: 'SUSPENDED' });
    await expect(service.completeGoogleCallback({ code: 'provider-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'inactive-google' })).rejects.toThrow();
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('denies a non-allowlisted Admin during Google callback before creating a handoff', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'admin-state', consumedAt: null, expiresAt: new Date(Date.now() + 60_000),
      codeVerifierHash: hashOAuthSecret('raw-code-verifier'), nonceHash: 'nonce-hash', intent: 'LOGIN',
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({ sub: 'admin-subject', email: 'blocked@example.test', emailVerified: true });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'admin-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', name: 'Admin', username: 'admin', avatar: null, role: 'ADMIN', status: 'ACTIVE',
    });

    await expect(service.completeGoogleCallback({
      code: 'provider-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-admin-denied',
    })).rejects.toMatchObject({ status: 403 });

    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('denies a previously created Google handoff when its Admin is no longer allowlisted', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-1', codeHash: 'hashed-handoff', userId: 'admin-1', authVersion: 0, consumedAt: null,
      expiresAt: new Date(Date.now() + 60_000), returnTo: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', name: 'Admin', username: 'admin', avatar: null, role: 'ADMIN', status: 'ACTIVE',
    });

    await expect(service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-google-handoff-admin-denied' }))
      .rejects.toMatchObject({ status: 403 });

    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('persists only hashes for state, nonce and verifier before redirecting to Google', async () => {
    const result = await service.startGoogleAuthorization({ intent: 'LOGIN', traceId: 'trace-google-1' });

    expect(result.authorizationUrl).toContain('accounts.google.com');
    expect(prisma.googleOAuthState.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        stateHash: expect.not.stringContaining('raw-state'),
        nonceHash: expect.not.stringContaining('raw-nonce'),
        codeVerifierHash: expect.not.stringContaining('raw-code-verifier'),
        intent: 'LOGIN',
      }),
    });
    const state = new URL(result.authorizationUrl).searchParams.get('state');
    expect(result.pkceCookieName).toBe(`oauth_google_pkce_${state}`);
  });

  it('stores a whitelisted Register origin in the server-owned OAuth state', async () => {
    await service.startGoogleAuthorization({ intent: 'LOGIN', origin: 'REGISTER', traceId: 'trace-google-register' });

    expect(prisma.googleOAuthState.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ intent: 'LOGIN', origin: 'REGISTER', returnTo: null }),
    });
  });

  it('keeps Google remember-me state server-owned and sets the checked deadline to seven days', async () => {
    const startedAt = Date.now();
    await service.startGoogleAuthorization({ intent: 'LOGIN', rememberMe: true, traceId: 'trace-google-remember' });

    const state = prisma.googleOAuthState.create.mock.calls[0]?.[0]?.data;
    expect(state).toMatchObject({ intent: 'LOGIN', rememberMe: true, sessionExpiresAt: expect.any(Date) });
    expect((state.sessionExpiresAt as Date).getTime()).toBeGreaterThan(startedAt + 6 * 24 * 60 * 60 * 1000);
    expect((state.sessionExpiresAt as Date).getTime()).toBeLessThan(startedAt + 8 * 24 * 60 * 60 * 1000);
  });

  it('rejects Google linking without a valid recent reauthentication proof', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'password-hash', passwordSetAt: new Date(),
      emailVerifiedAt: new Date(), authVersion: 1, role: 'LEARNER', status: 'ACTIVE',
    });
    prisma.authChallenge.findUnique.mockResolvedValue(null);

    await expect(service.startGoogleLink({ headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any, {
      reauthTicket: 'missing-proof', returnTo: '/profile?tab=security',
    }, 'trace-link-no-proof'))
      .rejects.toMatchObject({ status: 401, response: { data: { reason: 'REAUTHENTICATION_INVALID_OR_EXPIRED' } } });
    expect(prisma.googleOAuthState.create).not.toHaveBeenCalled();
  });

  it.each([
    { emailVerifiedAt: null, providerEmail: 'learner@example.test', shouldVerifyEmail: true },
    { emailVerifiedAt: new Date('2026-01-01T00:00:00Z'), providerEmail: 'learner@example.test', shouldVerifyEmail: true },
    { emailVerifiedAt: null, providerEmail: 'other@example.test', shouldVerifyEmail: false },
  ])('links and safely repeats a session-bound handoff with verification state %s', async ({ emailVerifiedAt, providerEmail, shouldVerifyEmail }) => {
    const sessionRevision = hashOAuthSecret('access-token');
    const user = {
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      password: 'password-hash', passwordSetAt: new Date(), emailVerifiedAt, authVersion: 1,
      role: 'LEARNER', status: 'ACTIVE',
    };
    let identity: { id: string; provider: string; providerSubject: string; userId: string; email: string } | null = null;
    let verificationAfterFirstLink: Date | null = emailVerifiedAt;
    mockEmailVerificationUpdate(prisma, user);
    prisma.googleOAuthHandoff.findUnique.mockImplementation(async ({ where }) => ({
      id: where.codeHash, codeHash: where.codeHash, intent: 'LINK', userId: 'user-1', authVersion: 1, sessionRevision,
      reauthChallengeId: 'reauth-1', providerSubject: 'google-subject', providerEmail,
      returnTo: '/profile?tab=security', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    }));
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockImplementation(async () => user);
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', consumedAt: new Date(), userId: 'user-1',
      authVersion: 1, sessionRevision,
    });
    prisma.googleOAuthIdentity.findUnique.mockImplementation(async () => identity);
    prisma.googleOAuthIdentity.create.mockImplementation(async ({ data }) => {
      identity = { id: 'identity-1', ...data };
      return identity;
    });
    prisma.user.findMany.mockResolvedValue(shouldVerifyEmail ? [{ id: 'user-1', email: user.email }] : []);

    for (const attempt of [1, 2]) {
      const response = await service.exchangeGoogleHandoff({
        handoff: `raw-handoff-${attempt}`,
        req: { headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any,
        traceId: `trace-link-exchange-${attempt}`,
      });

      expect(response.data).toEqual({ linked: true, returnTo: '/profile?tab=security' });
      if (attempt === 1) verificationAfterFirstLink = user.emailVerifiedAt;
      else expect(user.emailVerifiedAt).toBe(verificationAfterFirstLink);
    }

    expect(identity).toMatchObject({ id: 'identity-1', provider: 'GOOGLE', providerSubject: 'google-subject', userId: 'user-1' });
    expect(prisma.googleOAuthIdentity.create).toHaveBeenCalledTimes(1);
    expect(mocks.writeAuditLog).toHaveBeenCalledTimes(1);
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      action: 'USER_GOOGLE_LINKED', resourceType: 'USER', resourceId: 'user-1',
    }), prisma);
    expect(prisma.notificationOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: 'audit-USER_GOOGLE_LINKED' },
      create: expect.objectContaining({
        recipientUserId: 'user-1', sourceResourceType: 'USER', sourceResourceId: 'user-1',
        metadata: { securityEventType: 'GOOGLE_LINKED', recipientEmailSnapshot: 'learner@example.test' },
      }),
    }));
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(shouldVerifyEmail ? 2 : 0);
    if (shouldVerifyEmail) {
      expect(prisma.user.updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: 'user-1', emailVerifiedAt: null }, data: { emailVerifiedAt: expect.any(Date) },
      });
      expect(prisma.user.updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: 'user-1', emailVerifiedAt: null }, data: { emailVerifiedAt: expect.any(Date) },
      });
    }
    if (emailVerifiedAt) expect(user.emailVerifiedAt).toBe(emailVerifiedAt);
    else if (shouldVerifyEmail) expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    else expect(user.emailVerifiedAt).toBeNull();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('returns a short-lived reauthentication ticket for a bound Google subject without minting a session', async () => {
    const sessionRevision = hashOAuthSecret('access-token');
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'reauth-handoff', intent: 'REAUTH', userId: 'user-1', authVersion: 1, sessionRevision,
      providerSubject: 'linked-subject', returnTo: '/profile?tab=security',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      password: 'placeholder', passwordSetAt: null, emailVerifiedAt: new Date(), authVersion: 1,
      role: 'LEARNER', status: 'ACTIVE',
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ id: 'identity-1', userId: 'user-1' });

    const response = await service.exchangeGoogleHandoff({
      handoff: 'raw-handoff',
      req: { headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any,
      traceId: 'trace-google-reauth-exchange',
    });

    expect(response.data).toMatchObject({ reauthTicket: expect.any(String), expiresAt: expect.any(String) });
    expect(new Date(response.data.expiresAt).getTime()).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
    expect(prisma.authChallenge.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      purpose: 'REAUTH', userId: 'user-1', authVersion: 1, sessionRevision,
      ticketHash: expect.stringMatching(/^[a-f0-9]{64}$/), expiresAt: expect.any(Date),
    }) });
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('returns a cancelled Register attempt to Register with its safe continuation', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-register', stateHash: 'state-hash', intent: 'LOGIN', origin: 'REGISTER', userId: null,
      returnTo: '/roadmaps/java?view=graph', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });

    const destination = await service.googleCallbackFailureRedirect('cancelled', 'raw-state');

    expect(new URL(destination).pathname).toBe('/register');
    expect(new URL(destination).searchParams.get('oauthError')).toBe('cancelled');
    expect(new URL(destination).searchParams.get('returnTo')).toBe('/roadmaps/java?view=graph');
  });

  it('aggregates callback diagnostics for unknown attacker-controlled state values', async () => {
    const diagnostic = vi.spyOn((service as any).googleOAuth, 'writeAuthFailureDiagnostic').mockResolvedValue(undefined);
    prisma.googleOAuthState.findUnique.mockResolvedValue(null);

    await service.googleCallbackFailureRedirect('callback_failed', 'untrusted-state-one', 'trace-google-invalid-one');
    await service.googleCallbackFailureRedirect('callback_failed', 'untrusted-state-two', 'trace-google-invalid-two');

    expect(diagnostic).toHaveBeenNthCalledWith(1, 'anonymous-google-callback', 'GOOGLE_CALLBACK', 'OAUTH_CALLBACK_FAILED', 'trace-google-invalid-one');
    expect(diagnostic).toHaveBeenNthCalledWith(2, 'anonymous-google-callback', 'GOOGLE_CALLBACK', 'OAUTH_CALLBACK_FAILED', 'trace-google-invalid-two');
  });

  it('keys LINK callback diagnostics by the stored account after looking up state', async () => {
    const diagnostic = vi.spyOn((service as any).googleOAuth, 'writeAuthFailureDiagnostic').mockResolvedValue(undefined);
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'link-state', intent: 'LINK', userId: 'user-1', origin: 'LOGIN', returnTo: '/profile?tab=security',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });

    await service.googleCallbackFailureRedirect('cancelled', 'valid-link-state', 'trace-google-link-cancelled');

    expect(diagnostic).toHaveBeenCalledWith('user-1', 'GOOGLE_CALLBACK', 'OAUTH_CANCELLED', 'trace-google-link-cancelled');
  });

  it.each([null, new Date('2026-01-01T00:00:00Z')])('creates repeat handoffs for an existing account with verification %s', async (emailVerifiedAt) => {
    const user = {
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner',
      role: 'STUDENT', status: 'ACTIVE', authVersion: 0, emailVerifiedAt,
    };
    const states = ['raw-state-1', 'raw-state-2', 'raw-state-3'].map((state, index) => ({
      id: `state-${index + 1}`, stateHash: hashOAuthSecret(state), nonceHash: 'nonce-hash',
      codeVerifierHash: hashOAuthSecret('raw-code-verifier'), intent: 'LOGIN', userId: null,
      returnTo: '/dashboard', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    }));
    let verificationAfterFirstLogin: Date | null = emailVerifiedAt;
    mockEmailVerificationUpdate(prisma, user);
    prisma.googleOAuthState.findUnique.mockImplementation(async ({ where }) => states.find(({ stateHash }) => stateHash === where.stateHash) ?? null);
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-1', email: 'learner@example.test', emailVerified: true, name: 'Learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'user-1' });
    prisma.user.findUnique.mockImplementation(async () => user);
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-1' });

    for (const [index, state] of ['raw-state-1', 'raw-state-2', 'raw-state-3'].entries()) {
      const result = await service.completeGoogleCallback({
        code: `google-code-${index + 1}`, state, codeVerifier: 'raw-code-verifier', traceId: `trace-google-${index + 1}`,
      });

      expect(result.redirectUrl).toMatch(/^http:\/\/localhost:3000\/auth\/google\/callback\?handoff=/);
      const callbackUrl = new URL(result.redirectUrl);
      expect(callbackUrl.searchParams.get('oauthCookieName')).toBe(`oauth_google_pkce_${state}`);
      expect(callbackUrl.searchParams.get('oauthOrigin')).toBe('LOGIN');
      expect(callbackUrl.searchParams.get('returnTo')).toBe('/dashboard');
      expect(result.redirectUrl).not.toContain('access-token');
      expect(result.redirectUrl).not.toContain('refresh-token');
      if (index === 0) verificationAfterFirstLogin = user.emailVerifiedAt;
      else expect(user.emailVerifiedAt).toBe(verificationAfterFirstLogin);
    }

    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(3);
    for (const index of [1, 2, 3]) {
      expect(prisma.user.updateMany).toHaveBeenNthCalledWith(index, {
        where: { id: 'user-1', emailVerifiedAt: null }, data: { emailVerifiedAt: expect.any(Date) },
      });
      expect(prisma.googleOAuthHandoff.create).toHaveBeenNthCalledWith(index, { data: expect.objectContaining({ userId: 'user-1', authVersion: 0 }) });
    }
    expect(prisma.user.create).not.toHaveBeenCalled();
    if (emailVerifiedAt) expect(user.emailVerifiedAt).toBe(emailVerifiedAt);
    else expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('does not create a Google LOGIN handoff if logout or reset changes authVersion after identity resolution', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-login-race', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', userId: null, returnTo: '/dashboard', rememberMe: false,
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-race', email: 'learner@example.test', emailVerified: true, name: 'Learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'user-1' });
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
        role: 'LEARNER', status: 'ACTIVE', authVersion: 4,
      })
      .mockResolvedValueOnce({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 5 });

    await expect(service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-login-race',
    })).rejects.toMatchObject({ status: 401, response: { data: { reason: 'ACCOUNT_CHANGED' } } });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
  });

  it('carries only a validated continuation through the callback for recovery after handoff failure', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-register', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', origin: 'REGISTER', userId: null, returnTo: '/roadmaps/java?view=graph',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-register', email: 'new@example.test', emailVerified: true, name: 'New learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.create.mockResolvedValue({
      id: 'user-new', email: 'new@example.test', name: 'New learner', username: 'new', role: 'STUDENT', status: 'ACTIVE', authVersion: 0,
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-new', email: 'new@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 0 });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-register' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-register',
    });

    const callbackUrl = new URL(result.redirectUrl);
    expect(callbackUrl.searchParams.get('oauthOrigin')).toBe('REGISTER');
    expect(callbackUrl.searchParams.get('returnTo')).toBe('/roadmaps/java?view=graph');
    expect(prisma.googleOAuthHandoff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ returnTo: '/roadmaps/java?view=graph' }),
    });
  });

  it('creates a credentials-less Google user only after the verified identity is accepted', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-1', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', userId: null, returnTo: null, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-new', email: 'new@example.test', emailVerified: true, name: 'New learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.create.mockResolvedValue({
      id: 'user-new', email: 'new@example.test', name: 'New learner', username: 'new', role: 'STUDENT', status: 'ACTIVE', authVersion: 0,
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-new', email: 'new@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 0 });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-new' });

    await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-new',
    });

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: 'new@example.test', sourceType: 'GOOGLE', role: 'LEARNER' }),
    });
    expect(prisma.googleOAuthIdentity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ providerSubject: 'google-subject-new', userId: 'user-new' }),
    });
  });

  it('requires Creator invitation activation before Google can create a same-email learner account', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-invited', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', userId: null, returnTo: null, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-invited', email: 'invited@example.test', emailVerified: true, name: 'Invited Creator', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      status: 'APPROVED', invitationUsedAt: null, invitationExpiresAt: new Date(Date.now() + 60_000),
    });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-invited',
    });

    expect(new URL(result.redirectUrl).pathname).toBe('/register/creator');
    expect(new URL(result.redirectUrl).searchParams.get('oauthError')).toBe('creator_invitation_required');
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.googleOAuthIdentity.findUnique.mock.invocationCallOrder[0]);
  });

  it('redirects an explicit-link subject conflict back to settings without changing either account', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-link', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'current-user', returnTo: null, authVersion: 1, sessionRevision: 'session-revision',
      reauthChallengeId: 'reauth-1', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-owned', email: 'owner@example.test', emailVerified: true, name: 'Owner', picture: null,
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'current-user', email: 'current@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1 });
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', consumedAt: new Date(), userId: 'current-user', authVersion: 1, sessionRevision: 'session-revision',
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'different-user' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-conflict',
    });
    expect(result.redirectUrl).toContain('oauthError=google_link_conflict');
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
  });

  it('rejects the LINK callback when the consumed recent-authentication proof has expired', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-link-expired-proof', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'credential-user', authVersion: 1, sessionRevision: 'session-revision',
      reauthChallengeId: 'reauth-expired', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-link', email: 'existing@example.test', emailVerified: true,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'credential-user', email: 'existing@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
    });
    prisma.user.findMany.mockResolvedValue([{ id: 'credential-user', email: 'existing@example.test' }]);
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-expired', purpose: 'REAUTH', consumedAt: new Date(), expiresAt: new Date(Date.now() - 1),
      userId: 'credential-user', authVersion: 1, sessionRevision: 'session-revision',
    });

    await expect(service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-expired-link-proof',
    })).rejects.toMatchObject({ status: 401, response: { data: { reason: 'ACCOUNT_CHANGED' } } });

    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
  });

  it('maps a concurrent Google subject claim to a safe LINK conflict response', async () => {
    const sessionRevision = hashOAuthSecret('access-token');
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'link-handoff-race', intent: 'LINK', userId: 'user-1', authVersion: 1, sessionRevision,
      reauthChallengeId: 'reauth-1', providerSubject: 'google-subject-race', providerEmail: 'learner@example.test',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      password: 'password-hash', passwordSetAt: new Date(), emailVerifiedAt: null, authVersion: 1,
      role: 'LEARNER', status: 'ACTIVE',
    });
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', consumedAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
      userId: 'user-1', authVersion: 1, sessionRevision,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([{ id: 'user-1', email: 'learner@example.test' }]);
    prisma.googleOAuthIdentity.create.mockRejectedValue({ code: 'P2002' });

    await expect(service.exchangeGoogleHandoff({
      handoff: 'raw-handoff',
      req: { headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any,
      traceId: 'trace-link-unique-race',
    })).rejects.toMatchObject({ status: 409, response: { data: { reason: 'GOOGLE_LINK_CONFLICT' } } });
  });

  it('requires the existing credential account to authenticate before linking its verified email', async () => {
    const original = '/learn/unit/123e4567-e89b-12d3-a456-426614174000?goalPlanId=goal-1';
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-email-owner', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', userId: null, returnTo: original, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-email-owner', email: 'existing@example.test', emailVerified: true, name: 'Existing', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([{
      id: 'credential-user', email: 'Existing@Example.Test', name: 'Existing', username: 'existing',
      avatar: null, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS',
    }]);

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-email-owner',
    });
    const url = new URL(result.redirectUrl);
    const returnTo = url.searchParams.get('returnTo');

    expect(url.pathname).toBe('/login');
    expect(url.searchParams.get('oauthError')).toBe('existing_account_required');
    expect(returnTo).toBe(original);
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
  });

  it('links an email-matching account only after an authenticated LINK intent', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-link', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'credential-user', returnTo: '/profile?tab=security', authVersion: 1,
      sessionRevision: 'session-revision', reauthChallengeId: 'reauth-1',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-link', email: 'existing@example.test', emailVerified: true, name: 'Existing', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      id: 'credential-user', email: 'Existing@Example.Test', name: 'Existing', username: 'existing',
      avatar: null, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS', authVersion: 1,
    });
    prisma.user.findMany.mockResolvedValue([{
      id: 'credential-user', email: 'Existing@Example.Test', name: 'Existing', username: 'existing',
      avatar: null, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS',
    }]);
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', consumedAt: new Date(), userId: 'credential-user', authVersion: 1, sessionRevision: 'session-revision',
    });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-explicit-link',
    });

    expect(new URL(result.redirectUrl).searchParams.get('oauthLink')).toBe('1');
    expect(prisma.googleOAuthHandoff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        intent: 'LINK', providerSubject: 'google-subject-link', userId: 'credential-user', reauthChallengeId: 'reauth-1',
      }),
    });
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('does not treat an unverified Google email as proof of the account email during authenticated linking', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-unverified-link', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'credential-user', returnTo: '/profile?tab=security', authVersion: 1,
      sessionRevision: 'session-revision', reauthChallengeId: 'reauth-1',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-unverified-link', email: 'existing@example.test', emailVerified: false,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      id: 'credential-user', email: 'existing@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
    });
    prisma.user.findMany.mockResolvedValue([{ id: 'credential-user', email: 'existing@example.test' }]);
    prisma.authChallenge.findUnique.mockResolvedValue({
      id: 'reauth-1', purpose: 'REAUTH', consumedAt: new Date(), userId: 'credential-user', authVersion: 1,
      sessionRevision: 'session-revision',
    });

    await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-unverified-google-link',
    });

    expect(prisma.googleOAuthHandoff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ intent: 'LINK', providerSubject: 'google-subject-unverified-link', providerEmail: null }),
    });
  });

  it('refuses to exchange a handoff for a suspended account and does not mint tokens', async () => {
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-1', codeHash: 'hash', userId: 'user-1', authVersion: 0, returnTo: '/dashboard', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'SUSPENDED',
    });

    await expect(service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-google-3' }))
      .rejects.toMatchObject({ status: 403 });
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('serializes a version-bound OAuth handoff with password reset and uses the current account role', async () => {
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-1', codeHash: 'hash', intent: 'LOGIN', rememberMe: false, authVersion: 0,
      sessionExpiresAt: new Date(Date.now() + 60_000), userId: 'user-1', returnTo: '/dashboard',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      role: 'LEARNER', status: 'ACTIVE', authVersion: 0,
    });

    await service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-google-lock' });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(mocks.generateTokenPair).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', sid: expect.any(String) }),
      'test-secret', expect.stringMatching(/^\d+s$/), expect.stringMatching(/^\d+s$/),
    );
  });

  it('rejects a null-version legacy handoff during the cutover', async () => {
    const createdAt = new Date(Date.now() - 30_000);
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'legacy-handoff', codeHash: 'hash', intent: 'LOGIN', authVersion: null,
      userId: 'user-1', createdAt, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });

    await expect(service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-old-legacy-handoff' }))
      .rejects.toMatchObject({ status: 400, response: { data: { reason: 'OAUTH_INVALID_OR_EXPIRED' } } });
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it.each(['LOGIN', 'LINK'] as const)('rejects a %s Google handoff that expires while waiting for the user lock', async (intent) => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-10-29T00:00:00.000Z');
    vi.setSystemTime(startedAt);
    const handoffExpiresAt = new Date(startedAt.getTime() + 60_000);
    const sessionId = 'session-1';
    const sessionRevision = hashOAuthSecret('access-token');
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-delayed', codeHash: 'hash', intent, rememberMe: false, authVersion: 1,
      sessionExpiresAt: new Date(startedAt.getTime() + 24 * 60 * 60_000), userId: 'user-1',
      ...(intent === 'LINK' ? { sessionId, sessionRevision, reauthChallengeId: 'reauth-1', providerSubject: 'google-subject' } : {}),
      expiresAt: handoffExpiresAt, consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      role: 'LEARNER', status: 'ACTIVE', authVersion: 1,
    });
    if (intent === 'LINK') {
      mocks.verifyToken.mockReturnValue({ userId: 'user-1', type: 'access', sid: sessionId });
      prisma.authSession.findFirst.mockResolvedValue({ id: sessionId });
    }
    prisma.$executeRawUnsafe.mockImplementation(async () => {
      vi.setSystemTime(handoffExpiresAt.getTime() + 1);
      return 1;
    });

    await expect(service.exchangeGoogleHandoff({
      handoff: 'raw-handoff', req: { headers: { authorization: 'Bearer access-token', 'x-user-id': 'user-1' } } as any,
      traceId: 'trace-handoff-delayed-lock',
    }))
      .rejects.toMatchObject({ status: 400 });

    expect(prisma.googleOAuthHandoff.updateMany).not.toHaveBeenCalled();
    expect(prisma.authSession.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });
});


it('public Google capabilities exposes availability without configuration names', () => {
  const prisma = createPrismaMock();
  const sessions = new AuthSessionService(prisma as never);
  const service = new AuthService(prisma as never, {} as never, new AccountProfileService(prisma as never), sessions, new GoogleOAuthService(prisma as never, sessions));
  expect(service.googleOAuthCapabilities('trace')).toMatchObject({ data: { googleLoginEnabled: true } });
  expect(service.googleOAuthCapabilities('trace').data).not.toHaveProperty('missingConfiguration');
});
