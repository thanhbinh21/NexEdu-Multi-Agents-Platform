import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const mocks = vi.hoisted(() => ({
  emailBudget: vi.fn(),
  axiosPost: vi.fn(),
  writeAuditLog: vi.fn(),
  loggerWarn: vi.fn(),
}));

vi.mock('axios', () => ({ default: { post: mocks.axiosPost } }));
vi.mock('@lms/nestjs-common', () => ({ internalHeaders: vi.fn(() => ({ 'x-internal-secret': 'internal' })) }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({
  AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes',
  INTERNAL_SERVICE_SECRET: 'internal-test-secret',
  NOTIFICATION_SERVICE_URL: 'http://localhost:3005',
}) }));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));
vi.mock('../../src/auth/auth-rate-limit', () => ({ consumeEmailActionBudget: mocks.emailBudget }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: mocks.loggerWarn, error: vi.fn() } }));

import { CreatorAccessService } from '../../src/auth/creator-access.service';

function createPrismaMock() {
  const prisma = {
    creatorAccessRequest: {
      findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), updateMany: vi.fn(), update: vi.fn(),
    },
    user: { findFirst: vi.fn() },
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

  it('validates an approved invitation and creates a short lived registration challenge', async () => {
    const code = 'a'.repeat(64);
    const request = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update(code).digest('hex'), invitationVersion: 4,
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null,
    };
    prisma.creatorAccessRequest.findUnique.mockResolvedValue(request);
    prisma.authChallenge.create.mockResolvedValue({ id: 'challenge-1' });

    const result = await service.validateInvitation({ email: request.email, code }, 'trace-3');

    expect(result.code).toBe(200);
    expect(result.data.expiresAt).toBeTruthy();
    expect(new Date(result.data.expiresAt).getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    expect(prisma.authChallenge.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        email: request.email,
        ticketHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        payload: { accountType: 'CREATOR', stage: 'INVITATION_VALIDATED', accessRequestId: request.id, invitationVersion: 4 },
        expiresAt: expect.any(Date),
      }),
    }));
    expect(JSON.stringify(result.data)).not.toContain(code);
  });

  it('rejects a wrong invitation code without creating a registration ticket', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: 'b'.repeat(64), invitationVersion: 4,
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null,
    });
    await expect(service.validateInvitation({ email: 'creator@example.test', code: 'a'.repeat(64) }, 'trace-bad-code'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it.each([
    ['expired', { invitationExpiresAt: new Date(Date.now() - 60_000) }],
    ['revoked', { status: 'REVOKED' }],
    ['already used', { invitationUsedAt: new Date() }],
    ['attempt limit reached', { invitationAttemptCount: 5 }],
  ])('rejects an %s invitation without creating a ticket', async (_name, overrides) => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
      invitationVersion: 4, invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0, ...overrides,
    });

    await expect(service.validateInvitation({ email: 'creator@example.test', code: 'a'.repeat(64) }, `trace-${_name}`))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('does not validate or issue an invitation for an email already owned by an account', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationCodeHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
      invitationVersion: 4, invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, invitationAttemptCount: 0,
    });
    prisma.user.findFirst.mockResolvedValue({ id: 'existing-user' });

    await expect(service.validateInvitation({ email: 'creator@example.test', code: 'a'.repeat(64) }, 'trace-existing-user'))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
    expect(prisma.authChallenge.create).not.toHaveBeenCalled();
  });

  it('blocks Admin approval when the requested email became an existing account', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      id: 'request-1', email: 'creator@example.test', status: 'PENDING', invitationVersion: 0, invitationUsedAt: null, userId: null,
    });
    prisma.user.findFirst.mockResolvedValue({ id: 'existing-user' });

    await expect(service.approve('request-1', 'admin-1', 'trace-existing-user-approve'))
      .rejects.toMatchObject({ status: 409 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
  });

  it('approves by persisting only a hash and dispatching a versioned invitation after commit', async () => {
    const pending = { id: 'request-1', email: 'creator@example.test', status: 'PENDING', invitationVersion: 0, invitationUsedAt: null, userId: null };
    const approved = { ...pending, status: 'APPROVED', invitationVersion: 1, invitationCodeHash: 'stored-hash' };
    prisma.creatorAccessRequest.findUnique.mockResolvedValueOnce(pending).mockResolvedValueOnce(approved);
    const dispatch = vi.spyOn(service as any, 'dispatchInvitationEmail').mockImplementation(() => undefined);

    const result = await service.approve('request-1', 'admin-1', 'trace-approve');
    const persisted = prisma.creatorAccessRequest.updateMany.mock.calls[0][0].data;
    const sent = dispatch.mock.calls[0][0];

    expect(persisted).toMatchObject({
      status: 'APPROVED', invitationVersion: { increment: 1 }, invitationAttemptCount: 0,
      emailDeliveryStatus: 'PENDING', invitationExpiresAt: expect.any(Date),
    });
    expect(persisted.invitationCodeHash).toBe(createHash('sha256').update(sent.code).digest('hex'));
    expect(persisted.invitationCodeHash).not.toBe(sent.code);
    expect(sent).toMatchObject({ requestId: 'request-1', email: pending.email, version: 1 });
    expect(result.data).not.toHaveProperty('invitationCodeHash');
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.user.findFirst.mock.invocationCallOrder[0]);
    expect(mocks.writeAuditLog).toHaveBeenCalled();
  });

  it('reissues with a new code version so the previous invitation stops working', async () => {
    const oldCode = 'e'.repeat(64);
    const approved = {
      id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 4,
      invitationCodeHash: createHash('sha256').update(oldCode).digest('hex'), invitationAttemptCount: 2,
      invitationExpiresAt: new Date(Date.now() + 60_000), invitationUsedAt: null, userId: null,
    };
    const reissued = { ...approved, invitationVersion: 5, invitationAttemptCount: 0, invitationCodeHash: 'new-hash' };
    prisma.creatorAccessRequest.findUnique.mockResolvedValueOnce(approved).mockResolvedValueOnce(reissued).mockResolvedValue(reissued);
    const dispatch = vi.spyOn(service as any, 'dispatchInvitationEmail').mockImplementation(() => undefined);

    await service.reissue('request-1', 'admin-1', 'trace-reissue');
    const persisted = prisma.creatorAccessRequest.updateMany.mock.calls[0][0].data;

    expect(persisted.invitationVersion).toEqual({ increment: 1 });
    expect(persisted.invitationAttemptCount).toBe(0);
    expect(persisted.invitationCodeHash).toBe(createHash('sha256').update(dispatch.mock.calls[0][0].code).digest('hex'));
    expect(dispatch.mock.calls[0][0].version).toBe(5);
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({
      ...reissued, invitationCodeHash: persisted.invitationCodeHash, invitationExpiresAt: new Date(Date.now() + 60_000),
    });
    await expect(service.validateInvitation({ email: approved.email, code: oldCode }, 'trace-old-code'))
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

  it('keeps interrupted invitation delivery as unknown and does not log the code on failure', async () => {
    const code = 'd'.repeat(64);
    mocks.axiosPost.mockRejectedValueOnce(new Error('transport interrupted'));

    await (service as any).sendInvitationEmail({ requestId: 'request-1', email: 'creator@example.test', code, version: 3, traceId: 'trace-mail' });

    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'request-1', invitationVersion: 3, invitationUsedAt: null },
      data: { emailDeliveryStatus: 'UNKNOWN', emailDeliveryMessageId: null, emailDeliveryError: 'UNKNOWN' },
    }));
    expect(JSON.stringify(mocks.loggerWarn.mock.calls)).not.toContain(code);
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

  it('rejects approvals after the request has already been handled', async () => {
    prisma.creatorAccessRequest.findUnique.mockResolvedValue({ id: 'request-1', status: 'APPROVED', invitationUsedAt: new Date() });

    await expect(service.approve('request-1', 'admin-1', 'trace-4')).rejects.toMatchObject({ status: 409 });
    expect(prisma.creatorAccessRequest.updateMany).not.toHaveBeenCalled();
  });
});
