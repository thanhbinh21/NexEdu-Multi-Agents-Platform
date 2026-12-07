import { Controller, Get, Param, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { foldOrderEvents } from '../lib/order-aggregate.js';
import { AdminGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

const paramsSchema = z.object({
  orderId: z.string().min(1),
});

const ALLOWED_ORDER_EVENT_METADATA_KEYS = [
  'traceId',
  'actorId',
  'source',
  'productType',
  'evidenceOrigin',
  'providerVerified',
  'reason',
  'orderCode',
  'providerCode',
  'gatewayRef',
  'reconciliationCaseId',
  'previousStatus',
  'nextStatus',
  'refundId',
  'currency',
] as const;

export function sanitizeOrderEventMetadata(raw: unknown): Record<string, string | boolean | number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const safe: Record<string, string | boolean | number> = {};
  for (const key of ALLOWED_ORDER_EVENT_METADATA_KEYS) {
    const val = source[key];
    if (typeof val === 'string' || typeof val === 'boolean' || (typeof val === 'number' && Number.isFinite(val))) {
      safe[key] = typeof val === 'string' ? val.slice(0, 240) : val;
    }
  }
  return Object.keys(safe).length > 0 ? safe : null;
}

function apiError(res: Response, code: number, message: string, traceId: string): Response {
  const response: ApiResponse<null> = { success: false, code, message, data: null, trace_id: traceId };
  return res.status(code).json(response);
}

@Controller('api/admin/orders')
@UseGuards(AdminGuard, ActiveAccountGuard)
export class EventHistoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':orderId/events')
  async getOrderEventHistory(
    @Req() req: Request,
    @Res() res: Response,
    @Param('orderId') orderIdParam: string,
  ): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const parsed = paramsSchema.safeParse({ orderId: orderIdParam });

    if (!parsed.success) {
      return apiError(res, 400, parsed.error.issues[0]?.message || 'Invalid order id', traceId);
    }

    const { orderId } = parsed.data;

    try {
      const events = await this.prisma.orderEvent.findMany({
        where: { orderId },
        orderBy: { version: 'asc' },
        select: {
          id: true,
          orderId: true,
          eventType: true,
          version: true,
          payload: true,
          metadata: true,
          occurredAt: true,
          createdAt: true,
        },
      });

      if (events.length === 0) {
        return apiError(res, 404, 'Order event history not found', traceId);
      }

      const currentState = foldOrderEvents(events);
      const orderRecord = typeof (this.prisma as { order?: { findUnique?: unknown } }).order?.findUnique === 'function'
        ? await this.prisma.order.findUnique({
            where: { id: orderId },
            select: {
              productType: true,
              creatorPathId: true,
              productTitle: true,
              courseTitle: true,
              refund: {
                select: {
                  id: true,
                  orderId: true,
                  status: true,
                  amount: true,
                  currency: true,
                  reason: true,
                  requestedBy: true,
                  providerReference: true,
                  failureReason: true,
                  attemptCount: true,
                  requestedAt: true,
                  executionPendingAt: true,
                  confirmedAt: true,
                  failedAt: true,
                },
              },
            },
          })
        : null;
      const refunds = orderRecord?.refund
        ? [{
            id: orderRecord.refund.id,
            orderId: orderRecord.refund.orderId,
            status: orderRecord.refund.status,
            amount: Number(orderRecord.refund.amount.toString()),
            currency: orderRecord.refund.currency,
            reason: orderRecord.refund.reason,
            requestedBy: orderRecord.refund.requestedBy,
            providerReference: orderRecord.refund.providerReference,
            failureReason: orderRecord.refund.failureReason,
            attemptCount: orderRecord.refund.attemptCount,
            requestedAt: orderRecord.refund.requestedAt.toISOString(),
            executionPendingAt: orderRecord.refund.executionPendingAt?.toISOString() ?? null,
            confirmedAt: orderRecord.refund.confirmedAt?.toISOString() ?? null,
            failedAt: orderRecord.refund.failedAt?.toISOString() ?? null,
          }]
        : [];
      const response: ApiResponse<{
        orderId: string;
        currentState: {
          status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
          version: number;
          amount: number;
          currency: string;
          userId: string;
          productType: 'COURSE' | 'CREATOR_PATH';
          courseId: string;
          courseTitle: string | null;
          creatorPathId: string | null;
          creatorPathTitle: string | null;
          instructorId: string;
          paidAt: string | null;
          expiresAt: string | null;
          paymentCode: string;
          providerTransactionId: string | null;
          providerResponseCode: string | null;
        };
        refunds: Array<{
          id: string;
          orderId: string;
          status: string;
          amount: number;
          currency: string;
          reason: string;
          requestedBy: string;
          providerReference: string | null;
          failureReason: string | null;
          attemptCount: number;
          requestedAt: string;
          executionPendingAt: string | null;
          confirmedAt: string | null;
          failedAt: string | null;
        }>;
        totalEvents: number;
        events: Array<{
          id: string;
          version: number;
          type: string;
          occurredAt: string;
          createdAt: string;
          payload: unknown;
          metadata: unknown;
        }>;
      }> = {
        success: true,
        code: 200,
        message: 'Order event history',
        data: {
          orderId,
          currentState: {
            status: currentState.status,
            version: currentState.version,
            amount: currentState.amount,
            currency: currentState.currency,
            userId: currentState.userId,
            productType: orderRecord?.productType ?? currentState.productType,
            courseId: currentState.courseId,
            courseTitle: orderRecord?.courseTitle ?? currentState.courseTitle,
            creatorPathId: orderRecord?.creatorPathId ?? currentState.creatorPathId,
            creatorPathTitle: (orderRecord?.productType ?? currentState.productType) === 'CREATOR_PATH'
              ? (orderRecord?.productTitle ?? currentState.creatorPathTitle)
              : null,
            instructorId: currentState.instructorId,
            paidAt: currentState.paidAt?.toISOString() ?? null,
            expiresAt: currentState.expiresAt?.toISOString() ?? null,
            paymentCode: currentState.paymentCode,
            providerTransactionId: currentState.providerTransactionId,
            providerResponseCode: currentState.providerResponseCode,
          },
          refunds,
          totalEvents: events.length,
          events: events.map((event) => ({
            id: event.id,
            version: event.version,
            type: event.eventType,
            occurredAt: event.occurredAt.toISOString(),
            createdAt: event.createdAt.toISOString(),
            payload: event.payload,
            metadata: sanitizeOrderEventMetadata(event.metadata),
          })),
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'ORDER_EVENT_HISTORY_UNAVAILABLE', traceId }, 'Order event history unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }
}
