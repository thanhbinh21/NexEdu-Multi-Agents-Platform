import { Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma, type Order } from '../generated/prisma/index.js';
import type { ApiResponse } from '@lms/types';
import type { CreatorPathOrderCompletedEvent, PaymentOrderCompletedEvent } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  loadSePayConfig,
  parseSePayTransactionDate,
  parseSePayWebhookPayload,
  verifySePayWebhookSignature,
  type SePayConfig,
  type SePayWebhookTransaction,
} from '../lib/sepay.js';
import { enqueueCreatorPathOrderCompletedOutbox, enqueuePaymentCompletedOutbox } from '../lib/outbox.js';
import { appendOrderEvents, lockOrderForEventAppend, lockUserCourseCheckout, lockUserCreatorContentCheckout, ORDER_EVENT_TYPES } from '../lib/order-aggregate.js';
import { recordPaymentReconciliationItem } from '../lib/payment-reconciliation.js';
import { createInstructorEarningForCompletedOrder } from '../lib/earnings-service.js';
import { expirePendingOrder } from '../lib/order-expiry.js';

type CompletionOutcome =
  | { status: 'SIGNATURE_INVALID' }
  | { status: 'NOT_FOUND' }
  | { status: 'ACCOUNT_INVALID' }
  | { status: 'AMOUNT_INVALID' }
  | { status: 'ALREADY_CONFIRMED' }
  | { status: 'RECONCILIATION_REQUIRED' }
  | { status: 'IGNORED_STATUS'; orderStatus: string }
  | { status: 'CONFIRM_SUCCESS'; outboxId: string; outboxCreated: boolean };

function response<T>(res: Response, code: number, message: string, data: T | null, traceId: string): Response {
  const body: ApiResponse<T> = { success: code < 400, code, message, data, trace_id: traceId };
  return res.status(code).json(body);
}

function acknowledgeSePay(res: Response): Response {
  // Provider callbacks follow SePay's acknowledgement contract, not the app API envelope.
  return res.status(200).json({ success: true });
}

