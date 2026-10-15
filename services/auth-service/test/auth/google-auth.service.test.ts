import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/auth/auth.service.js';
import { hashOAuthSecret } from '../../src/auth/google-oauth.js';

const mocks = vi.hoisted(() => ({
  createGoogleAuthorizationRequest: vi.fn(),
  verifyGoogleIdToken: vi.fn(),
  generateTokenPair: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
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
  }),
}));
vi.mock('../../src/lib/jwt.js', () => ({ generateTokenPair: mocks.generateTokenPair }));
vi.mock('../../src/lib/redis.js', () => ({ setSession: mocks.setSession, deleteSession: mocks.deleteSession }));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

function createPrismaMock() {
  return {
    user: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    refreshToken: { create: vi.fn() },
    googleOAuthState: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    googleOAuthIdentity: { findUnique: vi.fn(), create: vi.fn() },
    googleOAuthHandoff: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    $executeRawUnsafe: vi.fn(),
    $transaction: vi.fn(),
  };
}

describe('AuthService Google OAuth boundary', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new AuthService(prisma as never);
    prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
    mocks.createGoogleAuthorizationRequest.mockReturnValue({
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=raw-state',
      state: 'raw-state', nonce: 'raw-nonce', codeVerifier: 'raw-code-verifier',
    });
    mocks.generateTokenPair.mockReturnValue({ accessToken: 'access-token', refreshToken: 'refresh-token' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id_token: 'signed-google-token' }) }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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
      id: 'handoff-1', codeHash: 'hashed-handoff', userId: 'admin-1', consumedAt: null,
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

  it('returns a cancelled Register attempt to Register with its safe continuation', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-register', stateHash: 'state-hash', intent: 'LOGIN', origin: 'REGISTER', userId: null,
      returnTo: '/learning-packs/java?catalogVersion=2', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });

    const destination = await service.googleCallbackFailureRedirect('cancelled', 'raw-state');

    expect(new URL(destination).pathname).toBe('/register');
    expect(new URL(destination).searchParams.get('oauthError')).toBe('cancelled');
    expect(new URL(destination).searchParams.get('returnTo')).toBe('/learning-packs/java?catalogVersion=2');
  });

  it('creates a one-time handoff for an active existing account without exposing tokens', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-1', stateHash: 'state-hash', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', userId: null, returnTo: '/dashboard', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-1', email: 'learner@example.test', emailVerified: true, name: 'Learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'user-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    });
    prisma.googleOAuthIdentity.create.mockResolvedValue({ id: 'identity-1' });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-1' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-2',
    });

    expect(result.redirectUrl).toMatch(/^http:\/\/localhost:3000\/auth\/google\/callback\?handoff=/);
    const callbackUrl = new URL(result.redirectUrl);
    expect(callbackUrl.searchParams.get('oauthCookieName')).toBe('oauth_google_pkce_raw-state');
    expect(callbackUrl.searchParams.get('oauthOrigin')).toBe('LOGIN');
    expect(callbackUrl.searchParams.get('returnTo')).toBe('/dashboard');
    expect(result.redirectUrl).not.toContain('access-token');
    expect(result.redirectUrl).not.toContain('refresh-token');
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
  });

  it('carries only a validated continuation through the callback for recovery after handoff failure', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-register', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LOGIN', origin: 'REGISTER', userId: null, returnTo: '/learning-packs/java?catalogVersion=2',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-register', email: 'new@example.test', emailVerified: true, name: 'New learner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.create.mockResolvedValue({
      id: 'user-new', email: 'new@example.test', name: 'New learner', username: 'new', role: 'STUDENT', status: 'ACTIVE',
    });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-register' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-register',
    });

    const callbackUrl = new URL(result.redirectUrl);
    expect(callbackUrl.searchParams.get('oauthOrigin')).toBe('REGISTER');
    expect(callbackUrl.searchParams.get('returnTo')).toBe('/learning-packs/java?catalogVersion=2');
    expect(prisma.googleOAuthHandoff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ returnTo: '/learning-packs/java?catalogVersion=2' }),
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
      id: 'user-new', email: 'new@example.test', name: 'New learner', username: 'new', role: 'STUDENT', status: 'ACTIVE',
    });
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

  it('redirects an explicit-link subject conflict back to settings without changing either account', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-link', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'current-user', returnTo: null, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-owned', email: 'owner@example.test', emailVerified: true, name: 'Owner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'different-user' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-conflict',
    });
    expect(result.redirectUrl).toContain('oauthError=google_link_conflict');
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
    expect(prisma.googleOAuthIdentity.create).not.toHaveBeenCalled();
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
      intent: 'LINK', userId: 'credential-user', returnTo: '/profile?tab=security',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-link', email: 'existing@example.test', emailVerified: true, name: 'Existing', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      id: 'credential-user', email: 'Existing@Example.Test', name: 'Existing', username: 'existing',
      avatar: null, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS',
    });
    prisma.user.findMany.mockResolvedValue([{
      id: 'credential-user', email: 'Existing@Example.Test', name: 'Existing', username: 'existing',
      avatar: null, role: 'LEARNER', status: 'ACTIVE', sourceType: 'CREDENTIALS',
    }]);

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-explicit-link',
    });

    expect(new URL(result.redirectUrl).searchParams.get('oauthLink')).toBe('1');
    expect(prisma.googleOAuthIdentity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ providerSubject: 'google-subject-link', userId: 'credential-user' }),
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('refuses to exchange a handoff for a suspended account and does not mint tokens', async () => {
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-1', codeHash: 'hash', userId: 'user-1', returnTo: '/dashboard', expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'SUSPENDED',
    });

    await expect(service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-google-3' }))
      .rejects.toMatchObject({ status: 403 });
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('serializes OAuth handoff token issuance with password reset and uses the current account role', async () => {
    prisma.googleOAuthHandoff.findUnique.mockResolvedValue({
      id: 'handoff-1', codeHash: 'hash', userId: 'user-1', returnTo: '/dashboard',
      expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthHandoff.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null,
      role: 'LEARNER', status: 'ACTIVE',
    });

    await service.exchangeGoogleHandoff({ handoff: 'raw-handoff', traceId: 'trace-google-lock' });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
    expect(mocks.generateTokenPair).toHaveBeenCalledWith(
      { userId: 'user-1', email: 'learner@example.test', role: 'LEARNER' }, 'test-secret',
    );
  });
});
