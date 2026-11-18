import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';

const mocks = vi.hoisted(() => ({
  emailBudget: vi.fn(),
  writeAuditLog: vi.fn(),
  loggerError: vi.fn(),
}));
const OTP_SECRET = 'development-test-secret-at-least-32-bytes';

vi.mock('@lms/nestjs-common', () => ({ internalHeaders: vi.fn(() => ({ 'x-internal-secret': 'internal' })) }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({
  AUTH_OTP_SECRET: OTP_SECRET,
  INTERNAL_SERVICE_SECRET: 'internal-test-secret',
  NOTIFICATION_SERVICE_URL: 'http://localhost:3005',
}) }));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));
vi.mock('../../src/auth/auth-rate-limit', () => ({ consumeEmailActionBudget: mocks.emailBudget }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: mocks.loggerError } }));

import { CreatorAccessService } from '../../src/auth/creator-access.service';

function createPrismaMock() {
  const prisma = {
    creatorAccessRequest: {
      findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), updateMany: vi.fn(), update: vi.fn(),
    },
    creatorInvitationOutbox: { create: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
    user: { findFirst: vi.fn(), findUnique: vi.fn() },
    instructorRequest: { findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    authChallenge: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((operation: (tx: typeof prisma) => unknown) => operation(prisma));
  return prisma;
}

describe('Creator access invitations', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CreatorAccessService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new CreatorAccessService(prisma as any);
    mocks.emailBudget.mockResolvedValue(undefined);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(null);
    prisma.creatorAccessRequest.updateMany.mockResolvedValue({ count: 1 });
    prisma.creatorInvitationOutbox.updateMany.mockResolvedValue({ count: 0 });
    prisma.creatorInvitationOutbox.create.mockResolvedValue({ id: 'invitation-outbox-1' });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.creatorAccessRequest.create.mockResolvedValue({ id: 'request-1' });
    prisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });
  });

  it('normalizes and deduplicates pending public requests', async () => {
    const first = await service.submitRequest({ email: '  Creator@Example.Test ' }, 'trace-1');
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({ id: 'request-1', email: 'creator@example.test' });
    const repeated = await service.submitRequest({ email: 'creator@example.test' }, 'trace-2');

    expect(first.code).toBe(202);
    expect(repeated.code).toBe(202);
    expect(first.data).toEqual(repeated.data);
    expect(prisma.creatorAccessRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'creator@example.test' }),
    }));
    expect(mocks.emailBudget).toHaveBeenCalledTimes(2);
  });

  it('does not create a request and asks for another email when the account email is already used', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'existing-user' });

    const result = await service.submitRequest({ email: 'creator@example.test' }, 'trace-existing-request');

    expect(result.data).toEqual({ accepted: true, alreadyRegistered: true });
    expect(result.message).toContain('Vui lòng dùng email khác.');
    expect(prisma.creatorAccessRequest.create).not.toHaveBeenCalled();
  });

  it('validates the invitation code and HMAC OTP atomically and consumes the OTP into a short lived ticket', async () => {
    const code = 'a'.repeat(64);
    const otp = '004207';
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update(code).digest('hex'), invitationVersion: 4,
      invitationOtpHash: createHmac('sha256', OTP_SECRET).update(`CREATOR_INVITATION:request-1:4:${otp}`).digest('hex'),
      invitationExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.authChallenge.create.mockResolvedValue({ id: 'challenge-1' });

    const result = await service.validateInvitation({ code: code.toUpperCase(), otp }, 'trace-3');

    expect(result.code).toBe(200);
    expect(result.data.email).toBe(request.email);
    expect(result.data.expiresAt).toBeTruthy();
    expect(new Date(result.data.expiresAt).getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: request.id, invitationVersion: 4, invitationOtpHash: request.invitationOtpHash, invitationAttemptCount: { lt: 5 } }),
      data: { invitationAttemptCount: { increment: 1 }, invitationOtpHash: null },
    }));
    expect(prisma.authChallenge.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        email: request.email,
        ticketHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        payload: { accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: request.id, invitationVersion: 4 },
        expiresAt: expect.any(Date),
      }),
    }));
    expect(JSON.stringify(result.data)).not.toContain(code);
    expect(JSON.stringify(result.data)).not.toContain(otp);
  });

  it('counts an invalid OTP attempt without creating a registration ticket', async () => {
    const code = 'a'.repeat(64);
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: 'b'.repeat(64), invitationVersion: 4,
      invitationOtpHash: createHmac('sha256', OTP_SECRET).update('CREATOR_INVITATION:request-1:4:004207').digest('hex'),
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    };
    request.invitationCodeHash = createHash('sha256').update(code).digest('hex');
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    await expect(service.validateInvitation({ code, otp: '999999' }, 'trace-bad-otp'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'request-1', invitationAttemptCount: { lt: 5 } }),
      data: { invitationAttemptCount: { increment: 1 } },
    }));
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('requires Admin reissue for a legacy invitation that has no OTP hash', async () => {
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
      invitationVersion: 4, invitationOtpHash: null, invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });

    await expect(service.validateInvitation({ code: 'a'.repeat(64), otp: '004207' }, 'trace-legacy-invitation'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('caps the registration ticket expiry at the remaining invitation lifetime', async () => {
    const code = 'c'.repeat(64);
    const otp = '804207';
    const invitationExpiresAt = new Date(Date.now() + 5 * 60_000);
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update(code).digest('hex'), invitationVersion: 4,
      invitationOtpHash: createHmac('sha256', OTP_SECRET).update(`CREATOR_INVITATION:request-1:4:${otp}`).digest('hex'),
      invitationExpiresAt, invitationUsedAt: null, invitationAttemptCount: 0,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });

    const result = await service.validateInvitation({ code, otp }, 'trace-bounded-ticket');

    expect(new Date(result.data.expiresAt).getTime()).toBeLessThanOrEqual(invitationExpiresAt.getTime());
    expect(new Date(result.data.expiresAt).getTime()).toBeGreaterThan(Date.now() + 4 * 60_000);
  });

  it('keeps unexpected validation failures safe and logs only the stable code and trace ID', async () => {
    const code = 'd'.repeat(64);
    const otp = '804207';
    const traceId = 'trace-safe-validation-error';
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: 'request-1', invitationVersion: 4 });
    prisma.$transaction.mockRejectedValue(new Error(`database parameters contained ${code} ${otp} creator@example.test`));

    await expect(service.validateInvitation({ code, otp }, traceId)).rejects.toMatchObject({
      status: 503, response: { data: { reason: 'ACCOUNT_AUTHORIZATION_UNAVAILABLE' } },
    });
    expect(mocks.loggerError).toHaveBeenCalledWith(
      { errorCode: 'CREATOR_INVITATION_VALIDATION_FAILED', traceId },
      'Creator invitation validation failed',
    );
    const diagnostics = JSON.stringify(mocks.loggerError.mock.calls);
    expect(diagnostics).not.toContain(code);
    expect(diagnostics).not.toContain(otp);
    expect(diagnostics).not.toContain('creator@example.test');
  });

  it.each([
    ['expired', { invitationExpiresAt: new Date(Date.now() - 60_000) }],
    ['revoked', { status: 'REVOKED' }],
    ['already used', { invitationUsedAt: new Date() }],
    ['attempt limit reached', { invitationAttemptCount: 5 }],
  ])('rejects an %s invitation without creating a ticket', async (_name, overrides) => {
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
      invitationVersion: 4, invitationOtpHash: null, invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0, ...overrides,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);

    await expect(service.validateInvitation({ code: 'a'.repeat(64), otp: '004207' }, `trace-${_name}`))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('does not validate or issue an invitation for an email already owned by an account', async () => {
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
      invitationVersion: 4, invitationOtpHash: createHmac('sha256', OTP_SECRET).update('CREATOR_INVITATION:request-1:4:004207').digest('hex'),
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.user.findFirst.mockResolvedValue({ id: 'existing-user' });

    await expect(service.validateInvitation({ code: 'a'.repeat(64), otp: '004207' }, 'trace-existing-user'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('does not validate a legacy email-only approval even if it has an invitation OTP', async () => {
    const code = 'f'.repeat(64);
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update(code).digest('hex'),
      invitationVersion: 4, invitationOtpHash: createHmac('sha256', OTP_SECRET).update('CREATOR_INVITATION:request-1:4:004207').digest('hex'),
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    };
    prisma.creatorAccessRequest.findFirst.mockResolvedValue({ id: request.id, invitationVersion: request.invitationVersion });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.findFirst.mockResolvedValue(null);

    await expect(service.validateInvitation({ code, otp: '004207' }, 'trace-legacy-profile-missing'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('refuses legacy standalone approval and directs Admin to the full Creator profile', async () => {
    await expect(service.approve('request-1', 'admin-1', 'trace-legacy-approve'))
      .rejects.toMatchObject({
        status: 409,
        response: { data: { reason: 'CREATOR_PROFILE_REQUIRED' } },
      });
    expect(prisma.creatorAccessRequest.findUnique).not.toHaveBeenCalled();
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.creatorInvitationOutbox.create).not.toHaveBeenCalled();
  });

  it('does not reissue a historical email-only approval without an approved full Creator profile', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 4,
      invitationUsedAt: null, userId: null,
    });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);

    await expect(service.reissue('request-1', 'admin-1', 'trace-email-only-reissue'))
      .rejects.toMatchObject({
        status: 409,
        response: { data: { reason: 'CREATOR_PROFILE_REQUIRED' } },
      });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.creatorInvitationOutbox.create).not.toHaveBeenCalled();
  });

  it('rechecks the approved Creator profile under its row lock before the reissue email lock', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 4,
      invitationUsedAt: null, userId: null,
    });
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.instructorRequest.findUnique.mockResolvedValue({
      email: 'creator@example.test', requestType: 'APPLICATION', status: 'rejected',
    });

    await expect(service.reissue('request-1', 'admin-1', 'trace-reissue-profile-changed'))
      .rejects.toMatchObject({
        status: 409,
        response: { data: { reason: 'CREATOR_PROFILE_REQUIRED' } },
      });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.creatorInvitationOutbox.create).not.toHaveBeenCalled();
  });

  it('approves a Learner application with a version-bound OTP hash and encrypted code/OTP delivery in one transaction', async () => {
    const application = {
      id: 'application-1', userId: 'learner-1', email: 'creator@example.test', status: 'pending', requestType: 'APPLICATION', fullName: 'Creator Applicant',
    };
    prisma.instructorRequest.findUnique.mockResolvedValueOnce(application).mockResolvedValueOnce({ ...application, status: 'approved' });
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE' });
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(null);
    prisma.creatorAccessRequest.create.mockImplementation(async ({ data }: any) => data);
    prisma.instructorRequest.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.approveLearnerApplication('application-1', 'admin-1', 'trace-approve-application');
    const invitation = prisma.creatorAccessRequest.create.mock.calls[0][0].data;
    const outbox = prisma.creatorInvitationOutbox.create.mock.calls[0][0].data;

    expect(result.code).toBe(200);
    expect(invitation).toMatchObject({
      id: expect.any(String), email: 'creator@example.test', status: 'APPROVED', invitationVersion: 1,
      invitationAttemptCount: 0, emailDeliveryStatus: 'PENDING', invitationExpiresAt: expect.any(Date),
    });
    expect(invitation.invitationCodeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(invitation.invitationOtpHash).toMatch(/^[a-f0-9]{64}$/);
    expect(outbox).toMatchObject({ requestId: invitation.id, invitationVersion: 1, status: 'PENDING' });
    expect(outbox.encryptedCode).toMatch(/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(result.data.accessRequest).not.toHaveProperty('invitationOtpHash');
    expect(result.data.accessRequest).not.toHaveProperty('invitationCodeHash');
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.$executeRaw.mock.invocationCallOrder[0]);
    expect(prisma.creatorInvitationOutbox.create.mock.invocationCallOrder[0]).toBeLessThan(prisma.instructorRequest.updateMany.mock.invocationCallOrder[0]);
  });

  it('reissues with a new versioned outbox event so the previous invitation stops working', async () => {
    const oldCode = 'e'.repeat(64);
    const approved = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 4,
      invitationCodeHash: createHash('sha256').update(oldCode).digest('hex'), invitationAttemptCount: 2,
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, userId: null,
    };
    const reissued = { ...approved, invitationVersion: 5, invitationAttemptCount: 0, invitationCodeHash: 'new-hash' };
    prisma.creatorAccessRequest.findUnique.mockResolvedValueOnce(approved).mockResolvedValueOnce(reissued).mockResolvedValue(reissued);
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'application-1' });
    prisma.instructorRequest.findUnique.mockResolvedValue({
      id: 'application-1', email: 'creator@example.test', requestType: 'APPLICATION', status: 'approved',
    });
    await service.reissue('request-1', 'admin-1', 'trace-reissue');
    const persisted = prisma.creatorAccessRequest.updateMany.mock.calls[0][0].data;
    const outbox = prisma.creatorInvitationOutbox.create.mock.calls[0][0].data;

    expect(persisted.invitationVersion).toEqual({ increment: 1 });
    expect(persisted.invitationAttemptCount).toBe(0);
    expect(persisted.invitationCodeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(persisted.invitationOtpHash).toMatch(/^[a-f0-9]{64}$/);
    expect(outbox).toMatchObject({ requestId: 'request-1', invitationVersion: 5, status: 'PENDING', traceId: 'trace-reissue' });
    expect(outbox.encryptedCode).toMatch(/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(prisma.instructorRequest.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: 'creator@example.test', mode: 'insensitive' }, requestType: 'APPLICATION', status: 'approved' },
      select: { id: true },
    });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.$executeRaw.mock.invocationCallOrder[0]);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      ...reissued, invitationCodeHash: persisted.invitationCodeHash, invitationExpiresAt: new Date(Date.now() + 60_000),
    });
    await expect(service.validateInvitation({ code: oldCode, otp: '004207' }, 'trace-old-code'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('revokes an unused invitation and invalidates its current version', async () => {
    const approved = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 2,
      invitationUsedAt: null, userId: null,
    };
    const revoked = { ...approved, status: 'REVOKED', invitationVersion: 3, invitationCodeHash: null };
    prisma.creatorAccessRequest.findUnique.mockResolvedValueOnce(approved).mockResolvedValueOnce(approved).mockResolvedValueOnce(revoked);

    const result = await service.revoke('request-1', 'admin-1', 'trace-revoke');
    const persisted = prisma.creatorAccessRequest.updateMany.mock.calls[0][0].data;

    expect(persisted).toMatchObject({ status: 'REVOKED', invitationCodeHash: null, invitationVersion: { increment: 1 } });
    expect(result.data).toMatchObject({ status: 'REVOKED', invitationVersion: 3 });
    expect(mocks.writeAuditLog).toHaveBeenCalled();
  });

  it('projects an old pending email delivery as unknown without exposing the invitation hash', async () => {
    prisma.creatorAccessRequest.findMany.mockResolvedValue([{
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', reviewedBy: 'admin-1', reviewedAt: new Date(), rejectionReason: null,
      invitationVersion: 3, invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null,
      emailDeliveryStatus: 'PENDING', emailDeliveryMessageId: null, emailDeliveryError: null,
      createdAt: new Date(), updatedAt: new Date(Date.now() - 180_000),
    }]);
    prisma.creatorAccessRequest.count.mockResolvedValue(1);

    const result = await service.listRequests({ status: 'APPROVED' }, 'trace-list');
    const [request] = result.data.requests as Array<Record<string, unknown>>;

    expect(request.emailDeliveryStatus).toBe('UNKNOWN');
    expect(request).not.toHaveProperty('updatedAt');
    expect(request).not.toHaveProperty('invitationCodeHash');
  });

  it('filters whitelist rows and total by creation time before pagination', async () => {
    prisma.creatorAccessRequest.findMany.mockResolvedValue([]);
    prisma.creatorAccessRequest.count.mockResolvedValue(12);
    const range = {
      from: '2026-11-16T17:00:00.000Z',
      to: '2026-11-17T17:00:00.000Z',
      status: 'APPROVED',
      search: 'creator',
      page: 2,
      limit: 10,
    };

    const result = await service.listRequests(range, 'trace-whitelist-range');
    const where = {
      status: 'APPROVED',
      email: { contains: 'creator', mode: 'insensitive' },
      createdAt: { gte: new Date(range.from), lt: new Date(range.to) },
    };

    expect(prisma.creatorAccessRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where,
      skip: 10,
      take: 10,
    }));
    expect(prisma.creatorAccessRequest.count).toHaveBeenCalledWith({ where });
    expect(result.data).toMatchObject({ total: 12, page: 2, limit: 10 });
  });

  it('rejects approvals after the request has already been handled', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({ id: 'request-1', status: 'APPROVED', invitationUsedAt: new Date() });

    await expect(service.approve('request-1', 'admin-1', 'trace-4')).rejects.toMatchObject({ status: 409 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
  });
});
