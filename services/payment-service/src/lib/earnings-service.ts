import { calculateRevenueSplit } from './revenue-share.js';
import { enqueueFinanceNotificationOutbox } from './outbox.js';
import { TOPICS } from '@lms/kafka-client';
import type { Decimal } from '@prisma/client/runtime/library';
import { writeAuditLog } from './audit.js';
import { Prisma } from '../generated/prisma/index.js';
import type { InstructorEarning, Order } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export async function createInstructorEarningForCompletedOrder(
  tx: Prisma.TransactionClient,
  order: Order,
  now = new Date(),
  traceId?: string,
): Promise<InstructorEarning | null> {
  const existing = await tx.instructorEarning.findUnique({ where: { orderId: order.id } });
  if (existing) return null;

  const split = calculateRevenueSplit(order.amount, order.revenueSharePct.toNumber());
  const availableAt = order.paidAt || now;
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
      status: 'AVAILABLE',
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
    TOPICS.PAYMENT_EARNING_AVAILABLE,
    earningEvent,
    traceId,
  );
  return created;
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
