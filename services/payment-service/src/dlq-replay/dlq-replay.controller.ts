import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard, InternalScopes, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import { TOPICS } from '@lms/kafka-client';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { replayCreatorPathOrderCompletedEvent, replayPaymentOrderCompletedEvent } from '../lib/kafka-consumer.js';
import {
  expectedConsumersForTopic,
  getOutboxDedupeKey,
  getOutboxEventKey,
  isUuid,
  OUTBOX_RECOVERY_REASON_CODES,
  OutboxRecoveryError,
  isTerminalPaymentFailure,
  matchesPaidOrder,
  requeuePaymentOutboxCommand,
  validatePaymentOutboxPayload,
} from '../lib/outbox.js';

const PAYMENT_OUTBOX_STATUSES = ['PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED', 'ALL'] as const;
const ORDER_COMPLETION_TOPICS = new Set<string>([
  TOPICS.PAYMENT_ORDER_COMPLETED,
  TOPICS.CREATOR_PATH_ORDER_COMPLETED,
]);

function mapOutboxErrorCode(lastError: string | null | undefined): string {
  if (!lastError) return 'NONE';
  if (lastError === 'OUTBOX_PUBLISH_FAILED' || lastError === 'MANUAL_REQUEUE') return lastError;
  if (lastError.startsWith('INVALID_EVENT_PAYLOAD')) return 'INVALID_EVENT_PAYLOAD';
  return 'OUTBOX_FAILED';
}

function mapOutboxRow(item: {
  id: string;
  topic: string;
  eventKey?: string | null;
  status: string;
  retryCount: number;
  failureVersion?: number;
  nextAttemptAt: Date;
  lastError: string | null;
  traceId: string | null;
  publishedAt?: Date | null;
  payloadPrunedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}, nowMs = Date.now()) {
  const ageSeconds = Math.max(0, Math.floor((nowMs - item.createdAt.getTime()) / 1_000));
  return {
    id: item.id,
    topic: item.topic,
    eventKey: item.eventKey ?? null,
    status: item.status,
    attemptCount: item.retryCount,
    failureVersion: item.failureVersion ?? 0,
    nextAttemptAt: item.nextAttemptAt,
    isTerminal: isTerminalPaymentFailure(item),
    traceId: item.traceId,
    errorCode: mapOutboxErrorCode(item.lastError),
    publishedAt: item.publishedAt ?? null,
    payloadPrunedAt: item.payloadPrunedAt ?? null,
    ageSeconds,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function encodeCursor(item: { updatedAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ updatedAt: item.updatedAt.toISOString(), id: item.id }), 'utf8').toString('base64url');
}

function decodeCursor(raw: string): { updatedAt: Date; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { updatedAt?: unknown; id?: unknown };
    if (typeof parsed.updatedAt !== 'string' || typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    const date = new Date(parsed.updatedAt);
    if (!Number.isFinite(date.getTime())) return null;
    return { updatedAt: date, id: parsed.id.trim() };
  } catch {
    return null;
  }
}

const searchQuerySchema = z.object({
  outboxId: z.string().trim().min(1).max(120).optional(),
  orderId: z.string().trim().min(1).max(120).optional(),
  traceId: z.string().trim().min(1).max(160).optional(),
  status: z.enum(PAYMENT_OUTBOX_STATUSES).optional(),
  topic: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).max(400).optional(),
  asOf: z.string().datetime().optional(),
});

const financeLookupSchema = z.object({
  paymentCode: z.string().trim().min(3).max(120).optional(),
  providerTransactionId: z.string().trim().min(3).max(160).optional(),
}).refine((value) => Boolean(value.paymentCode || value.providerTransactionId), {
  message: 'Cần cung cấp mã đơn thanh toán hoặc mã giao dịch nhà cung cấp.',
});

const adminRequeueSchema = z.object({
  commandId: z.string().uuid(),
  expectedFailureVersion: z.number().int().min(1),
  reasonCode: z.enum(OUTBOX_RECOVERY_REASON_CODES),
  reason: z.string().trim().min(10).max(500),
});

