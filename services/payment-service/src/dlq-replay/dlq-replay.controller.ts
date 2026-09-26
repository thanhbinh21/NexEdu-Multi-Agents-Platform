import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { replayPaymentOrderCompletedEvent } from '../lib/kafka-consumer.js';

@Controller('internal/dlq')
@UseGuards(InternalGuard)
export class DlqReplayController {
  @Post('replay')
  async replay(@Req() request: Request, @Body() body: unknown): Promise<ApiResponse<{ replayed: true } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const replay = body && typeof body === 'object' ? body as { consumerId?: unknown; topic?: unknown; event?: unknown } : {};
    if (replay.consumerId !== 'payment-service.earnings-writer' || replay.topic !== 'payment.order.completed') {
      return { success: false, code: 400, message: 'Unsupported Payment Service DLQ owner or topic', data: null, trace_id: traceId };
    }
    try {
      await replayPaymentOrderCompletedEvent(replay.event);
      return { success: true, code: 200, message: 'Payment earning event replayed', data: { replayed: true }, trace_id: traceId };
    } catch {
      return { success: false, code: 500, message: 'Payment Service DLQ replay failed', data: null, trace_id: traceId };
    }
  }
}
