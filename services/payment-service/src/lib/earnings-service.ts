import prisma from '../lib/prisma.js';
import { calculateRevenueSplit } from './revenue-share.js';
import type { Decimal } from '@prisma/client/runtime/library';
import { enqueuePaymentNotificationIntent } from './notification-outbox.js';
import { writeAuditLog } from './audit.js';
import { Prisma } from '../generated/prisma/index.js';

export async function createInstructorEarning(
  orderId: string,
  instructorId: string,
  courseId: string | null,
  grossAmount: Decimal | number,
  creatorPathId: string | null = null,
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

    const existing = await tx.instructorEarning.findUnique({ where: { orderId }, select: { id: true } });
    if (existing) return null;

    const split = calculateRevenueSplit(order.amount, order.revenueSharePct.toNumber());
    try {
      const created = await tx.instructorEarning.create({
        data: {
          orderId,
          instructorId: order.instructorId,
          courseId: order.courseId,
          creatorPathId: order.creatorPathId,
          grossAmount: split.gross,
          platformFee: split.platformFee,
          netAmount: split.netAmount,
          revenueSharePct: order.revenueSharePct,
          platformFeePct: order.platformFeePct,
          status: 'AVAILABLE',
        },
      });
      await enqueuePaymentNotificationIntent(tx, {
        recipientUserId: instructorId,
        recipientRole: 'CREATOR',
        type: 'EARNING_AVAILABLE',
        title: 'Ban co doanh thu moi',
        body: order.productType === 'CREATOR_PATH'
          ? 'Một lộ trình Creator vừa được mua. Doanh thu đã được ghi vào số dư khả dụng.'
          : 'Một Content của bạn vừa được mua. Doanh thu đã được ghi vào số dư khả dụng.',
        eventId: `earning:${orderId}`,
        metadata: { orderId, courseId, creatorPathId, route: '/creator/studio/settings' },
        sourceResourceType: 'INSTRUCTOR_EARNING',
        sourceResourceId: created.id,
      });
      return created;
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