function buildPaymentCompletedEvent(order: Order, transactionId: string): PaymentOrderCompletedEvent {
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

async function buildCreatorPathCompletedEvent(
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

@Controller()
export class SePayController {
  constructor(private readonly prisma: PrismaService) {}

  async completePaidOrderFromSePay(params: {
    order: Order;
    webhook: SePayWebhookTransaction;
    traceId: string;
    webhookMode?: SePayConfig['webhookMode'];
  }): Promise<CompletionOutcome> {
    const { order, webhook, traceId } = params;
    const webhookMode = params.webhookMode ?? loadSePayConfig().webhookMode;
    return this.prisma.$transaction(async (tx): Promise<CompletionOutcome> => {
      await lockUserCreatorContentCheckout(tx, order.userId);
      if (order.productType === 'COURSE' && order.courseId) {
        await lockUserCourseCheckout(tx, order.userId, order.courseId);
      }
      await lockOrderForEventAppend(tx, order.id);
      const current = await tx.order.findUnique({ where: { id: order.id } });
      if (!current) return { status: 'NOT_FOUND' };

      const audit = async (outcome: string, note?: string) => {
        await tx.paymentWebhookAudit.create({
          data: {
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            orderId: current.id,
            signatureValid: true,
            outcome,
            payload: webhook.raw as Prisma.InputJsonObject,
            note,
          },
        });
      };

      if (current.status === 'COMPLETED') {
        await audit('DUPLICATE_COMPLETED');
        const receipt = await tx.paymentProviderTransaction.findUnique({
          where: { provider_providerTransactionId: { provider: 'sepay', providerTransactionId: webhook.transactionId } },
          select: { orderId: true, amount: true, accountNumber: true },
        });
        if (receipt?.orderId === current.id && receipt.amount.toNumber() === webhook.amount && receipt.accountNumber === webhook.accountNumber) {
          return { status: 'ALREADY_CONFIRMED' };
        }
        await recordPaymentReconciliationItem(tx, {
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          paymentCode: current.paymentCode,
          amount: webhook.amount,
          currency: current.currency,
          reason: 'DUPLICATE_PROVIDER_TRANSACTION',
          payload: webhook.raw as Prisma.InputJsonObject,
        });
        return { status: 'ALREADY_CONFIRMED' };
      }
      const transferredAt = parseSePayTransactionDate(webhook.transactionDate);
      const paidWithinOrderWindow = transferredAt !== null
        && current.expiresAt !== null
        && transferredAt.getTime() >= current.createdAt.getTime()
        && transferredAt.getTime() <= current.expiresAt.getTime();
      if (current.status !== 'PENDING' && !(current.status === 'EXPIRED' && paidWithinOrderWindow)) {
        await audit('IGNORED_ORDER_STATUS', current.status);
        await recordPaymentReconciliationItem(tx, {
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          paymentCode: current.paymentCode,
          amount: webhook.amount,
          currency: current.currency,
          reason: current.status === 'EXPIRED' ? 'LATE_PAYMENT' : 'MANUAL_REVIEW',
          payload: webhook.raw as Prisma.InputJsonObject,
        });
        return { status: 'IGNORED_STATUS', orderStatus: current.status };
      }
      const receivedAt = new Date();
      if (!current.expiresAt || (current.expiresAt.getTime() <= receivedAt.getTime() && !paidWithinOrderWindow)) {
        await appendOrderEvents(tx, current.id, [
          {
            eventType: ORDER_EVENT_TYPES.ORDER_EXPIRED,
            payload: {
              orderId: current.id,
              expiredAt: receivedAt.toISOString(),
              reason: 'payment_url_expired',
            },
            metadata: { traceId, source: 'payment-service' },
            occurredAt: receivedAt,
          },
        ]);
        await tx.order.update({
          where: { id: current.id },
          data: {
            status: 'EXPIRED',
            failureReason: 'Payment URL expired before payment completion',
          },
        });
        await audit('IGNORED_ORDER_STATUS', 'EXPIRED');
        await recordPaymentReconciliationItem(tx, {
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          paymentCode: current.paymentCode,
          amount: webhook.amount,
          currency: current.currency,
          reason: 'LATE_PAYMENT',
          payload: webhook.raw as Prisma.InputJsonObject,
        });
        return { status: 'IGNORED_STATUS', orderStatus: 'EXPIRED' };
      }
      if (Math.round(current.amount.toNumber()) !== webhook.amount) {
        await audit('AMOUNT_MISMATCH', `expected=${Math.round(current.amount.toNumber())}`);
        await recordPaymentReconciliationItem(tx, {
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          paymentCode: current.paymentCode,
          amount: webhook.amount,
          currency: current.currency,
          reason: 'AMOUNT_MISMATCH',
          payload: webhook.raw as Prisma.InputJsonObject,
        });
        return { status: 'AMOUNT_INVALID' };
      }

      // Use ON CONFLICT DO NOTHING semantics so a duplicate provider receipt
      // does not abort the PostgreSQL transaction before its audit can persist.
      const receipt = await tx.paymentProviderTransaction.createMany({
        data: [{
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          amount: webhook.amount,
          accountNumber: webhook.accountNumber,
        }],
        skipDuplicates: true,
      });
      if (receipt.count !== 1) {
        await audit('DUPLICATE_PROVIDER_TRANSACTION');
        await recordPaymentReconciliationItem(tx, {
          provider: 'sepay',
          providerTransactionId: webhook.transactionId,
          orderId: current.id,
          paymentCode: current.paymentCode,
          amount: webhook.amount,
          currency: current.currency,
          reason: 'DUPLICATE_PROVIDER_TRANSACTION',
          payload: webhook.raw as Prisma.InputJsonObject,
        });
        return { status: 'ALREADY_CONFIRMED' };
      }

      if ((current.productType === 'COURSE' && current.courseId) || (current.productType === 'CREATOR_PATH' && current.creatorPathId)) {
        const completedOrder = await tx.order.findFirst({
          where: current.productType === 'COURSE'
            ? {
                id: { not: current.id },
                userId: current.userId,
                productType: 'COURSE',
                courseId: current.courseId,
                status: 'COMPLETED',
              }
            : {
                id: { not: current.id },
                userId: current.userId,
                productType: 'CREATOR_PATH',
                creatorPathId: current.creatorPathId,
                status: 'COMPLETED',
              },
          select: { id: true },
        });
        if (completedOrder) {
          await audit('COMPLETED_ORDER_CONFLICT');
          await recordPaymentReconciliationItem(tx, {
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            orderId: current.id,
            paymentCode: current.paymentCode,
            amount: webhook.amount,
            currency: current.currency,
            reason: 'MANUAL_REVIEW',
            payload: webhook.raw as Prisma.InputJsonObject,
          });
          return { status: 'RECONCILIATION_REQUIRED' };
        }
      }

      const paidAt = paidWithinOrderWindow && transferredAt ? transferredAt : new Date();
      await appendOrderEvents(tx, current.id, [
        {
          eventType: ORDER_EVENT_TYPES.PAYMENT_CALLBACK_RECEIVED,
          payload: {
            orderId: current.id,
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            paymentCode: current.paymentCode,
            amount: webhook.amount,
            accountNumber: webhook.accountNumber,
          },
          metadata: { traceId, source: 'sepay-webhook' },
          occurredAt: paidAt,
        },
        {
          eventType: ORDER_EVENT_TYPES.PAYMENT_VERIFIED,
          payload: {
            orderId: current.id,
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            amountVerified: true,
            webhookMode,
          },
          metadata: { traceId, source: 'sepay-webhook' },
          occurredAt: paidAt,
        },
        {
          eventType: ORDER_EVENT_TYPES.ORDER_COMPLETED,
          payload: { orderId: current.id, paidAt: paidAt.toISOString(), outboxEnqueued: true },
          metadata: { traceId, source: 'sepay-webhook' },
          occurredAt: paidAt,
        },
      ]);

      const updated = await tx.order.update({
        where: { id: current.id },
        data: {
          status: 'COMPLETED',
          providerTransactionId: webhook.transactionId,
          providerBankCode: 'sepay',
          providerResponseCode: 'VERIFIED',
          paidAt,
          failureReason: null,
        },
      });
      if ((current.productType === 'COURSE' && current.courseId) || (current.productType === 'CREATOR_PATH' && current.creatorPathId)) {
        const pendingOrders = await tx.order.findMany({
          where: current.productType === 'COURSE'
            ? {
                id: { not: current.id },
                userId: current.userId,
                productType: 'COURSE',
                courseId: current.courseId,
                status: 'PENDING',
              }
            : {
                id: { not: current.id },
                userId: current.userId,
                productType: 'CREATOR_PATH',
                creatorPathId: current.creatorPathId,
                status: 'PENDING',
              },
          select: { id: true, status: true },
        });
        for (const pendingOrder of pendingOrders) {
          await expirePendingOrder(tx, pendingOrder, traceId, receivedAt, { reason: 'another_order_completed' });
        }
      }
      await createInstructorEarningForCompletedOrder(tx, updated, paidAt, traceId);
      await audit('COMPLETED');
      const outbox = updated.productType === 'CREATOR_PATH'
        ? await enqueueCreatorPathOrderCompletedOutbox(tx, await buildCreatorPathCompletedEvent(tx, updated, webhook.transactionId), traceId)
        : await enqueuePaymentCompletedOutbox(tx, buildPaymentCompletedEvent(updated, webhook.transactionId), traceId);
      return { status: 'CONFIRM_SUCCESS', outboxId: outbox.id, outboxCreated: outbox.created };
    });
  }

  @Post('api/sepay/webhook')
  async handleWebhook(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const timestamp = req.header('x-sepay-timestamp') || '';
    const signature = req.header('x-sepay-signature') || '';
    let config: ReturnType<typeof loadSePayConfig>;
    try {
      config = loadSePayConfig();
    } catch {
      logger.error({ errorCode: 'SEPAY_CONFIGURATION_UNAVAILABLE', traceId }, 'SePay webhook configuration unavailable');
      return response(res, 503, 'Chưa thể xác nhận thanh toán lúc này. Hệ thống sẽ thử xử lý lại.', null, traceId);
    }

    if (!verifySePayWebhookSignature({ rawBody, timestamp, signature, secret: config.webhookSecret })) {
      const timestampSeconds = Number(timestamp);
      await this.prisma.paymentWebhookAudit.create({
        data: {
          provider: 'sepay',
          signatureValid: false,
          outcome: 'SIGNATURE_INVALID',
          payload: {
            signaturePresent: signature.length > 0,
            timestampPresent: timestamp.length > 0,
            timestampFresh: Number.isSafeInteger(timestampSeconds)
              && Math.abs(Math.floor(Date.now() / 1_000) - timestampSeconds) <= 300,
            rawBodyPresent: rawBody.length > 0,
          },
          note: 'Rejected before payload processing',
        },
      }).catch(() => logger.error({ traceId }, 'SePay invalid callback audit failed'));
      return response(res, 401, 'Không thể xác thực thông báo thanh toán.', null, traceId);
    }

    let webhook: SePayWebhookTransaction;
    try {
      webhook = parseSePayWebhookPayload(JSON.parse(rawBody));
    } catch {
      await this.prisma.paymentWebhookAudit.create({
        data: { provider: 'sepay', signatureValid: true, outcome: 'PAYLOAD_INVALID', payload: { rawBodyPresent: rawBody.length > 0 } },
      });
      return response(res, 400, 'Thông tin giao dịch chưa hợp lệ.', null, traceId);
    }

    if (webhook.accountNumber !== config.accountNumber) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.paymentWebhookAudit.create({
            data: {
              provider: 'sepay', providerTransactionId: webhook.transactionId, signatureValid: true,
              outcome: 'ACCOUNT_MISMATCH', payload: webhook.raw as Prisma.InputJsonObject,
            },
          });
          await recordPaymentReconciliationItem(tx, {
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            paymentCode: webhook.orderCode,
            amount: webhook.amount,
            currency: config.currency,
            reason: 'ACCOUNT_MISMATCH',
            payload: webhook.raw as Prisma.InputJsonObject,
          });
        });
      } catch {
        logger.error({ errorCode: 'SEPAY_RECONCILIATION_PERSIST_FAILED', outcome: 'ACCOUNT_MISMATCH', traceId }, 'SePay account mismatch reconciliation persist failed');
        return response(res, 503, 'Chưa lưu được ngoại lệ thanh toán để đối soát. Hệ thống sẽ thử xử lý lại.', null, traceId);
      }
      return acknowledgeSePay(res);
    }

    const order = await this.prisma.order.findUnique({ where: { paymentCode: webhook.orderCode } });
    if (!order) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.paymentWebhookAudit.create({
            data: {
              provider: 'sepay', providerTransactionId: webhook.transactionId, signatureValid: true,
              outcome: 'ORDER_NOT_FOUND', payload: webhook.raw as Prisma.InputJsonObject,
            },
          });
          await recordPaymentReconciliationItem(tx, {
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            paymentCode: webhook.orderCode,
            amount: webhook.amount,
            currency: config.currency,
            reason: 'UNMATCHED_PROVIDER_TRANSACTION',
            payload: webhook.raw as Prisma.InputJsonObject,
          });
        });
      } catch {
        logger.error({ errorCode: 'SEPAY_RECONCILIATION_PERSIST_FAILED', outcome: 'ORDER_NOT_FOUND', traceId }, 'SePay unmatched reconciliation persist failed');
        return response(res, 503, 'Chưa lưu được ngoại lệ thanh toán để đối soát. Hệ thống sẽ thử xử lý lại.', null, traceId);
      }
      return acknowledgeSePay(res);
    }

    const outcome = await this.completePaidOrderFromSePay({ order, webhook, traceId, webhookMode: config.webhookMode });
    if (outcome.status === 'CONFIRM_SUCCESS') {
      logger.info({ event: 'payment.order.completed', orderId: order.id, traceId }, 'SePay payment completed');
    }
    return acknowledgeSePay(res);
  }
}
