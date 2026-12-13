import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';

const mocks = vi.hoisted(() => ({
  hash: vi.fn(),
  fetchWithTimeout: vi.fn(),
  generateTokenPair: vi.fn(),
  setSession: vi.fn(),
  writeAuditLog: vi.fn(),
  redisEval: vi.fn(),
  redisSet: vi.fn(),
  redisTtl: vi.fn(),
  redisGet: vi.fn(),
  redisPing: vi.fn(),
}));
const OTP_SECRET = 'development-test-secret-at-least-32-bytes';

vi.mock('bcryptjs', () => ({ default: { hash: mocks.hash } }));
vi.mock('../../src/lib/http', () => ({ fetchWithTimeout: mocks.fetchWithTimeout }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({
  AUTH_OTP_SECRET: OTP_SECRET,
  JWT_SECRET: 'test-secret',
  PLATFORM_SERVICE_URL: 'http://localhost:3004',
  INTERNAL_SERVICE_SECRET: 'internal-test-secret',
}) }));
vi.mock('../../src/lib/jwt', () => ({ generateTokenPair: mocks.generateTokenPair }));
vi.mock('../../src/lib/redis', () => ({
  getRedisClient: () => ({
    isReady: true, eval: mocks.redisEval, set: mocks.redisSet, ttl: mocks.redisTtl, get: mocks.redisGet, ping: mocks.redisPing,
  }),
  setSession: mocks.setSession,
}));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

import { EmailVerificationService } from '../../src/auth/email-verification.service';

