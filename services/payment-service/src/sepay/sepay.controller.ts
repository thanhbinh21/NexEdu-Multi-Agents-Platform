import { Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma, type Order } from '../generated/prisma/index.js';
import type { ApiResponse } from '@lms/types';
import type { PaymentOrderCompletedEvent } from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  loadSePayConfig,
  parseSePayWebhookPayload,
  verifySePayWebhookSignature,
  type SePayWebhookTransaction,
} from '../lib/sepay.js';
import { enqueuePaymentCompletedOutbox } from '../lib/outbox.js';
import { getInstructorRevenueShareRatio } from '../lib/revenue-share.js';
import { appendOrderEvents, lockOrderForEventAppend, ORDER_EVENT_TYPES } from '../lib/order-aggregate.js';

type CompletionOutcome =
  | { status: 'SIGNATURE_INVALID' }
  | { status: 'NOT_FOUND' }
  | { status: 'ACCOUNT_INVALID' }
  | { status: 'AMOUNT_INVALID' }
  | { status: 'ALREADY_CONFIRMED' }
  | { status: 'IGNORED_STATUS'; orderStatus: string }
  | { status: 'CONFIRM_SUCCESS'; outboxId: string; outboxCreated: boolean };

function response<T>(res: Response, code: number, message: string, data: T | null, traceId: string): Response {
  const body: ApiResponse<T> = { success: code < 400, code, message, data, trace_id: traceId };
  return res.status(code).json(body);
}

function buildPaymentCompletedEvent(order: Order, transactionId: string): PaymentOrderCompletedEvent {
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
    instructor_share_ratio: getInstructorRevenueShareRatio(),
    platform_fee_ratio: Number((1 - getInstructorRevenueShareRatio()).toFixed(4)),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Controller()
export class SePayController {
  constructor(private readonly prisma: PrismaService) {}

  async completePaidOrderFromSePay(params: {
    order: Order;
    webhook: SePayWebhookTransaction;
    traceId: string;
  }): Promise<CompletionOutcome> {
    const { order, webhook, traceId } = params;
    return this.prisma.$transaction(async (tx): Promise<CompletionOutcome> => {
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
        return { status: 'ALREADY_CONFIRMED' };
      }
      if (current.status !== 'PENDING') {
        await audit('IGNORED_ORDER_STATUS', current.status);
        return { status: 'IGNORED_STATUS', orderStatus: current.status };
      }
      if (Math.round(current.amount.toNumber()) !== webhook.amount) {
        await audit('AMOUNT_MISMATCH', `expected=${Math.round(current.amount.toNumber())}`);
        return { status: 'AMOUNT_INVALID' };
      }

      try {
        await tx.paymentProviderTransaction.create({
          data: {
            provider: 'sepay',
            providerTransactionId: webhook.transactionId,
            orderId: current.id,
            amount: webhook.amount,
            accountNumber: webhook.accountNumber,
          },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        await audit('DUPLICATE_PROVIDER_TRANSACTION');
        return { status: 'ALREADY_CONFIRMED' };
      }

      const paidAt = new Date();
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
        },
      });
      await audit('COMPLETED');
      const outbox = await enqueuePaymentCompletedOutbox(
        tx,
        buildPaymentCompletedEvent(updated, webhook.transactionId),
        traceId,
      );
      return { status: 'CONFIRM_SUCCESS', outboxId: outbox.id, outboxCreated: outbox.created };
    });
  }

  @Post('api/sepay/webhook')
  async handleWebhook(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const timestamp = req.header('x-sepay-timestamp') || '';
    const signature = req.header('x-sepay-signature') || '';
    const config = loadSePayConfig();

    if (!verifySePayWebhookSignature({ rawBody, timestamp, signature, secret: config.webhookSecret })) {
      await this.prisma.paymentWebhookAudit.create({
        data: {
          provider: 'sepay',
          signatureValid: false,
          outcome: 'SIGNATURE_INVALID',
          payload: { rawBody },
          note: 'Rejected before payload processing',
        },
      }).catch((error) => logger.error({ error, traceId }, 'SePay invalid callback audit failed'));
      return response(res, 401, 'Invalid webhook signature', null, traceId);
    }

    let webhook: SePayWebhookTransaction;
    try {
      webhook = parseSePayWebhookPayload(JSON.parse(rawBody));
    } catch {
      await this.prisma.paymentWebhookAudit.create({
        data: { provider: 'sepay', signatureValid: true, outcome: 'PAYLOAD_INVALID', payload: { rawBody } },
      });
      return response(res, 400, 'Invalid webhook payload', null, traceId);
    }

    if (webhook.accountNumber !== config.accountNumber) {
      await this.prisma.paymentWebhookAudit.create({
        data: {
          provider: 'sepay', providerTransactionId: webhook.transactionId, signatureValid: true,
          outcome: 'ACCOUNT_MISMATCH', payload: webhook.raw as Prisma.InputJsonObject,
        },
      });
      return response(res, 200, 'Webhook ignored', { outcome: 'ACCOUNT_INVALID' }, traceId);
    }

    const order = await this.prisma.order.findUnique({ where: { paymentCode: webhook.orderCode } });
    if (!order) {
      await this.prisma.paymentWebhookAudit.create({
        data: {
          provider: 'sepay', providerTransactionId: webhook.transactionId, signatureValid: true,
          outcome: 'ORDER_NOT_FOUND', payload: webhook.raw as Prisma.InputJsonObject,
        },
      });
      return response(res, 200, 'Webhook ignored', { outcome: 'NOT_FOUND' }, traceId);
    }

    const outcome = await this.completePaidOrderFromSePay({ order, webhook, traceId });
    if (outcome.status === 'CONFIRM_SUCCESS') {
      logger.info({ event: 'payment.order.completed', orderId: order.id, traceId }, 'SePay payment completed');
    }
    return response(res, 200, 'Webhook processed', { outcome: outcome.status }, traceId);
  }
}
