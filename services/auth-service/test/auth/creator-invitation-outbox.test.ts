import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchWithTimeout: vi.fn(), warn: vi.fn() }));

vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: mocks.warn, error: vi.fn() } }));
vi.mock('@lms/nestjs-common', () => ({ internalHeaders: vi.fn(() => ({ 'x-internal-secret': 'test-internal-secret' })) }));
vi.mock('../../src/lib/http', () => ({ fetchWithTimeout: mocks.fetchWithTimeout }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({
  AUTH_OTP_SECRET: 'development-test-secret-at-least-32-bytes',
  INTERNAL_SERVICE_SECRET: 'test-internal-secret',
  PLATFORM_SERVICE_URL: 'http://notification.test',
}) }));

import {
  encryptCreatorInvitationCode,
  startCreatorInvitationOutboxWorker,
  stopCreatorInvitationOutboxWorker,
} from '../../src/auth/creator-invitation-outbox';

const request = {
  id: 'request-1', email: 'creator@example.test', status: 'APPROVED', invitationVersion: 1,
  invitationUsedAt: null, userId: null, invitationExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000),
};

function makeEvent(encryptedCode = encryptCreatorInvitationCode('request-1', 1, 'a'.repeat(64), '004207')) {
  return {
    id: 'outbox-1', requestId: 'request-1', invitationVersion: 1, encryptedCode,
    traceId: 'trace-outbox', attemptCount: 0, updatedAt: new Date(),
  };
}