function createPrismaMock() {
  const prisma = {
    user: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    authChallenge: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    creatorAccessRequest: { findUnique: vi.fn(), updateMany: vi.fn() },
    instructorRequest: { findFirst: vi.fn(), findUnique: vi.fn() },
    creatorCredential: { create: vi.fn() },
    refreshToken: { create: vi.fn() },
    authSession: { create: vi.fn() },
    $executeRawUnsafe: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((operation: (tx: typeof prisma) => unknown) => operation(prisma));
  return prisma;
}

function challengeFor(code: string, ticket: string) {
  const id = 'challenge-1';
  const purpose = 'REGISTER';
  const codeVersion = 1;
  return {
    id,
    ticketHash: createHash('sha256').update(ticket).digest('hex'),
    purpose,
    email: 'learner@example.test',
    userId: null,
    otpHash: createHmac('sha256', OTP_SECRET).update(`${purpose}:${id}:${codeVersion}:${code}`).digest('hex'),
    codeVersion,
    attemptCount: 0,
    resendCount: 0,
    authVersion: null,
    sessionRevision: null,
    payload: { passwordHash: 'stored-hash', name: 'Learner', accountType: 'LEARNER' },
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe('Email registration verification', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: EmailVerificationService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new EmailVerificationService(prisma as any);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.authChallenge.create.mockResolvedValue({ id: 'challenge-1' });
    prisma.authChallenge.updateMany.mockResolvedValue({ count: 1 });
    prisma.creatorAccessRequest.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.create.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', name: 'Learner', username: 'learner', avatar: null, role: 'LEARNER',
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'refresh-1' });
    prisma.authSession.create.mockResolvedValue({ id: 'session-1' });
    mocks.hash.mockResolvedValue('stored-hash');
    mocks.fetchWithTimeout.mockResolvedValue({ ok: true, status: 202, json: async () => ({ data: { messageId: 'mail-1', simulated: false } }) });
    mocks.generateTokenPair.mockReturnValue({ accessToken: 'access-token', refreshToken: 'refresh-token' });
    mocks.redisEval.mockResolvedValue([1, 1, 900, 86400]);
    mocks.redisSet.mockResolvedValue('OK');
    mocks.redisTtl.mockResolvedValue(60);
    mocks.redisGet.mockResolvedValue(null);
    mocks.redisPing.mockResolvedValue('PONG');
  });

  it('stores a private pending challenge and returns no account or session before verification', async () => {
    const result = await service.register({
      email: 'learner@example.test', password: 'A-long-registration-password1!', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register');

    expect(result.code).toBe(202);
    expect(result.data).toMatchObject({ verificationRequired: true, challengeTicket: expect.any(String) });
    expect(prisma.authChallenge.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ purpose: 'REGISTER', email: 'learner@example.test', createdAt: expect.any(Date), payload: expect.objectContaining({ passwordHash: 'stored-hash' }) }),
    }));
    const challengeCreatedAt = prisma.authChallenge.create.mock.calls[0]?.[0]?.data.createdAt as Date;
    expect(new Date(result.data.resendAvailableAt).getTime()).toBe(challengeCreatedAt.getTime() + 60_000);
    expect(JSON.stringify(prisma.authChallenge.create.mock.calls[0]?.[0]?.data)).not.toContain('A-long-registration-password1!');
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rejects registration passwords below 15 Unicode code points before hashing or storing a challenge', async () => {
    await expect(service.register({
      email: 'learner@example.test', password: '😀'.repeat(8), name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-short-codepoints')).rejects.toMatchObject({ status: 400 });

    expect(mocks.hash).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a common compromised password only when the whole password matches', async () => {
    await expect(service.register({
      email: 'learner@example.test', password: 'passwordpassword', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-compromised')).rejects.toMatchObject({ status: 400 });

    expect(mocks.hash).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects the full NexEdu context phrase but allows a password that contains it', async () => {
    await expect(service.register({
      email: 'learner@example.test', password: 'nexedu learning platform', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-context-phrase')).rejects.toMatchObject({ status: 400 });

    const result = await service.register({
      email: 'learner@example.test', password: 'NexEdu Learning Platform is useful1!', name: 'Learner', accountType: 'LEARNER',
    }, 'trace-register-context-substring');

    expect(result.code).toBe(202);
  });

  it('accepts a six-digit code with leading zero and atomically creates one verified account', async () => {
    const ticket = 'verification-ticket-with-enough-entropy-123456';
    prisma.authChallenge.findUnique.mockResolvedValue(challengeFor('012345', ticket));

    const result = await service.verifyEmail({ challengeTicket: ticket, code: '012345', traceId: 'trace-verify' });

    expect(result.code).toBe(200);
    expect(result.data).toMatchObject({ session: { persistence: 'session' }, user: { id: 'user-1', role: 'LEARNER' } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ consumedAt: null, codeVersion: 1 }),
      data: { consumedAt: expect.any(Date) },
    }));
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ emailVerifiedAt: expect.any(Date), passwordSetAt: expect.any(Date), legacyAuthAllowed: false, role: 'LEARNER' }),
    }));
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: 'user-1', sessionId: expect.any(String), persistence: 'SESSION', expiresAt: expect.any(Date) }),
    });
    expect(prisma.authSession.create).toHaveBeenCalledWith({ data: expect.objectContaining({ id: expect.any(String), method: 'REGISTRATION_OTP' }) });
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorRole: 'LEARNER', action: 'USER_EMAIL_VERIFIED', resourceType: 'USER', resourceId: 'user-1',
      payload: { method: 'REGISTRATION_OTP', authSecurityEventVersion: 1 },
    }), prisma);
    expect(mocks.setSession).toHaveBeenCalledWith('user-1', expect.any(Object), 24 * 60 * 60);
  });

  it('rejects a leading-zero code without a session and verifies it with the bound session, locking user before challenge', async () => {
    const ticket = 'email-verification-ticket-with-enough-entropy-123';
    const code = '042000';
    const challenge = challengeFor(code, ticket);
    challenge.purpose = 'EMAIL_VERIFY';
    challenge.userId = 'user-1';
    challenge.authVersion = 4;
    challenge.sessionRevision = 'session-revision';
    challenge.otpHash = createHmac('sha256', OTP_SECRET)
      .update(`EMAIL_VERIFY:${challenge.id}:${challenge.codeVersion}:${code}`).digest('hex');
    prisma.authChallenge.findUnique.mockResolvedValue(challenge);
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE', authVersion: 4 });
    prisma.user.update.mockResolvedValue({ id: 'user-1' });

    await expect(service.verifyEmail({ challengeTicket: ticket, code, traceId: 'trace-missing-session' }))
      .rejects.toMatchObject({ status: 400, response: { data: { reason: 'VERIFICATION_INVALID_OR_EXPIRED' } } });
    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();

    const result = await service.verifyEmail({
      challengeTicket: ticket, code, binding: { userId: 'user-1', sessionRevision: 'session-revision' },
      traceId: 'trace-email-verify-lock-order',
    });

    expect(result.data).toMatchObject({ verified: true });
    expect(prisma.$executeRawUnsafe.mock.invocationCallOrder[1]).toBeLessThan(prisma.$queryRaw.mock.invocationCallOrder[1]);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', 'auth-session:user:user-1',
    );
  });

  it('records an incorrect code attempt without creating an account', async () => {
    const ticket = 'verification-ticket-with-enough-entropy-123456';
    prisma.authChallenge.findUnique.mockResolvedValue(challengeFor('012345', ticket));

    await expect(service.verifyEmail({ challengeTicket: ticket, code: '999999', traceId: 'trace-wrong-code' }))
      .rejects.toMatchObject({ status: 400, response: { data: { reason: 'VERIFICATION_INVALID_OR_EXPIRED' } } });

    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { attemptCount: { increment: 1 } },
    }));
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('returns a non-authorizing ticket for an existing email without changing that account', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'existing-user' }]);

    const result = await service.register({
    email: 'learner@example.test', password: 'A-long-registration-password1!', name: 'Replacement', accountType: 'LEARNER',
    }, 'trace-existing-email');

    expect(result.code).toBe(202);
    expect(result.data).toMatchObject({ verificationRequired: true, maskedEmail: expect.any(String) });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('denies Creator registration without a validated invitation ticket', async () => {
    await expect(service.register({
      email: 'creator@example.test', password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR',
    }, 'trace-creator-no-invite')).rejects.toMatchObject({
      status: 403, response: { data: { reason: 'PERMISSION_DENIED' } },
    });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a Creator invitation ticket bound to a different email', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const challenge = challengeFor('000000', invitationTicket);
    challenge.email = 'other@example.test';
    challenge.otpHash = null;
    challenge.payload = {
      accountType: 'CREATOR', stage: 'INVITATION_VALIDATED', accessRequestId: 'access-1', invitationVersion: 3,
    };
    prisma.authChallenge.findUnique.mockResolvedValue(challenge);
    prisma.user.findMany.mockResolvedValue([{ id: 'existing-user' }]);

    await expect(service.register({
      email: 'creator@example.test', password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR', creatorInvitationTicket: invitationTicket,
    }, 'trace-creator-wrong-email')).rejects.toMatchObject({
      status: 403, response: { data: { reason: 'PERMISSION_DENIED' } },
    });
    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('requires Admin reissue for a legacy invitation ticket that was never preverified by OTP', async () => {
    const ticket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const challenge = challengeFor('000000', ticket);
    challenge.email = 'creator@example.test';
    challenge.otpHash = null;
    challenge.payload = { accountType: 'CREATOR', stage: 'INVITATION_VALIDATED', accessRequestId: 'access-1', invitationVersion: 3 };
    prisma.authChallenge.findUnique.mockResolvedValue(challenge);

    await expect(service.register({
      email: challenge.email, password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR', creatorInvitationTicket: ticket,
    }, 'trace-legacy-unverified-ticket')).rejects.toMatchObject({ status: 403 });

    expect(prisma.creatorAccessRequest.findUnique).not.toHaveBeenCalled();
    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('does not start Creator OTP registration when the invited email already has a NexEdu account', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const invitationChallenge = challengeFor('000000', invitationTicket);
    invitationChallenge.email = 'creator@example.test';
    invitationChallenge.otpHash = null;
    invitationChallenge.payload = {
      accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: 'access-1', invitationVersion: 3,
    };
    prisma.authChallenge.findUnique.mockResolvedValue(invitationChallenge);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'access-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 3,
      invitationOtpHash: null, invitationUsedAt: null, invitationExpiresAt: new Date(Date.now() + 60_000),
    });
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.instructorRequest.findUnique.mockResolvedValue({ email: 'creator@example.test', requestType: 'APPLICATION', status: 'approved' });
    prisma.user.findMany.mockResolvedValue([{ id: 'existing-user' }]);

    await expect(service.register({
      email: 'creator@example.test', password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR', creatorInvitationTicket: invitationTicket,
    }, 'trace-creator-existing-email')).rejects.toMatchObject({
      status: 409, response: { data: { reason: 'EMAIL_ALREADY_REGISTERED' } },
    });

    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('creates a Creator account and session from the OTP-preverified invitation ticket in one transaction', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const invitationChallenge = challengeFor('000000', invitationTicket);
    invitationChallenge.email = 'creator@example.test';
    invitationChallenge.otpHash = null;
    invitationChallenge.payload = {
      accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: 'access-1', invitationVersion: 3,
    };
    const request = {
      id: 'access-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 3,
      invitationOtpHash: null, invitationUsedAt: null, invitationExpiresAt: new Date(Date.now() + 60_000), reviewedBy: 'admin-1', userId: null,
    };
    prisma.authChallenge.findUnique.mockResolvedValue(invitationChallenge);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.instructorRequest.findUnique.mockResolvedValue({ email: request.email, requestType: 'APPLICATION', status: 'approved' });
    prisma.user.create.mockResolvedValue({
      id: 'creator-user-1', email: request.email, name: 'Creator', username: 'creator', avatar: null, role: 'CREATOR',
    });

    const result = await service.register({
      email: request.email, password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR', creatorInvitationTicket: invitationTicket,
    }, 'trace-creator-direct-register');

    expect(result.code).toBe(200);
    expect(result.data).toMatchObject({ user: { id: 'creator-user-1', role: 'CREATOR' }, session: { persistence: 'session' } });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: invitationChallenge.id, consumedAt: null, expiresAt: { gt: expect.any(Date) } }),
      data: { consumedAt: expect.any(Date) },
    }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: expect.objectContaining({ id: 'access-1', status: 'APPROVED', invitationVersion: 3, invitationUsedAt: null, userId: null }),
      data: { invitationUsedAt: expect.any(Date) },
    }));
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'CREATOR', emailVerifiedAt: expect.any(Date) }) }));
    expect(prisma.instructorRequest.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: request.email, mode: 'insensitive' }, requestType: 'APPLICATION', status: 'approved' },
      select: { id: true },
    });
    expect(prisma.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(prisma.$executeRaw.mock.invocationCallOrder[0]);
    expect(prisma.creatorCredential.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: 'creator-user-1', status: 'ACTIVE' }) }));
    expect(prisma.authSession.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: 'creator-user-1', method: 'REGISTRATION_OTP' }) }));
    expect(prisma.refreshToken.create).toHaveBeenCalled();
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
    expect(mocks.setSession).toHaveBeenCalledWith('creator-user-1', expect.any(Object), 24 * 60 * 60);
  });

  it('rejects a preverified ticket if its full Creator application is no longer approved', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const invitationChallenge = challengeFor('000000', invitationTicket);
    invitationChallenge.email = 'creator@example.test';
    invitationChallenge.otpHash = null;
    invitationChallenge.payload = {
      accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: 'access-1', invitationVersion: 3,
    };
    prisma.authChallenge.findUnique.mockResolvedValue(invitationChallenge);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.instructorRequest.findUnique.mockResolvedValue({
      email: 'creator@example.test', requestType: 'APPLICATION', status: 'rejected',
    });

    await expect(service.register({
      email: 'creator@example.test', password: 'A-long-registration-password1!', name: 'Creator', accountType: 'CREATOR', creatorInvitationTicket: invitationTicket,
    }, 'trace-creator-application-revoked')).rejects.toMatchObject({ status: 403 });

    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.creatorAccessRequest.findUnique).not.toHaveBeenCalled();
    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('does not let email resend or OTP verification bypass an invitation ticket already preverified by Auth', async () => {
    const ticket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const challenge = challengeFor('000000', ticket);
    challenge.email = 'creator@example.test';
    challenge.otpHash = null;
    challenge.payload = {
      accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: 'access-1', invitationVersion: 3,
    };
    challenge.createdAt = new Date(Date.now() - 61_000);
    prisma.authChallenge.findUnique.mockResolvedValue(challenge);

    await expect(service.resendEmail({ challengeTicket: ticket, traceId: 'trace-preverified-resend' })).rejects.toMatchObject({ status: 400 });
    await expect(service.verifyEmail({ challengeTicket: ticket, code: '000000', traceId: 'trace-preverified-verify' })).rejects.toMatchObject({ status: 400 });

    expect(prisma.authChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('keeps an already-dispatched Creator OTP challenge verifiable until its expiry', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const request = {
      id: 'access-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 3,
      invitationUsedAt: null, invitationExpiresAt: new Date(Date.now() + 60_000), reviewedBy: 'admin-1',
    };
    const verificationChallenge = {
      ...challengeFor('012345', invitationTicket),
      email: request.email,
      codeVersion: 2,
      otpHash: createHmac('sha256', OTP_SECRET).update('REGISTER:challenge-1:2:012345').digest('hex'),
      payload: { passwordHash: 'stored-hash', name: 'Creator', accountType: 'CREATOR', accessRequestId: 'access-1', invitationVersion: 3, reviewedBy: 'admin-1' },
    };
    prisma.authChallenge.findUnique.mockResolvedValue(verificationChallenge);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.user.create.mockResolvedValue({
      id: 'creator-user-1', email: request.email, name: 'Creator', username: 'creator', avatar: null, role: 'CREATOR',
    });

    const verified = await service.verifyEmail({ challengeTicket: invitationTicket, code: '012345', traceId: 'trace-creator-verify' });
    expect(verified.data).toMatchObject({ user: { id: 'creator-user-1', role: 'CREATOR' } });
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: expect.objectContaining({ id: 'access-1', status: 'APPROVED', invitationVersion: 3, invitationUsedAt: null, userId: null }),
      data: { invitationUsedAt: expect.any(Date) },
    }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: expect.objectContaining({ id: 'access-1', status: 'APPROVED', invitationVersion: 3, invitationUsedAt: expect.any(Date), userId: null }),
      data: { userId: 'creator-user-1' },
    }));
    expect(prisma.creatorCredential.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'creator-user-1', status: 'ACTIVE', reviewedBy: 'admin-1',
      }),
    });
    expect(prisma.creatorAccessRequest.updateMany.mock.invocationCallOrder[0]).toBeLessThan(prisma.user.create.mock.invocationCallOrder[0]);
    expect(prisma.user.create.mock.invocationCallOrder[0]).toBeLessThan(prisma.creatorAccessRequest.updateMany.mock.invocationCallOrder[1]);
    expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.user.findMany.mock.invocationCallOrder.at(-1)!);
  });

  it('does not create an account when the invitation was claimed by another verification', async () => {
    const invitationTicket = 'creator-invitation-ticket-with-enough-entropy-123456';
    const current = {
      ...challengeFor('012345', invitationTicket),
      codeVersion: 2,
      otpHash: createHmac('sha256', OTP_SECRET).update('REGISTER:challenge-1:2:012345').digest('hex'),
      payload: { passwordHash: 'stored-hash', name: 'Creator', accountType: 'CREATOR', accessRequestId: 'access-1', invitationVersion: 3 },
    };
    prisma.authChallenge.findUnique.mockResolvedValue(current);
    prisma.creatorAccessRequest.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.verifyEmail({ challengeTicket: invitationTicket, code: '012345', traceId: 'trace-creator-already-claimed' }))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('resends with a new code version after the cooldown and retains the original 30 minute cap', async () => {
    const ticket = 'verification-ticket-with-enough-entropy-123456';
    const challenge = challengeFor('012345', ticket);
    challenge.createdAt = new Date(Date.now() - 61_000);
    challenge.expiresAt = new Date(Date.now() + 60_000);
    prisma.authChallenge.findUnique.mockResolvedValue(challenge);

    const result = await service.resendEmail({ challengeTicket: ticket, traceId: 'trace-resend' });

    expect(result.code).toBe(200);
    expect(result.data).toMatchObject({ expiresAt: expect.any(String), resendAvailableAt: expect.any(String) });
    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'challenge-1', codeVersion: 1, attemptCount: 0, consumedAt: null }),
      data: expect.objectContaining({
        otpHash: expect.stringMatching(/^[a-f0-9]{64}$/), codeVersion: { increment: 1 }, resendCount: { increment: 1 }, expiresAt: expect.any(Date),
      }),
    }));
    expect(JSON.stringify(result.data)).not.toContain('012345');
  });

  it('binds protected email verification tickets to the signed-in user and session revision', async () => {
    prisma.user.findUnique.mockResolvedValue({ email: 'learner@example.test', status: 'ACTIVE', authVersion: 4 });
    const result = await service.startEmailVerification({
      userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE',
      emailVerifiedAt: null, authVersion: 4, sessionRevision: 'a'.repeat(64),
    }, 'trace-account-verify');

    expect(result.code).toBe(202);
    expect(result.data).toMatchObject({ maskedEmail: expect.any(String), challengeTicket: expect.any(String) });
    expect(prisma.authChallenge.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      purpose: 'EMAIL_VERIFY', userId: 'user-1', authVersion: 4, sessionRevision: 'a'.repeat(64),
      sessionId: null, email: 'learner@example.test', createdAt: expect.any(Date), otpHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }) });
    const challengeCreatedAt = prisma.authChallenge.create.mock.calls[0]?.[0]?.data.createdAt as Date;
    expect(new Date(result.data.resendAvailableAt).getTime()).toBe(challengeCreatedAt.getTime() + 60_000);
  });

  it('returns the existing verification state without issuing another code', async () => {
    const verifiedAt = new Date('2026-11-27T00:00:00.000Z');
    const result = await service.startEmailVerification({
      userId: 'user-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE',
      emailVerifiedAt: verifiedAt, authVersion: 4, sessionRevision: 'a'.repeat(64),
    }, 'trace-already-verified');

    expect(result.data).toEqual({ verified: true, emailVerifiedAt: verifiedAt.toISOString() });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('skips an OTP email when a resend has already replaced its code version', async () => {
    prisma.authChallenge.findUnique.mockResolvedValue({
      codeVersion: 2,
      consumedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await (service as any).sendVerificationEmail({
      challengeId: 'challenge-1', codeVersion: 1, email: 'learner@example.test', code: '012345',
      purpose: 'REGISTER', traceId: 'trace-stale-email',
    });

    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('invalidates only the rejected OTP version after a permanent mail rejection', async () => {
    prisma.authChallenge.findUnique.mockResolvedValue({
      codeVersion: 3,
      consumedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    mocks.fetchWithTimeout.mockResolvedValueOnce({
      ok: false, status: 503, json: async () => ({ data: { reason: 'AUTH_EMAIL_REJECTED' } }),
    });

    await (service as any).sendVerificationEmail({
      challengeId: 'challenge-1', codeVersion: 3, email: 'learner@example.test', code: '012345',
      purpose: 'REGISTER', traceId: 'trace-rejected-email',
    });

    expect(prisma.authChallenge.updateMany).toHaveBeenCalledWith({
      where: { id: 'challenge-1', codeVersion: 3, consumedAt: null },
      data: { consumedAt: expect.any(Date) },
    });
  });
});