@Controller()
export class DlqReplayController {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureCapability(request: Request, response: Response, capability: 'ops.recovery' | 'finance.reconcile', traceId: string) {
    const actorId = (response.locals?.userId as string) || readHeaderValue(request.headers['x-user-id']);
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability, traceId });
    if (!cap.allowed) {
      response.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
      return null;
    }
    return actorId;
  }

  @Get('api/admin/payment-outbox')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async listFailedPaymentOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureCapability(request, response, 'ops.recovery', traceId))) return response;
    try {
      const items = await this.prisma.outboxEvent.findMany({
        where: { status: 'FAILED' },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: 100,
        select: {
          id: true, topic: true, eventKey: true, status: true, retryCount: true,
          failureVersion: true, nextAttemptAt: true, lastError: true, traceId: true,
          publishedAt: true, payloadPrunedAt: true, createdAt: true, updatedAt: true,
        },
      });
      const nowMs = Date.now();
      const data = items.map((item) => mapOutboxRow(item, nowMs));
      return response.status(200).json({ success: true, code: 200, message: 'Đã tải các sự kiện Payment cần xử lý.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tải được sự kiện Payment cần xử lý. Hãy thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Get('api/admin/payment-outbox/search')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async searchPaymentOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureCapability(request, response, 'ops.recovery', traceId))) return response;
    const parsed = searchQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return response.status(400).json({ success: false, code: 400, message: 'Bộ lọc tìm kiếm Payment Outbox chưa hợp lệ.', data: null, trace_id: traceId });
    }
    const { outboxId, orderId, traceId: traceFilter, status, topic, limit, cursor: cursorRaw, asOf: asOfRaw } = parsed.data;
    const cursor = cursorRaw ? decodeCursor(cursorRaw) : null;
    if (cursorRaw && !cursor) {
      return response.status(400).json({ success: false, code: 400, message: 'Con trỏ phân trang không hợp lệ. Hãy tải lại danh sách.', data: null, trace_id: traceId });
    }
    const asOfDate = asOfRaw ? new Date(asOfRaw) : new Date();
    const baseConditions: Record<string, unknown>[] = [{ updatedAt: { lte: asOfDate } }];
    if (outboxId) baseConditions.push({ id: outboxId });
    if (orderId) baseConditions.push({ eventKey: orderId });
    if (traceFilter) baseConditions.push({ traceId: traceFilter });
    if (status && status !== 'ALL') baseConditions.push({ status });
    if (topic) baseConditions.push({ topic });
    const baseWhere = { AND: baseConditions };
    const pageWhere = cursor
      ? {
          AND: [
            ...baseConditions,
            {
              OR: [
                { updatedAt: { lt: cursor.updatedAt } },
                { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
              ],
            },
          ],
        }
      : baseWhere;

    try {
      const [rows, total] = await Promise.all([
        this.prisma.outboxEvent.findMany({
          where: pageWhere,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          select: {
            id: true, topic: true, eventKey: true, status: true, retryCount: true,
            failureVersion: true, nextAttemptAt: true, lastError: true, traceId: true,
            publishedAt: true, payloadPrunedAt: true, createdAt: true, updatedAt: true,
          },
        }),
        this.prisma.outboxEvent.count({ where: baseWhere }),
      ]);
      const hasMore = rows.length > limit;
      const sliced = rows.slice(0, limit);
      const last = sliced.at(-1);
      const nowMs = Date.now();
      return response.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách Payment Outbox.',
        data: {
          asOf: asOfDate.toISOString(),
          total,
          hasMore,
          nextCursor: hasMore && last ? encodeCursor(last) : null,
          items: sliced.map((item) => mapOutboxRow(item, nowMs)),
        },
        trace_id: traceId,
      });
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tra cứu được Payment Outbox. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Post('api/admin/payment-outbox/lookup')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async financeLookupPaymentOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureCapability(request, response, 'finance.reconcile', traceId))) return response;
    const parsed = financeLookupSchema.safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({ success: false, code: 400, message: 'Nhập mã đơn thanh toán hoặc mã giao dịch cần tra cứu.', data: null, trace_id: traceId });
    }
    const { paymentCode, providerTransactionId } = parsed.data;
    try {
      const orderIds = new Set<string>();
      const orders = await this.prisma.order.findMany({
        where: {
          OR: [
            ...(paymentCode ? [{ paymentCode }] : []),
            ...(providerTransactionId ? [{ providerTransactionId }] : []),
          ],
        },
        take: 10,
        select: { id: true, productType: true, status: true },
      });
      for (const order of orders) orderIds.add(order.id);
      if (providerTransactionId && typeof this.prisma.paymentProviderTransaction?.findMany === 'function') {
        const receipts = await this.prisma.paymentProviderTransaction.findMany({
          where: { providerTransactionId },
          take: 10,
          select: { orderId: true },
        });
        for (const r of receipts) orderIds.add(r.orderId);
      }
      const idList = [...orderIds];
      const allOrders = idList.length > 0
        ? await this.prisma.order.findMany({
            where: { id: { in: idList } },
            select: { id: true, productType: true, status: true },
          })
        : [];
      const outboxRows = idList.length > 0
        ? await this.prisma.outboxEvent.findMany({
            where: { eventKey: { in: idList } },
            select: { id: true, eventKey: true, topic: true, status: true },
          })
        : [];
      const outboxByOrder = new Map<string, Array<{ id: string; topic: string; status: string }>>();
      for (const row of outboxRows) {
        if (!row.eventKey) continue;
        const list = outboxByOrder.get(row.eventKey) ?? [];
        list.push({ id: row.id, topic: row.topic, status: row.status });
        outboxByOrder.set(row.eventKey, list);
      }
      return response.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tra cứu liên kết nội bộ.',
        data: {
          matches: allOrders.map((order) => ({
            orderId: order.id,
            productType: order.productType,
            orderStatus: order.status,
            outboxEvents: outboxByOrder.get(order.id) ?? [],
          })),
        },
        trace_id: traceId,
      });
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tra cứu được mã tham chiếu tài chính. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Get('api/admin/payment-outbox/commands/:commandId')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async getRecoveryCommandReceipt(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = await this.ensureCapability(request, response, 'ops.recovery', traceId);
    if (!actorId) return response;
    const commandId = String(request.params.commandId || '').trim();
    if (!isUuid(commandId)) {
      return response.status(400).json({ success: false, code: 400, message: 'Mã lệnh không hợp lệ.', data: null, trace_id: traceId });
    }
    try {
      const receipt = await this.prisma.outboxRecoveryCommand.findUnique({ where: { commandId } });
      if (!receipt || receipt.actorId !== actorId) {
        return response.status(404).json({ success: false, code: 404, message: 'Chưa tìm thấy biên nhận lệnh này.', data: null, trace_id: traceId });
      }
      return response.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải biên nhận lệnh khôi phục.',
        data: {
          commandId: receipt.commandId,
          outboxId: receipt.outboxId,
          topic: receipt.topic,
          actorId: receipt.actorId,
          actorRole: receipt.actorRole,
          expectedFailureVersion: receipt.expectedFailureVersion,
          resultingFailureVersion: receipt.resultingFailureVersion,
          reasonCode: receipt.reasonCode,
          outcome: receipt.outcome,
          previousStatus: receipt.previousStatus,
          resultingStatus: receipt.resultingStatus,
          auditDelivered: receipt.auditDelivered,
          traceId: receipt.traceId,
          createdAt: receipt.createdAt,
        },
        trace_id: traceId,
      });
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tải được biên nhận lệnh. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Get('api/admin/payment-outbox/:id/detail')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async getPaymentOutboxDetail(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureCapability(request, response, 'ops.recovery', traceId))) return response;
    const id = String(request.params.id || '').trim();
    if (!id) {
      return response.status(400).json({ success: false, code: 400, message: 'Thiếu mã sự kiện Payment Outbox.', data: null, trace_id: traceId });
    }
    try {
      const event = await this.prisma.outboxEvent.findUnique({ where: { id } });
      if (!event) {
        return response.status(404).json({ success: false, code: 404, message: 'Không tìm thấy sự kiện Payment Outbox.', data: null, trace_id: traceId });
      }
      const parsed = validatePaymentOutboxPayload(event.topic, event.payload);
      const dataObj = parsed.success ? parsed.data as unknown as Record<string, unknown> : null;
      const expectedEventKey = dataObj ? getOutboxEventKey(event.topic, dataObj) : null;
      const expectedDedupeKey = dataObj ? getOutboxDedupeKey(event.topic, dataObj) : null;
      const payloadValid = parsed.success && event.payloadPrunedAt === null;
      const identityValid = Boolean(payloadValid && isUuid(event.id) && event.eventKey === expectedEventKey && event.dedupeKey === expectedDedupeKey);

      const isOrderTopic = ORDER_COMPLETION_TOPICS.has(event.topic);
      const orderId = isOrderTopic ? (event.eventKey ?? expectedEventKey) : null;
      const earningId = event.topic === TOPICS.PAYMENT_EARNING_AVAILABLE ? (event.eventKey ?? expectedEventKey) : null;
      const payoutId = (event.topic === TOPICS.PAYOUT_REQUESTED || event.topic === TOPICS.PAYOUT_STATUS_CHANGED) ? (event.eventKey ?? expectedEventKey) : null;

      const [order, receiptCount, pendingReconCount, earning, payout, unknownPayoutAttemptCount, commands] = await Promise.all([
        orderId ? this.prisma.order.findUnique({
          where: { id: orderId },
        }) : Promise.resolve(null),
        orderId && typeof this.prisma.paymentProviderTransaction?.count === 'function'
          ? this.prisma.paymentProviderTransaction.count({ where: { orderId } }) : Promise.resolve(0),
        orderId && typeof this.prisma.paymentReconciliationItem?.count === 'function'
          ? this.prisma.paymentReconciliationItem.count({ where: { orderId, status: 'PENDING' } }) : Promise.resolve(0),
        earningId ? this.prisma.instructorEarning.findUnique({
          where: { id: earningId },
          select: { id: true, orderId: true, status: true, netAmount: true, createdAt: true },
        }) : orderId ? this.prisma.instructorEarning.findUnique({
          where: { orderId },
          select: { id: true, orderId: true, status: true, netAmount: true, createdAt: true },
        }) : Promise.resolve(null),
        payoutId ? this.prisma.payout.findUnique({
          where: { id: payoutId },
          select: { id: true, status: true, amount: true, attemptCount: true, settledAt: true, updatedAt: true },
        }) : Promise.resolve(null),
        payoutId && typeof this.prisma.payoutAttempt?.count === 'function'
          ? this.prisma.payoutAttempt.count({ where: { payoutId, status: 'UNKNOWN' } }) : Promise.resolve(0),
        typeof this.prisma.outboxRecoveryCommand?.findMany === 'function'
          ? this.prisma.outboxRecoveryCommand.findMany({
              where: { outboxId: event.id },
              orderBy: { createdAt: 'desc' },
              take: 20,
              select: {
                commandId: true, actorId: true, actorRole: true, expectedFailureVersion: true,
                resultingFailureVersion: true, reasonCode: true, outcome: true,
                previousStatus: true, resultingStatus: true, auditDelivered: true, traceId: true, createdAt: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const hasProviderReceipt = Boolean(order?.providerTransactionId && receiptCount > 0
        && await this.prisma.paymentProviderTransaction.count({ where: {
          orderId: order.id, provider: 'sepay', providerTransactionId: order.providerTransactionId, amount: order.amount,
        } }) === 1);
      let ineligibleReasonCode: string | null = null;
      if (!isTerminalPaymentFailure(event) || event.failureVersion < 1) ineligibleReasonCode = 'OUTBOX_NOT_FAILED';
      else if (event.payloadPrunedAt !== null) ineligibleReasonCode = 'OUTBOX_PAYLOAD_PRUNED';
      else if (!payloadValid) ineligibleReasonCode = 'OUTBOX_PAYLOAD_INVALID';
      else if (!identityValid) ineligibleReasonCode = 'OUTBOX_IDENTITY_MISMATCH';
      else if (isOrderTopic && (!order || !dataObj || !hasProviderReceipt
        || !(await matchesPaidOrder(this.prisma, order, event.topic, dataObj)))) ineligibleReasonCode = 'OUTBOX_DOMAIN_PRECONDITION_FAILED';
      else if (isOrderTopic && pendingReconCount > 0) ineligibleReasonCode = 'PENDING_RECONCILIATION_CONFLICT';
      else if (earningId && !earning) ineligibleReasonCode = 'OUTBOX_DOMAIN_PRECONDITION_FAILED';
      else if (payoutId && !payout) ineligibleReasonCode = 'OUTBOX_DOMAIN_PRECONDITION_FAILED';
      else if (payoutId && unknownPayoutAttemptCount > 0) ineligibleReasonCode = 'PAYOUT_UNKNOWN_ATTEMPT_BLOCKED';

      const observedAt = new Date().toISOString();
      return response.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải chi tiết ca Payment Outbox.',
        data: {
          observedAt,
          outbox: {
            ...mapOutboxRow(event),
            payloadValid,
            identityValid,
            eligibleForRequeue: ineligibleReasonCode === null,
            ineligibleReasonCode,
            expectedConsumers: expectedConsumersForTopic(event.topic),
          },
          order: order ? {
            id: order.id,
            productType: order.productType,
            status: order.status,
            amountVnd: Math.round(Number(order.amount)),
            currency: order.currency,
            hasProviderReceipt,
            receiptCount,
            pendingReconciliationCount: pendingReconCount,
            paidAt: order.paidAt?.toISOString() ?? null,
            createdAt: order.createdAt.toISOString(),
            updatedAt: order.updatedAt.toISOString(),
          } : null,
          earning: earning ? {
            id: earning.id,
            orderId: earning.orderId,
            status: earning.status,
            netAmountVnd: Math.round(Number(earning.netAmount)),
            createdAt: earning.createdAt.toISOString(),
          } : null,
          payout: payout ? {
            id: payout.id,
            status: payout.status,
            amountVnd: Math.round(Number(payout.amount)),
            attemptCount: payout.attemptCount,
            unknownAttemptCount: unknownPayoutAttemptCount,
            settledAt: payout.settledAt?.toISOString() ?? null,
            updatedAt: payout.updatedAt.toISOString(),
          } : null,
          recoveryCommands: commands,
        },
        trace_id: traceId,
      });
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tải được chi tiết Payment Outbox. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Post('api/admin/payment-outbox/:id/requeue')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async adminRequeueOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = await this.ensureCapability(request, response, 'ops.recovery', traceId);
    if (!actorId) return response;
    const parsed = adminRequeueSchema.safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({
        success: false,
        code: 400,
        message: 'Thiếu thông tin lệnh khôi phục hợp lệ (mã lệnh, phiên bản lỗi, mã lý do và lý do 10–500 ký tự). Hãy tải lại trang rồi thử lại.',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
    const id = request.params.id;
    try {
      const result = await requeuePaymentOutboxCommand(this.prisma, {
        outboxId: id,
        actorId,
        actorRole: 'ADMIN',
        commandId: parsed.data.commandId,
        expectedFailureVersion: parsed.data.expectedFailureVersion,
        reasonCode: parsed.data.reasonCode,
        reason: parsed.data.reason,
        traceId,
      });
      return response.status(200).json({
        success: true,
        code: 200,
        message: result.duplicate
          ? 'Lệnh này đã được chấp nhận trước đó. Trả lại biên nhận gốc.'
          : 'Đã chấp nhận lệnh đưa sự kiện trở lại hàng đợi xử lý.',
        data: {
          id: result.id,
          status: result.status,
          topic: result.topic,
          failureVersion: result.failureVersion,
          duplicate: result.duplicate,
          receipt: {
            commandId: result.receipt.commandId,
            outboxId: result.receipt.outboxId,
            expectedFailureVersion: result.receipt.expectedFailureVersion,
            resultingFailureVersion: result.receipt.resultingFailureVersion,
            reasonCode: result.receipt.reasonCode,
            outcome: result.receipt.outcome,
            previousStatus: result.receipt.previousStatus,
            resultingStatus: result.receipt.resultingStatus,
            auditDelivered: result.receipt.auditDelivered,
            createdAt: result.receipt.createdAt,
          },
        },
        trace_id: traceId,
      } satisfies ApiResponse<unknown>);
    } catch (error) {
      if (error instanceof OutboxRecoveryError) {
        return response.status(error.statusCode).json({
          success: false,
          code: error.statusCode,
          message: error.message,
          data: { errorCode: error.code },
          trace_id: traceId,
        });
      }
      const code = error instanceof Error && error.message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      return response.status(code).json({
        success: false,
        code,
        message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái và thử lại.',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Post('internal/dlq/replay')
  @UseGuards(InternalGuard)
  @InternalScopes('dlq:replay')
  async replay(@Req() request: Request, @Body() body: unknown): Promise<ApiResponse<{ replayed: true } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const replay = body && typeof body === 'object' ? body as { consumerId?: unknown; topic?: unknown; event?: unknown } : {};
    const allowedCourseTopic = replay.topic === 'payment.order.completed';
    const allowedPathTopic = replay.topic === 'payment.creator-path.order.completed.v1';
    if (replay.consumerId !== 'payment-service.earnings-writer' || (!allowedCourseTopic && !allowedPathTopic)) {
      return { success: false, code: 400, message: 'Sự kiện này không thuộc phạm vi xử lý tại đây.', data: null, trace_id: traceId };
    }
    try {
      if (allowedPathTopic) await replayCreatorPathOrderCompletedEvent(this.prisma, replay.event);
      else await replayPaymentOrderCompletedEvent(this.prisma, replay.event);
      return { success: true, code: 200, message: 'Đã đưa sự kiện trở lại xử lý.', data: { replayed: true }, trace_id: traceId };
    } catch {
      return { success: false, code: 500, message: 'Chưa khôi phục được sự kiện. Hãy kiểm tra trạng thái rồi thử lại.', data: null, trace_id: traceId };
    }
  }

  @Post('internal/dlq/outbox/:id/requeue')
  @UseGuards(InternalGuard)
  @InternalScopes('dlq:replay')
  async requeueOutbox(@Req() request: Request, @Body() body: unknown): Promise<ApiResponse<{ id: string; status: string; topic: string } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const id = request.params.id;
    const actorId = readHeaderValue(request.headers['x-internal-call']) || 'internal-operator';
    const parsed = adminRequeueSchema.safeParse(body);
    if (!isUuid(id) || !parsed.success) {
      return { success: false, code: 400, message: 'Cần mã lệnh, phiên bản lỗi và lý do hợp lệ.', data: null, trace_id: traceId };
    }
    try {
      const { id: outboxId, status, topic } = await requeuePaymentOutboxCommand(this.prisma, {
        ...parsed.data, outboxId: id, actorId, actorRole: 'INTERNAL', traceId,
      });
      const result = { id: outboxId, status, topic };
      return { success: true, code: 200, message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.', data: result, trace_id: traceId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OUTBOX_REQUEUE_FAILED';
      const code = error instanceof OutboxRecoveryError ? error.statusCode : message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      return { success: false, code, message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái và thử lại.', data: null, trace_id: traceId };
    }
  }
}
