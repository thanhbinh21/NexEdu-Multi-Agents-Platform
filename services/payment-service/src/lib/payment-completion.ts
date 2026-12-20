import type { CreatorPathOrderCompletedEvent, PaymentOrderCompletedEvent } from '@lms/kafka-client';
import type { Order, Prisma } from '../generated/prisma/index.js';

export function buildPaymentCompletedEvent(order: Order, transactionId: string): PaymentOrderCompletedEvent {
  if (order.productType !== 'COURSE' || !order.courseId) throw new Error('Course payment event requires a Course order');
  if (!order.courseVersionId) throw new Error('Paid order is not pinned to a course version');
  return {
    order_id: order.id,
    user_id: order.userId,
    course_id: order.courseId,
    course_version_id: order.courseVersionId,
    instructor_id: order.instructorId,
    amount: order.amount.toNumber(),
    currency: order.currency,
    payment_method: 'sepay',
    payment_reference: order.paymentCode,
    provider_transaction_id: transactionId,
    paid_at: (order.paidAt || new Date()).toISOString(),
    instructor_share_ratio: order.revenueSharePct.toNumber(),
    platform_fee_ratio: order.platformFeePct.toNumber(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function buildCreatorPathCompletedEvent(
  tx: Prisma.TransactionClient,
  order: Order,
  transactionId: string,
): Promise<CreatorPathOrderCompletedEvent> {
  if (order.productType !== 'CREATOR_PATH' || !order.creatorPathId || !isRecord(order.purchaseManifest)) {
    throw new Error('Creator Path payment order is missing its purchase snapshot');
  }
  const manifest = order.purchaseManifest;
  if (!Number.isSafeInteger(manifest.pathRevision) || typeof manifest.pathFingerprint !== 'string'
    || typeof manifest.title !== 'string' || !Array.isArray(manifest.contents)) {
    throw new Error('Creator Path payment snapshot has an invalid manifest');
  }
  const lines = await tx.orderLine.findMany({ where: { orderId: order.id }, orderBy: { createdAt: 'asc' } });
  if (lines.length === 0) throw new Error('Creator Path payment order has no purchased Content lines');
  return {
    ...(manifest.pricingModel === 'PATH_FIXED' ? { pricing_model: 'PATH_FIXED' as const, path_price_vnd: Number(manifest.pathPriceVnd) } : {}),
    order_id: order.id,
    user_id: order.userId,
    creator_id: order.instructorId,
    creator_path_id: order.creatorPathId,
    path_revision: Number(manifest.pathRevision),
    path_fingerprint: manifest.pathFingerprint,
    path_title: manifest.title,
    learning_mode: manifest.learningMode === 'SEQUENTIAL' ? 'SEQUENTIAL' : 'FREE',
    content_order: Array.isArray(manifest.contentOrder)
      ? manifest.contentOrder.filter((contentId): contentId is string => typeof contentId === 'string')
      : lines.map((line) => line.contentId),
    entries: lines.map((line) => ({
      line_id: line.lineId,
      content_id: line.contentId,
      course_version_id: line.courseVersionId,
      content_title: line.contentTitle,
      content_slug: line.contentSlug,
      unit_price_vnd: Math.round(line.unitPrice.toNumber()),
      charged_amount_vnd: Math.round(line.chargedAmount.toNumber()),
      access_at_quote: line.accessAtQuote as 'NEW' | 'ALREADY_OWNED',
    })),
    amount: order.amount.toNumber(),
    currency: order.currency,
    payment_method: 'sepay',
    payment_reference: order.paymentCode,
    provider_transaction_id: transactionId,
    paid_at: (order.paidAt || new Date()).toISOString(),
    instructor_share_ratio: order.revenueSharePct.toNumber(),
    platform_fee_ratio: order.platformFeePct.toNumber(),
  };
}
