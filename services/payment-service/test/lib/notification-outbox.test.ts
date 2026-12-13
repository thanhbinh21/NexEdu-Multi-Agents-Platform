import { afterEach, expect, it, vi } from 'vitest';
const http = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('../../src/lib/http.js', () => http);
vi.mock('@lms/logger', () => ({ logger: { warn: vi.fn() } }));
import { startPaymentNotificationOutboxWorker, stopPaymentNotificationOutboxWorker } from '../../src/lib/notification-outbox.js';
afterEach(async () => { await stopPaymentNotificationOutboxWorker(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

it.each(['', '{}', '{"success":"true"}', '{"success":false}', '{"success":true}'])('requires a boolean ACK for %s', async body => {
  vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
  const row = { id: 'ack-test', eventId: 'ack-event', status: 'PENDING', updatedAt: new Date(), attemptCount: 0 };
  const table = { updateMany: vi.fn().mockResolvedValue({ count: 1 }), findMany: vi.fn().mockResolvedValue([row]), update: vi.fn().mockResolvedValue({}) };
  http.fetchWithTimeout.mockResolvedValue(new Response(body));
  startPaymentNotificationOutboxWorker({ notificationOutbox: table } as never);
  await vi.waitFor(() => expect(table.update).toHaveBeenCalled());
  expect(table.update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: row.id, status: 'PROCESSING', attemptCount: 1 },
    data: expect.objectContaining({ status: body === '{"success":true}' ? 'DELIVERED' : 'FAILED' }),
  }));
});

it('does not retry after the current claim has been replaced', async () => {
  vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
  const table = { updateMany: vi.fn().mockResolvedValue({ count: 1 }), findMany: vi.fn().mockResolvedValue([
    { id: 'stale', eventId: 'stale-event', status: 'PENDING', updatedAt: new Date(), attemptCount: 2 },
  ]), update: vi.fn().mockRejectedValue({ code: 'P2025' }) };
  http.fetchWithTimeout.mockResolvedValue(Response.json({ success: true }));
  startPaymentNotificationOutboxWorker({ notificationOutbox: table } as never);
  await vi.waitFor(() => expect(table.update).toHaveBeenCalledOnce());
  await stopPaymentNotificationOutboxWorker();
  expect(table.update).toHaveBeenCalledOnce();
  expect(table.update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'stale', status: 'PROCESSING', attemptCount: 3 },
  }));
});
