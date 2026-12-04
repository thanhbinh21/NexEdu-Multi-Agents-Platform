import { afterEach, describe, expect, it, vi } from 'vitest';
import { expireOverduePendingOrders, expirePendingOrder, startOrderExpiryWorker, stopOrderExpiryWorker } from '../../src/lib/order-expiry.js';

afterEach(async () => {
  await stopOrderExpiryWorker();
  vi.useRealTimers();
});

function transaction(current: { status: string; expiresAt: Date | null }) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([]),
    order: {
      findUnique: vi.fn().mockResolvedValue(current),
      update: vi.fn().mockResolvedValue({ id: 'order-1', status: 'EXPIRED' }),
    },
    orderEvent: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(undefined),
    },
  };
}

describe('Payment order expiry', () => {
  const now = new Date('2026-12-04T16:30:00.000Z');

  it('expires a due pending order under the canonical order lock and appends ORDER_EXPIRED', async () => {
    const tx = transaction({ status: 'PENDING', expiresAt: new Date(now.getTime() - 1) });

    const expired = await expirePendingOrder(tx as never, 'order-1', 'trace-expiry', now, { onlyIfExpired: true });

    expect(expired).toBe(true);
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.orderEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ orderId: 'order-1', eventType: 'ORDER_EXPIRED', version: 1 }),
    }));
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: 'EXPIRED', failureReason: 'Payment URL expired before payment completion' },
    });
  });

  it('rechecks the current expiry after locking and leaves a renewed pending order alone', async () => {
    const tx = transaction({ status: 'PENDING', expiresAt: new Date(now.getTime() + 1) });

    const expired = await expirePendingOrder(tx as never, 'order-1', 'trace-expiry-race', now, { onlyIfExpired: true });

    expect(expired).toBe(false);
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.orderEvent.create).not.toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it('does not append a second expiry event after another transaction has already expired the order', async () => {
    const tx = transaction({ status: 'EXPIRED', expiresAt: new Date(now.getTime() - 1) });

    const expired = await expirePendingOrder(tx as never, 'order-1', 'trace-expiry-repeat', now, { onlyIfExpired: true });

    expect(expired).toBe(false);
    expect(tx.orderEvent.create).not.toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it('leaves completed orders unchanged even if their old expiry time has passed', async () => {
    const tx = transaction({ status: 'COMPLETED', expiresAt: new Date(now.getTime() - 1) });

    const expired = await expirePendingOrder(tx as never, 'order-1', 'trace-completed', now, { onlyIfExpired: true });

    expect(expired).toBe(false);
    expect(tx.orderEvent.create).not.toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it('preserves forced expiry for an order invalidated during checkout even when its deadline is future', async () => {
    const tx = transaction({ status: 'PENDING', expiresAt: new Date(now.getTime() + 60_000) });

    const expired = await expirePendingOrder(tx as never, { id: 'order-1', status: 'PENDING' }, 'trace-replaced', now);

    expect(expired).toBe(true);
    expect(tx.order.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'EXPIRED' }),
    }));
  });

  it('uses an ordered fixed-size batch and excludes unknown null-expiry orders', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { order: { findMany }, $transaction: vi.fn() };

    const expired = await expireOverduePendingOrders(prisma as never, 'trace-sweep', now);

    expect(expired).toBe(0);
    expect(findMany).toHaveBeenCalledWith({
      where: { status: 'PENDING', expiresAt: { lte: now } },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      take: 100,
      select: { id: true },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps one immediate sweep in flight and drains it when the worker stops', async () => {
    vi.useFakeTimers();
    let finishSweep!: (orders: never[]) => void;
    const findMany = vi.fn().mockImplementation(() => new Promise((resolve) => { finishSweep = resolve; }));
    const prisma = { order: { findMany }, $transaction: vi.fn() };

    startOrderExpiryWorker(prisma as never);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(findMany).toHaveBeenCalledOnce();

    const stopping = stopOrderExpiryWorker();
    finishSweep([]);
    await stopping;
    expect(findMany).toHaveBeenCalledOnce();
  });
});