function makePrisma(pendingEvents: unknown[], expiredEvents: unknown[] = []) {
  const prisma: any = {
    creatorInvitationOutbox: {
      findMany: vi.fn(({ where }: any) => Promise.resolve(where.status === 'PROCESSING' ? expiredEvents : pendingEvents)),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    creatorAccessRequest: {
      findUnique: vi.fn().mockResolvedValue(request),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    instructorRequest: { findFirst: vi.fn().mockResolvedValue({ id: 'application-1' }) },
    $transaction: vi.fn((operation: (tx: any) => unknown) => operation(prisma)),
  };
  return prisma;
}

function response(status: number, data: Record<string, unknown>) {
  return { ok: status >= 200 && status < 300, status, json: async () => ({ success: status >= 200 && status < 300, code: status, data }) };
}

async function waitForFetch(prisma: any) {
  let entered!: (input: { url: string; init: RequestInit }) => void;
  const requested = new Promise<{ url: string; init: RequestInit }>((resolve) => { entered = resolve; });
  mocks.fetchWithTimeout.mockImplementationOnce(async (url: string, init: RequestInit) => {
    entered({ url, init });
    return response(202, { simulated: false, messageId: '<invite-1@gmail.com>' });
  });
  startCreatorInvitationOutboxWorker(prisma);
  const call = await requested;
  await stopCreatorInvitationOutboxWorker();
  return call;
}

describe('Creator invitation durable delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('CREATOR_INVITATION_OUTBOX_ENABLED', 'true');
  });

  afterEach(async () => {
    await stopCreatorInvitationOutboxWorker();
    vi.unstubAllEnvs();
  });

  it('decrypts and sends the invitation code and OTP together, then records a confirmed Gmail receipt', async () => {
    const event = makeEvent();
    const prisma = makePrisma([event]);

    const call = await waitForFetch(prisma);

    expect(call.url).toBe('http://notification.test/internal/notification/creator-invitation');
    expect(JSON.parse(String(call.init.body))).toMatchObject({ email: request.email, requestId: request.id, code: 'a'.repeat(64), otp: '004207', expiresInDays: 7 });
    expect(prisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'DELIVERED' }) }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: { emailDeliveryStatus: 'SENT', emailDeliveryMessageId: '<invite-1@gmail.com>', emailDeliveryError: null },
    }));
  });

  it('does not retry an unknown Notification outcome after a timeout', async () => {
    const event = makeEvent();
    const prisma = makePrisma([event]);
    let entered!: () => void;
    const requested = new Promise<void>((resolve) => { entered = resolve; });
    mocks.fetchWithTimeout.mockImplementationOnce(async () => {
      entered();
      throw new Error('provider detail must not be logged');
    });

    startCreatorInvitationOutboxWorker(prisma);
    await requested;
    await stopCreatorInvitationOutboxWorker();

    expect(prisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'DEAD', lastError: 'NOTIFICATION_OUTCOME_UNKNOWN', encryptedCode: null }),
    }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ emailDeliveryStatus: 'UNKNOWN', emailDeliveryError: 'NOTIFICATION_OUTCOME_UNKNOWN' }),
    }));
    expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain('provider detail must not be logged');
  });

  it('marks an expired processing lease unknown instead of returning it to the retry queue', async () => {
    const event = { ...makeEvent(), leaseToken: 'expired-lease' };
    const prisma = makePrisma([], [event]);

    startCreatorInvitationOutboxWorker(prisma);
    await stopCreatorInvitationOutboxWorker();

    expect(prisma.creatorInvitationOutbox.findMany).toHaveBeenCalled();
    expect(prisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'PROCESSING', leaseToken: 'expired-lease' }),
      data: expect.objectContaining({ status: 'DEAD', lastError: 'INVITATION_DELIVERY_OUTCOME_UNKNOWN', encryptedCode: null }),
    }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ emailDeliveryStatus: 'UNKNOWN', emailDeliveryError: 'INVITATION_DELIVERY_OUTCOME_UNKNOWN' }),
    }));
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('cancels a pending legacy email-only invitation without sending it', async () => {
    const event = makeEvent();
    const prisma = makePrisma([event]);
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    let claimStarted!: () => void;
    const claimed = new Promise<void>((resolve) => { claimStarted = resolve; });
    prisma.creatorInvitationOutbox.updateMany.mockImplementationOnce(async () => {
      claimStarted();
      return { count: 1 };
    });

    startCreatorInvitationOutboxWorker(prisma);
    await claimed;
    await stopCreatorInvitationOutboxWorker();

    expect(prisma.creatorInvitationOutbox.findMany).toHaveBeenCalled();
    expect(prisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'CANCELLED', lastError: 'CREATOR_PROFILE_REQUIRED', encryptedCode: null }),
    }));
    expect(prisma.creatorAccessRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { emailDeliveryStatus: 'FAILED', emailDeliveryMessageId: null, emailDeliveryError: 'CREATOR_PROFILE_REQUIRED' },
    }));
    expect(mocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('retries an explicit pre-SMTP unavailable response but treats an unconfirmed success receipt as unknown', async () => {
    const unavailablePrisma = makePrisma([makeEvent()]);
    let unavailableEntered!: () => void;
    const unavailableRequested = new Promise<void>((resolve) => { unavailableEntered = resolve; });
    mocks.fetchWithTimeout.mockImplementationOnce(async () => {
      unavailableEntered();
      return response(503, { reason: 'AUTH_EMAIL_UNAVAILABLE' });
    });
    startCreatorInvitationOutboxWorker(unavailablePrisma);
    await unavailableRequested;
    await stopCreatorInvitationOutboxWorker();
    expect(unavailablePrisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PENDING', lastError: 'AUTH_EMAIL_UNAVAILABLE' }),
    }));

    const uncertainPrisma = makePrisma([makeEvent()]);
    let entered!: () => void;
    const requested = new Promise<void>((resolve) => { entered = resolve; });
    mocks.fetchWithTimeout.mockImplementationOnce(async () => {
      entered();
      return response(202, { simulated: false });
    });
    startCreatorInvitationOutboxWorker(uncertainPrisma);
    await requested;
    await stopCreatorInvitationOutboxWorker();
    expect(uncertainPrisma.creatorInvitationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'DEAD', lastError: 'INVITATION_DELIVERY_RECEIPT_INVALID' }),
    }));
  });
});
