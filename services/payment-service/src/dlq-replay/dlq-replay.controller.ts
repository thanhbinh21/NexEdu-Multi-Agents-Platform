import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { replayCreatorPathOrderCompletedEvent, replayPaymentOrderCompletedEvent } from '../lib/kafka-consumer.js';
import { requeuePaymentOutbox } from '../lib/outbox.js';

@Controller('internal/dlq')
@UseGuards(InternalGuard)
export class DlqReplayController {
  @Post('replay')
  @InternalScopes('dlq:replay')
  async replay(@Req() request: Request, @Body() body: unknown): Promise<ApiResponse<{ replayed: true } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const replay = body && typeof body === 'object' ? body as { consumerId?: unknown; topic?: unknown; event?: unknown } : {};
    const allowedCourseTopic = replay.topic === 'payment.order.completed';
    const allowedPathTopic = replay.topic === 'payment.creator-path.order.completed.v1';
    if (replay.consumerId !== 'payment-service.earnings-writer' || (!allowedCourseTopic && !allowedPathTopic)) {
      return { success: false, code: 400, message: 'Unsupported Payment Service DLQ owner or topic', data: null, trace_id: traceId };
    }
    try {
      if (allowedPathTopic) await replayCreatorPathOrderCompletedEvent(replay.event);
      else await replayPaymentOrderCompletedEvent(replay.event);
      return { success: true, code: 200, message: 'Payment earning event replayed', data: { replayed: true }, trace_id: traceId };
    } catch {
      return { success: false, code: 500, message: 'Payment Service DLQ replay failed', data: null, trace_id: traceId };
    }
  }

  @Post('outbox/:id/requeue')
  @InternalScopes('dlq:replay')
  async requeueOutbox(@Req() request: Request, @Body() body: unknown): Promise<ApiResponse<{ id: string; status: string; topic: string } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const id = request.params.id;
    const actorId = readHeaderValue(request.headers['x-internal-call']) || 'internal-operator';
    const reason = body && typeof body === 'object' && typeof (body as { reason?: unknown }).reason === 'string'
      ? (body as { reason: string }).reason
      : '';
    try {
      const result = await requeuePaymentOutbox(id, actorId, reason);
      return { success: true, code: 200, message: 'Payment outbox event requeued for guarded retry', data: result, trace_id: traceId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OUTBOX_REQUEUE_FAILED';
      const code = message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      return { success: false, code, message: 'Payment outbox event was not eligible for requeue', data: null, trace_id: traceId };
    }
  }
}
