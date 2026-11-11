import { afterEach, expect, it, vi } from 'vitest';
import { startPaymentOutboxWorker, stopPaymentOutboxWorker } from '../../src/lib/outbox.js';
import { startPaymentNotificationOutboxWorker, stopPaymentNotificationOutboxWorker } from '../../src/lib/notification-outbox.js';

vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
afterEach(() => vi.unstubAllEnvs());

it.each([
  ['outboxEvent', startPaymentOutboxWorker, stopPaymentOutboxWorker],
  ['notificationOutbox', startPaymentNotificationOutboxWorker, stopPaymentNotificationOutboxWorker],
] as const)('does not claim a new %s row when its pending batch query completes during drain', async (table, start, stop) => {
  vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
  let release!: (rows: unknown[]) => void;
  let entered!: () => void;
  const queryStarted = new Promise<void>(resolve => { entered = resolve; });
  const query = new Promise<unknown[]>(resolve => { release = resolve; });
  const updateMany = vi.fn().mockResolvedValue({ count: 0 });
  const starting = start({ [table]: { updateMany, findMany: () => { entered(); return query; } } } as never);
  await queryStarted;
  const stopping = stop();
  release([{ id: 'unclaimed', status: 'PENDING', updatedAt: new Date() }]);
  await Promise.all([starting, stopping]);
  expect(updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'unclaimed' }) }));
});
