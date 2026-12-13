import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as notificationOutbox from '../../src/notification-outbox/notification-outbox.js';

const httpMocks = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => ({ fetchWithTimeout: httpMocks.fetchWithTimeout }));
vi.mock('@lms/logger', () => ({ logger: { warn: vi.fn() } }));

const enqueueSecurity = (notificationOutbox as Record<string, unknown>)
  .enqueueAuthSecurityNotificationIntent as (client: unknown, input: Record<string, unknown>) => Promise<void>;
const longOwnerEmail = `${'a'.repeat(64)}@${['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(60), 'ee'].join('.')}`;

function startWorker(client: unknown, startAfter = new Date(Date.now() - 1_000).toISOString()): void {
  vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
  vi.stubEnv('NOTIFICATION_OUTBOX_START_AFTER', startAfter);
  notificationOutbox.startAuthNotificationOutboxWorker(client as never);
}

describe('auth security notification outbox', () => {
  beforeEach(() => httpMocks.fetchWithTimeout.mockClear());

  afterEach(() => {
    vi.unstubAllEnvs();
    notificationOutbox.stopAuthNotificationOutboxWorker();
    vi.restoreAllMocks();
  });

  it('stores a safe failure code instead of a downstream response message', async () => {
    const event = {
      id: 'safe-failure', eventId: 'safe-failure-event', createdAt: new Date(), updatedAt: new Date(),
      recipientUserId: 'user-123', recipientRole: 'STUDENT', type: 'SYSTEM', title: 'Notice', body: 'Notice',
      metadata: {}, sourceService: 'auth-service', sourceResourceType: 'USER', sourceResourceId: 'user-123',
      traceId: null, status: 'PENDING', attemptCount: 0,
    };
    const client = {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }), findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, message: 'private downstream diagnostics' }), { status: 503 }));
    startWorker({ notificationOutbox: client });
    await vi.waitFor(() => expect(client.update).toHaveBeenCalled());
    await notificationOutbox.stopAuthNotificationOutboxWorker();
    expect(client.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      status: 'FAILED', lastError: 'AUTH_NOTIFICATION_DELIVERY_FAILED',
    }) }));
    expect(JSON.stringify(client.update.mock.calls)).not.toContain('private downstream diagnostics');
  });

  it.each(['', '{}', '{"success":"true"}', '<html>upstream</html>'])('does not acknowledge malformed 2xx body %s', async body => {
    const event = {
      id: 'invalid-ack', eventId: 'invalid-ack-event', createdAt: new Date(), updatedAt: new Date(),
      recipientUserId: 'user-123', recipientRole: 'STUDENT', type: 'SYSTEM', title: 'Notice', body: 'Notice',
      metadata: {}, sourceService: 'auth-service', sourceResourceType: 'USER', sourceResourceId: 'user-123',
      traceId: null, status: 'PENDING', attemptCount: 0,
    };
    const client = {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }), findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response(body, { status: 200 }));
    startWorker({ notificationOutbox: client });
    await vi.waitFor(() => expect(client.update).toHaveBeenCalled());
    await notificationOutbox.stopAuthNotificationOutboxWorker();
    expect(client.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: event.id, status: 'PROCESSING', attemptCount: 1 },
      data: expect.objectContaining({ status: 'FAILED' }),
    }));
  });

  it('persists a fixed SYSTEM intent with a private normalized recipient snapshot', async () => {
    expect(enqueueSecurity).toBeTypeOf('function');
    const upsert = vi.fn().mockResolvedValue({});

    await enqueueSecurity({ notificationOutbox: { upsert } }, {
      eventId: 'audit-123',
      recipientUserId: 'user-123',
      recipientEmailSnapshot: ' User@Example.Test ',
      eventType: 'PASSWORD_CHANGED',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      token: 'must-not-be-persisted',
    });

    expect(upsert).toHaveBeenCalledWith({
      where: { eventId: 'audit-123' },
      create: {
        eventId: 'audit-123',
        recipientUserId: 'user-123',
        recipientRole: null,
        type: 'SYSTEM',
        title: 'Cảnh báo bảo mật',
        body: 'Tài khoản NexEdu của bạn vừa có thay đổi bảo mật.',
        metadata: {
          securityEventType: 'PASSWORD_CHANGED',
          recipientEmailSnapshot: 'user@example.test',
        },
        sourceService: 'auth-service',
        sourceResourceType: 'USER',
        sourceResourceId: 'user-123',
        traceId: 'trace-123',
      },
      update: {},
    });
    expect(JSON.stringify(upsert.mock.calls)).not.toContain('must-not-be-persisted');
  });

  it('rejects an invalid recipient snapshot before writing the outbox', async () => {
    expect(enqueueSecurity).toBeTypeOf('function');
    const upsert = vi.fn();

    await expect(enqueueSecurity({ notificationOutbox: { upsert } }, {
      eventId: 'audit-123',
      recipientUserId: 'user-123',
      recipientEmailSnapshot: 'not-an-email',
      eventType: 'PASSWORD_CHANGED',
      sourceResourceId: 'user-123',
    })).rejects.toThrow();

    expect(upsert).not.toHaveBeenCalled();
  });

  it('accepts the 320-character email address allowed by Auth registration', async () => {
    expect(longOwnerEmail).toHaveLength(320);
    const upsert = vi.fn().mockResolvedValue({});

    await enqueueSecurity({ notificationOutbox: { upsert } }, {
      eventId: 'audit-long-email',
      recipientUserId: 'user-123',
      recipientEmailSnapshot: longOwnerEmail,
      eventType: 'PASSWORD_CHANGED',
      sourceResourceId: 'user-123',
    });

    expect(upsert.mock.calls[0][0].create.metadata).toEqual({
      securityEventType: 'PASSWORD_CHANGED',
      recipientEmailSnapshot: longOwnerEmail,
    });
  });

  it('fails rather than silently dropping a security alert without an outbox model', async () => {
    expect(enqueueSecurity).toBeTypeOf('function');

    await expect(enqueueSecurity({}, {
      eventId: 'audit-123',
      recipientUserId: 'user-123',
      recipientEmailSnapshot: 'user@example.test',
      eventType: 'PASSWORD_CHANGED',
      sourceResourceId: 'user-123',
    })).rejects.toThrow('Auth notification outbox is unavailable');
  });

  it('keeps default-on delivery when no cutoff is configured', async () => {
    vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', '');
    vi.stubEnv('NOTIFICATION_OUTBOX_START_AFTER', '');
    const client = { notificationOutbox: { updateMany: vi.fn(), findMany: vi.fn() } };

    notificationOutbox.startAuthNotificationOutboxWorker(client as never);
    await vi.waitFor(() => expect(client.notificationOutbox.findMany).toHaveBeenCalledOnce());

    expect(client.notificationOutbox.updateMany.mock.calls[0][0].where).not.toHaveProperty('createdAt');
    expect(client.notificationOutbox.findMany.mock.calls[0][0].where).not.toHaveProperty('createdAt');
  });

  it('remains disabled when the existing explicit false setting is used', () => {
    vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'false');
    const client = { notificationOutbox: { updateMany: vi.fn(), findMany: vi.fn() } };

    notificationOutbox.startAuthNotificationOutboxWorker(client as never);

    expect(client.notificationOutbox.updateMany).not.toHaveBeenCalled();
    expect(client.notificationOutbox.findMany).not.toHaveBeenCalled();
  });

  it('fails closed when an explicit cutoff is malformed', () => {
    vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
    vi.stubEnv('NOTIFICATION_OUTBOX_START_AFTER', 'not-a-timestamp');
    const client = { notificationOutbox: { updateMany: vi.fn(), findMany: vi.fn() } };

    notificationOutbox.startAuthNotificationOutboxWorker(client as never);

    expect(client.notificationOutbox.updateMany).not.toHaveBeenCalled();
    expect(client.notificationOutbox.findMany).not.toHaveBeenCalled();
  });

  it('leaves pending rows before the explicit cutover untouched', async () => {
    const startAfter = new Date(Date.now() - 1_000);
    const historicalEvent = {
      id: 'outbox-historical',
      eventId: 'creator-credential-old',
      createdAt: new Date(startAfter.getTime() - 1),
      recipientUserId: 'creator-123',
      recipientRole: 'CREATOR',
      type: 'SYSTEM',
      title: 'Creator status changed',
      body: 'Your Creator status changed.',
      metadata: {},
      sourceService: 'auth-service',
      sourceResourceType: 'CREATOR_CREDENTIAL',
      sourceResourceId: 'credential-123',
      traceId: null,
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const client = {
      notificationOutbox: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn(async ({ where }: { where: { createdAt: { gt: Date } } }) => (
          historicalEvent.createdAt > where.createdAt.gt ? [historicalEvent] : []
        )),
      },
    };

    startWorker(client, startAfter.toISOString());
    await vi.waitFor(() => expect(client.notificationOutbox.findMany).toHaveBeenCalledOnce());

    expect(client.notificationOutbox.updateMany).toHaveBeenCalledOnce();
    expect(client.notificationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ createdAt: { gt: startAfter } }),
    }));
    expect(client.notificationOutbox.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ createdAt: { gt: startAfter } }),
    }));
    expect(historicalEvent.createdAt.getTime()).toBeLessThan(startAfter.getTime());
    expect(httpMocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('continues delivering generic Auth intents created after the cutover', async () => {
    const event = {
      id: 'outbox-new-generic',
      eventId: 'creator-credential-123',
      createdAt: new Date(),
      recipientUserId: 'creator-123',
      recipientRole: 'CREATOR',
      type: 'SYSTEM',
      title: 'Creator status changed',
      body: 'Your Creator status changed.',
      metadata: { status: 'ACTIVE' },
      sourceService: 'auth-service',
      sourceResourceType: 'CREATOR_CREDENTIAL',
      sourceResourceId: 'credential-123',
      traceId: 'trace-generic',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const client = {
      notificationOutbox: {
        updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
        findMany: vi.fn().mockResolvedValue([event]),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response('{"success":true}', { status: 201 }));

    startWorker(client);
    await vi.waitFor(() => expect(httpMocks.fetchWithTimeout).toHaveBeenCalledOnce());

    expect(JSON.parse(httpMocks.fetchWithTimeout.mock.calls[0][1].body)).toEqual({
      userId: 'creator-123',
      recipientRole: 'CREATOR',
      type: 'SYSTEM',
      title: 'Creator status changed',
      body: 'Your Creator status changed.',
      metadata: { status: 'ACTIVE' },
      eventId: 'creator-credential-123',
      sourceService: 'auth-service',
      sourceResourceType: 'CREATOR_CREDENTIAL',
      sourceResourceId: 'credential-123',
    });
  });

  it('sends the recipient snapshot separately and removes it from in-app metadata', async () => {
    const occurredAt = new Date();
    const event = {
      id: 'outbox-1',
      eventId: 'audit-123',
      createdAt: occurredAt,
      recipientUserId: 'user-123',
      recipientRole: null,
      type: 'SYSTEM',
      title: 'Cảnh báo bảo mật',
      body: 'Tài khoản NexEdu của bạn vừa có thay đổi bảo mật.',
      metadata: {
        securityEventType: 'PASSWORD_CHANGED',
        recipientEmailSnapshot: 'user@example.test',
      },
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const notificationOutboxClient = {
      updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response('{"success":true}', { status: 201 }));

    startWorker({ notificationOutbox: notificationOutboxClient });
    await vi.waitFor(() => expect(httpMocks.fetchWithTimeout).toHaveBeenCalledOnce());

    const sent = JSON.parse(httpMocks.fetchWithTimeout.mock.calls[0][1].body);
    expect(sent).toEqual({
      userId: 'user-123',
      type: 'SYSTEM',
      metadata: { securityEventType: 'PASSWORD_CHANGED' },
      eventId: 'audit-123',
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      occurredAt: occurredAt.toISOString(),
      securityEventType: 'PASSWORD_CHANGED',
      recipientEmailSnapshot: 'user@example.test',
    });
    expect(JSON.stringify(sent.metadata)).not.toContain('user@example.test');
  });

  it('marks a security-alert event-id conflict terminal with a sanitized reason', async () => {
    const occurredAt = new Date();
    const event = {
      id: 'outbox-conflict',
      eventId: 'audit-123',
      createdAt: occurredAt,
      recipientUserId: 'user-123',
      recipientRole: null,
      type: 'SYSTEM',
      title: 'Security alert',
      body: 'Security alert',
      metadata: {
        securityEventType: 'PASSWORD_CHANGED',
        recipientEmailSnapshot: 'user@example.test',
      },
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const notificationOutboxClient = {
      updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response('{"success":false}', { status: 409 }));

    startWorker({ notificationOutbox: notificationOutboxClient });
    await vi.waitFor(() => expect(notificationOutboxClient.update).toHaveBeenCalledOnce());

    expect(notificationOutboxClient.update).toHaveBeenCalledWith({
      where: { id: 'outbox-conflict', status: 'PROCESSING', attemptCount: 1 },
      data: { status: 'CONFLICT', lastError: 'AUTH_SECURITY_NOTIFICATION_CONFLICT' },
    });
    expect(notificationOutboxClient.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { in: ['PENDING', 'FAILED'] } }),
    }));
  });

  it('marks permanent security-alert payload rejection terminal with a sanitized reason', async () => {
    const occurredAt = new Date();
    const event = {
      id: 'outbox-rejected',
      eventId: 'audit-123',
      createdAt: occurredAt,
      recipientUserId: 'user-123',
      recipientRole: null,
      type: 'SYSTEM',
      title: 'Security alert',
      body: 'Security alert',
      metadata: {
        securityEventType: 'PASSWORD_CHANGED',
        recipientEmailSnapshot: 'user@example.test',
      },
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const notificationOutboxClient = {
      updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response(
      '{"success":false,"message":"invalid private recipient details"}',
      { status: 400 },
    ));

    startWorker({ notificationOutbox: notificationOutboxClient });
    await vi.waitFor(() => expect(notificationOutboxClient.update).toHaveBeenCalledOnce());

    expect(notificationOutboxClient.update).toHaveBeenCalledWith({
      where: { id: 'outbox-rejected', status: 'PROCESSING', attemptCount: 1 },
      data: { status: 'REJECTED', lastError: 'AUTH_SECURITY_NOTIFICATION_REJECTED' },
    });
  });

  it('expires an old security intent before making an HTTP request', async () => {
    httpMocks.fetchWithTimeout.mockClear();
    const event = {
      id: 'outbox-old',
      eventId: 'audit-old',
      createdAt: new Date(Date.now() - 91 * 24 * 60 * 60 * 1000),
      recipientUserId: 'user-123',
      recipientRole: null,
      type: 'SYSTEM',
      title: 'Security alert',
      body: 'Security alert',
      metadata: { securityEventType: 'PASSWORD_CHANGED', recipientEmailSnapshot: 'user@example.test' },
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const notificationOutboxClient = {
      updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };

    startWorker({ notificationOutbox: notificationOutboxClient }, new Date(Date.now() - 92 * 24 * 60 * 60 * 1000).toISOString());
    await vi.waitFor(() => expect(notificationOutboxClient.updateMany).toHaveBeenCalledTimes(2));

    expect(notificationOutboxClient.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'outbox-old', status: 'PENDING', updatedAt: event.updatedAt },
      data: { status: 'EXPIRED', lastError: 'AUTH_SECURITY_NOTIFICATION_EXPIRED' },
    });
    expect(httpMocks.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('marks a receiver-expired security intent terminal', async () => {
    httpMocks.fetchWithTimeout.mockClear();
    const occurredAt = new Date();
    const event = {
      id: 'outbox-race-expired',
      eventId: 'audit-race-expired',
      createdAt: occurredAt,
      recipientUserId: 'user-123',
      recipientRole: null,
      type: 'SYSTEM',
      title: 'Security alert',
      body: 'Security alert',
      metadata: { securityEventType: 'PASSWORD_CHANGED', recipientEmailSnapshot: 'user@example.test' },
      sourceService: 'auth-service',
      sourceResourceType: 'USER',
      sourceResourceId: 'user-123',
      traceId: 'trace-123',
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: new Date(0),
      updatedAt: new Date(0),
    };
    const notificationOutboxClient = {
      updateMany: vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([event]),
      update: vi.fn().mockResolvedValue({}),
    };
    httpMocks.fetchWithTimeout.mockResolvedValueOnce(new Response('{"success":false}', { status: 410 }));

    startWorker({ notificationOutbox: notificationOutboxClient });
    await vi.waitFor(() => expect(httpMocks.fetchWithTimeout).toHaveBeenCalledOnce());

    expect(notificationOutboxClient.update).toHaveBeenCalledWith({
      where: { id: 'outbox-race-expired', status: 'PROCESSING', attemptCount: 1 },
      data: { status: 'EXPIRED', lastError: 'AUTH_SECURITY_NOTIFICATION_EXPIRED' },
    });
  });
});
