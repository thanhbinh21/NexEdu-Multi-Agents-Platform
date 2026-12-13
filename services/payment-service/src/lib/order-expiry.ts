import { randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { Prisma } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { appendOrderEvents, lockOrderForEventAppend, ORDER_EVENT_TYPES } from './order-aggregate.js';

export const ORDER_EXPIRY_BATCH_SIZE = 100;
const ORDER_EXPIRY_INTERVAL_MS = 60_000;

export interface OrderExpiryScope {
  userId?: string;
  instructorId?: string;
}

/**
 * Append the canonical expiry event and update the operational order projection.
 * Checkout invalidation keeps the historical forced-expiry behavior; background
 * and read-time settlement set onlyIfExpired so a fresh deadline is checked under
 * the same row lock used by SePay callbacks.
 */
export async function expirePendingOrder(
  tx: Prisma.TransactionClient,
  order: string | { id: string; status: string },
  traceId: string,
  now: Date,
  options: { onlyIfExpired?: boolean; reason?: 'payment_url_expired' | 'another_order_completed' } = {},
): Promise<boolean> {
  if (typeof order !== 'string' && order.status !== 'PENDING') return false;
  const orderId = typeof order === 'string' ? order : order.id;

  await lockOrderForEventAppend(tx, orderId);
  const current = await tx.order.findUnique({
    where: { id: orderId },
    select: { status: true, expiresAt: true },
  });
  if (current?.status !== 'PENDING') return false;
  if (options.onlyIfExpired && (!current.expiresAt || current.expiresAt.getTime() > now.getTime())) return false;
  const reason = options.reason || 'payment_url_expired';

  await appendOrderEvents(tx, orderId, [
    {
      eventType: ORDER_EVENT_TYPES.ORDER_EXPIRED,
      payload: {
        orderId,
        expiredAt: now.toISOString(),
        reason,
      },
      metadata: { traceId, source: 'payment-service' },
      occurredAt: now,
    },
  ]);

  await tx.order.update({
    where: { id: orderId },
    data: {
      status: 'EXPIRED',
      failureReason: reason === 'payment_url_expired'
        ? 'Payment URL expired before payment completion'
        : 'Another order for this course has completed',
    },
  });
  return true;
}

export async function expirePendingOrdersById(
  prisma: Pick<PrismaService, '$transaction'>,
  orderIds: readonly string[],
  traceId: string,
  now: Date,
  signal?: AbortSignal,
): Promise<number> {
  const ids = [...new Set(orderIds)].slice(0, ORDER_EXPIRY_BATCH_SIZE);
  let expired = 0;
  for (const orderId of ids) {
    if (signal?.aborted) break;
    const changed = await prisma.$transaction((tx) =>
      expirePendingOrder(tx, orderId, traceId, now, { onlyIfExpired: true }),
    );
    if (changed) expired += 1;
  }
  return expired;
}

export async function expireOverduePendingOrders(
  prisma: Pick<PrismaService, 'order' | '$transaction'>,
  traceId: string,
  now = new Date(),
  scope: OrderExpiryScope = {},
  signal?: AbortSignal,
): Promise<number> {
  const candidates = await prisma.order.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { lte: now },
      ...(scope.userId ? { userId: scope.userId } : {}),
      ...(scope.instructorId ? { instructorId: scope.instructorId } : {}),
    },
    orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
    take: ORDER_EXPIRY_BATCH_SIZE,
    select: { id: true },
  });
  return expirePendingOrdersById(prisma, candidates.map((order) => order.id), traceId, now, signal);
}

let expiryTimer: NodeJS.Timeout | null = null;
let expiryPromise: Promise<void> | null = null;
let expiryControl: AbortController | undefined;

export function startOrderExpiryWorker(prisma: PrismaService): void {
  if (expiryTimer) return;
  expiryControl = new AbortController();
  const tick = () => {
    if (expiryPromise) return;
    const active = expireOverduePendingOrders(prisma, randomUUID(), new Date(), {}, expiryControl?.signal)
      .then(() => undefined)
      .catch(() => {
        logger.error({ errorCode: 'PAYMENT_ORDER_EXPIRY_FAILED' }, 'Payment order expiry sweep failed');
      })
      .finally(() => {
        if (expiryPromise === active) expiryPromise = null;
      });
    expiryPromise = active;
  };
  tick();
  expiryTimer = setInterval(tick, ORDER_EXPIRY_INTERVAL_MS);
}

export async function stopOrderExpiryWorker(): Promise<void> {
  expiryControl?.abort();
  if (expiryTimer) {
    clearInterval(expiryTimer);
    expiryTimer = null;
  }
  await expiryPromise;
  expiryControl = undefined;
}
