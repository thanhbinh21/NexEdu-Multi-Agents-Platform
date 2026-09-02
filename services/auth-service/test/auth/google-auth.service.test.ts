import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    refreshToken: { create: vi.fn() },
    googleOAuthState: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    googleOAuthIdentity: { findUnique: vi.fn(), create: vi.fn() },
    googleOAuthHandoff: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(),
  };
}

describe('AuthService Google OAuth boundary', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;

  beforeEach(() => {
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
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', role: 'STUDENT', status: 'ACTIVE',
    });
    prisma.googleOAuthIdentity.create.mockResolvedValue({ id: 'identity-1' });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-1' });

    const result = await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-2',
    });

    expect(result.redirectUrl).toMatch(/^http:\/\/localhost:3000\/auth\/google\/callback\?handoff=/);
    expect(result.redirectUrl).not.toContain('access-token');
    expect(result.redirectUrl).not.toContain('refresh-token');
    expect(prisma.googleOAuthIdentity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ provider: 'GOOGLE', providerSubject: 'google-subject-1', userId: 'user-1' }),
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
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'user-new', email: 'new@example.test', name: 'New learner', username: 'new', role: 'STUDENT', status: 'ACTIVE',
    });
    prisma.googleOAuthHandoff.create.mockResolvedValue({ id: 'handoff-new' });

    await service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-new',
    });

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: 'new@example.test', sourceType: 'GOOGLE', role: 'STUDENT' }),
    });
    expect(prisma.googleOAuthIdentity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ providerSubject: 'google-subject-new', userId: 'user-new' }),
    });
  });

  it('rejects an explicit link when the Google subject is already owned by another user', async () => {
    prisma.googleOAuthState.findUnique.mockResolvedValue({
      id: 'state-link', nonceHash: 'nonce-hash', codeVerifierHash: hashOAuthSecret('raw-code-verifier'),
      intent: 'LINK', userId: 'current-user', returnTo: null, expiresAt: new Date(Date.now() + 60_000), consumedAt: null,
    });
    prisma.googleOAuthState.updateMany.mockResolvedValue({ count: 1 });
    mocks.verifyGoogleIdToken.mockResolvedValue({
      sub: 'google-subject-owned', email: 'owner@example.test', emailVerified: true, name: 'Owner', picture: null,
    });
    prisma.googleOAuthIdentity.findUnique.mockResolvedValue({ userId: 'different-user' });

    await expect(service.completeGoogleCallback({
      code: 'google-code', state: 'raw-state', codeVerifier: 'raw-code-verifier', traceId: 'trace-google-conflict',
    })).rejects.toMatchObject({ status: 409 });
    expect(prisma.googleOAuthHandoff.create).not.toHaveBeenCalled();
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
});
