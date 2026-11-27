import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard, InternalScopes, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { writeAuditLog } from '../lib/audit.js';
import { replayCreatorPathOrderCompletedEvent, replayPaymentOrderCompletedEvent } from '../lib/kafka-consumer.js';
import { requeuePaymentOutbox } from '../lib/outbox.js';

@Controller()
export class DlqReplayController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('api/admin/payment-outbox')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async listFailedPaymentOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = (response.locals?.userId as string) || readHeaderValue(request.headers['x-user-id']);
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!cap.allowed) return response.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    try {
      const items = await this.prisma.outboxEvent.findMany({
        where: { status: 'FAILED' },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        select: { id: true, topic: true, status: true, retryCount: true, nextAttemptAt: true, lastError: true, traceId: true, createdAt: true, updatedAt: true },
      });
      const data = items.map((item) => ({
        id: item.id,
        topic: item.topic,
        status: item.status,
        attemptCount: item.retryCount,
        nextAttemptAt: item.nextAttemptAt,
        traceId: item.traceId,
        errorCode: item.lastError === 'OUTBOX_PUBLISH_FAILED'
          ? 'OUTBOX_PUBLISH_FAILED'
          : item.lastError?.startsWith('INVALID_EVENT_PAYLOAD')
            ? 'INVALID_EVENT_PAYLOAD'
            : 'OUTBOX_FAILED',
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }));
      return response.status(200).json({ success: true, code: 200, message: 'Đã tải các sự kiện Payment cần xử lý.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch {
      return response.status(500).json({ success: false, code: 500, message: 'Chưa tải được sự kiện Payment cần xử lý. Hãy thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/payment-outbox/:id/requeue')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async adminRequeueOutbox(@Req() request: Request, @Res() response: Response) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = (response.locals?.userId as string) || readHeaderValue(request.headers['x-user-id']);
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!cap.allowed) return response.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    const parsed = z.object({ reason: z.string().trim().min(10).max(500) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ success: false, code: 400, message: 'Nhập lý do khôi phục từ 10 đến 500 ký tự.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    const id = request.params.id;
    try {
      const result = await requeuePaymentOutbox(this.prisma, id, actorId, parsed.data.reason);
      await writeAuditLog({ actorId, actorRole: 'ADMIN', action: 'PAYMENT_OUTBOX_REQUEUED', resourceType: 'PAYMENT_OUTBOX', resourceId: result.id, targetLabel: result.topic, payload: { reasonProvided: true }, traceId });
      return response.status(200).json({ success: true, code: 200, message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.', data: result, trace_id: traceId } satisfies ApiResponse<typeof result>);
    } catch (error) {
      const code = error instanceof Error && error.message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      return response.status(code).json({ success: false, code, message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái và thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
    const reason = body && typeof body === 'object' && typeof (body as { reason?: unknown }).reason === 'string'
      ? (body as { reason: string }).reason
      : '';
    try {
      const result = await requeuePaymentOutbox(this.prisma, id, actorId, reason);
      return { success: true, code: 200, message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.', data: result, trace_id: traceId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OUTBOX_REQUEUE_FAILED';
      const code = message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      return { success: false, code, message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái và thử lại.', data: null, trace_id: traceId };
    }
  }
}
