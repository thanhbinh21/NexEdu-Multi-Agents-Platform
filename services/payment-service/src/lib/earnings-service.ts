import { calculateRevenueSplit } from './revenue-share.js';
import { enqueueFinanceNotificationOutbox } from './outbox.js';
import { TOPICS } from '@lms/kafka-client';
import type { Decimal } from '@prisma/client/runtime/library';
import { writeAuditLog } from './audit.js';
import { Prisma } from '../generated/prisma/index.js';
import type { InstructorEarning, Order } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';

function earningHoldHours(snapshot: Prisma.JsonValue | null): number {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return 0;
  const value = (snapshot as Record<string, Prisma.JsonValue>).earningHoldHours;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 24 * 365 ? value : 0;
}

export async function createInstructorEarningForCompletedOrder(
  tx: Prisma.TransactionClient,
  order: Order,
  now = new Date(),
  traceId?: string,
): Promise<InstructorEarning | null> {
  const existing = await tx.instructorEarning.findUnique({ where: { orderId: order.id } });
  if (existing) return null;

  const split = calculateRevenueSplit(order.amount, order.revenueSharePct.toNumber());
  const holdHours = earningHoldHours(order.commercialPolicySnapshot);
  const availableAt = new Date((order.paidAt || now).getTime() + holdHours * 60 * 60 * 1_000);
  const status = availableAt.getTime() > now.getTime() ? 'HELD' : 'AVAILABLE';
  const created = await tx.instructorEarning.create({
    data: {
      orderId: order.id,
      instructorId: order.instructorId,
      courseId: order.courseId,
      creatorPathId: order.creatorPathId,
      grossAmount: split.gross,
      platformFee: split.platformFee,
      netAmount: split.netAmount,
      revenueSharePct: order.revenueSharePct,
      platformFeePct: order.platformFeePct,
      status,
      availableAt,
    },
  });
  const earningEvent = {
    earning_id: created.id,
    order_id: order.id,
    creator_id: order.instructorId,
    gross_amount_vnd: split.gross,
    platform_fee_vnd: split.platformFee,
    amount_vnd: created.netAmount.toNumber(),
    available_at: availableAt.toISOString(),
  };
  await enqueueFinanceNotificationOutbox(
    tx,
    status === 'HELD' ? TOPICS.PAYMENT_EARNING_HELD : TOPICS.PAYMENT_EARNING_AVAILABLE,
    earningEvent,
    traceId,
  );
  return created;
}

export async function releaseMatureInstructorEarnings(prisma: PrismaService, now = new Date(), signal?: AbortSignal): Promise<number> {
  const candidates = await prisma.instructorEarning.findMany({
    where: { status: 'HELD', availableAt: { lte: now } },
    select: { id: true, orderId: true, instructorId: true, courseId: true, creatorPathId: true, grossAmount: true, platformFee: true, netAmount: true },
    orderBy: { availableAt: 'asc' },
    take: 100,
  });
  if (candidates.length === 0) return 0;
  const completedOrders = await prisma.order.findMany({
    where: { id: { in: candidates.map((earning) => earning.orderId) }, status: 'COMPLETED' },
    select: { id: true },
  });
  const completedOrderIds = new Set(completedOrders.map((order) => order.id));
  let released = 0;
  for (const earning of candidates) {
    if (signal?.aborted) break;
    if (!completedOrderIds.has(earning.orderId)) continue;
    const changed = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "orders" WHERE id = ${earning.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: earning.orderId }, select: { status: true } });
      if (order?.status !== 'COMPLETED') return 0;
      const result = await tx.instructorEarning.updateMany({
        where: {
          id: earning.id,
          status: 'HELD',
          availableAt: { lte: now },
        },
        data: { status: 'AVAILABLE' },
      });
      if (result.count === 1) {
        await enqueueFinanceNotificationOutbox(tx, TOPICS.PAYMENT_EARNING_AVAILABLE, {
          earning_id: earning.id,
          order_id: earning.orderId,
          creator_id: earning.instructorId,
          gross_amount_vnd: Number(earning.grossAmount),
          platform_fee_vnd: Number(earning.platformFee),
          amount_vnd: earning.netAmount.toNumber(),
          available_at: now.toISOString(),
        });
      }
      return result.count;
    });
    released += changed;
  }
  return released;
}

let releaseTimer: NodeJS.Timeout | null = null;
let releasePromise: Promise<void> | null = null;
let releaseControl: AbortController | undefined;

export function startEarningReleaseWorker(prisma: PrismaService): void {
  if (releaseTimer || process.env.EARNING_RELEASE_WORKER_ENABLED === 'false') return;
  releaseControl = new AbortController();
  const tick = () => {
    if (releasePromise) return;
    const active = releaseMatureInstructorEarnings(prisma, new Date(), releaseControl?.signal).then(() => undefined).catch(() => {
      // Keep diagnostics stable; raw persistence errors may contain query details.
      console.error(JSON.stringify({ event: 'payment.earning_release_failed', code: 'EARNING_RELEASE_FAILED' }));
    }).finally(() => {
      if (releasePromise === active) releasePromise = null;
    });
    releasePromise = active;
  };
  tick();
  releaseTimer = setInterval(tick, 60_000);
}

export async function stopEarningReleaseWorker(): Promise<void> {
  releaseControl?.abort();
  if (releaseTimer) {
    clearInterval(releaseTimer);
    releaseTimer = null;
  }
  await releasePromise;
}

export async function createInstructorEarning(
  prisma: PrismaService,
  orderId: string,
  instructorId: string,
  courseId: string | null,
  grossAmount: Decimal | number,
  creatorPathId: string | null = null,
  traceId?: string,
): Promise<void> {
  const eventAmount = typeof grossAmount === 'number' ? grossAmount : grossAmount.toNumber();
  const earning = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new Error(`Completed payment event references missing order ${orderId}`);
    if (order.status === 'REFUNDED') return null;
    if (order.status !== 'COMPLETED') throw new Error(`Order ${orderId} is not completed`);
    const productMatches = order.productType === 'COURSE'
      ? !creatorPathId && Boolean(courseId) && order.courseId === courseId
      : order.productType === 'CREATOR_PATH' && !courseId && Boolean(creatorPathId) && order.creatorPathId === creatorPathId;
    if (order.instructorId !== instructorId || !productMatches || Math.abs(order.amount.toNumber() - eventAmount) > 0.005) {
      throw new Error(`Payment event does not match accepted order ${orderId}`);
    }

    try {
      return await createInstructorEarningForCompletedOrder(tx, order, new Date(), traceId);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
      throw err;
    }
  });
  if (!earning) return;

  await writeAuditLog({
    actorId: 'system',
    actorRole: 'SYSTEM',
    action: 'INSTRUCTOR_EARNING_CREATED',
    resourceType: 'INSTRUCTOR_EARNING',
    resourceId: earning.id,
    targetLabel: instructorId,
    payload: {
      orderId,
      courseId: courseId ?? creatorPathId,
      grossAmount: earning.grossAmount.toString(),
      netAmount: earning.netAmount.toString(),
      platformFee: earning.platformFee.toString(),
    },
  });
}
