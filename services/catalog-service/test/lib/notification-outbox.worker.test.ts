import { describe, expect, it, vi } from 'vitest';

const outboxMocks = vi.hoisted(() => ({
  fetchInternalAdminIds: vi.fn(),
  fetchWithTimeout: vi.fn(),
}));

vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ fetchInternalAdminIds: outboxMocks.fetchInternalAdminIds }));
vi.mock('../../src/lib/http.js', () => ({ fetchWithTimeout: outboxMocks.fetchWithTimeout }));

describe('Catalog notification outbox worker lifecycle', () => {
  it('does not claim a new intent if shutdown begins during pending discovery', async () => {
    vi.resetModules();
    let complete!: (events: any[]) => void;
    const prisma = { notificationOutbox: { updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn(() => new Promise<any[]>((resolve) => { complete = resolve; })), update: vi.fn() } };
    const worker = await import('../../src/infrastructure/messaging/notification-outbox/notification-outbox.js');
    worker.startCourseNotificationOutboxWorker(prisma as never);
    await vi.waitFor(() => expect(prisma.notificationOutbox.findMany).toHaveBeenCalled());
    const stop = worker.stopCourseNotificationOutboxWorker();
    complete([{ id: 'new-intent', status: 'PENDING', updatedAt: new Date() }]);
    await stop;
    expect(prisma.notificationOutbox.updateMany.mock.calls.filter(([input]: any[]) => input.data.status === 'PROCESSING')).toHaveLength(0);
  });
  it('waits for the active batch to finish before stop resolves', async () => {
    vi.resetModules();
    let releaseDelivery!: (response: { ok: boolean; json: () => Promise<{ success: boolean }> }) => void;
    outboxMocks.fetchInternalAdminIds.mockResolvedValue(['admin-1']);
    outboxMocks.fetchWithTimeout.mockReturnValue(new Promise((resolve) => { releaseDelivery = resolve; }));

    const event = {
      id: 'outbox-1', eventId: 'event-1', type: 'CREATOR_REQUEST', title: 'Request', body: 'Body', metadata: {},
      sourceService: 'course-service', sourceResourceType: 'COURSE', sourceResourceId: 'course-1', traceId: null,
      status: 'PENDING', attemptCount: 0, updatedAt: new Date('2026-01-01T00:00:00Z'), createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    const prisma = {
      notificationOutbox: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn().mockResolvedValue([event]),
        update: vi.fn().mockResolvedValue(event),
      },
    };
    const worker = await import('../../src/infrastructure/messaging/notification-outbox/notification-outbox.js');
    worker.startCourseNotificationOutboxWorker(prisma as never);
    await vi.waitFor(() => expect(outboxMocks.fetchWithTimeout).toHaveBeenCalledOnce());

    let stopped = false;
    const stop = Promise.resolve(worker.stopCourseNotificationOutboxWorker()).then(() => { stopped = true; });
    try {
      await Promise.resolve();
      expect(stopped).toBe(false);
    } finally {
      releaseDelivery({ ok: true, json: async () => ({ success: true }) });
      await stop;
    }

    expect(prisma.notificationOutbox.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'outbox-1' },
      data: expect.objectContaining({ status: 'DELIVERED' }),
    }));
  });
});
