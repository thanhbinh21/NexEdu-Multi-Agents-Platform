import { Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { TOPICS, KafkaEventEnvelopeSchema, type KafkaEventEnvelope, type PaymentOrderCompletedEvent, type PaymentOrderRefundedEvent } from '@lms/kafka-client';
import {
  handlePaymentOrderCompletedEvent,
  handlePaymentOrderRefundedEvent,
  InvalidPaymentOrderCompletedEventError,
  InvalidPaymentOrderRefundedEventError,
} from '../lib/kafka-consumer.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../common/http.js';

type ManualRetryResult = {
  failedEvent: any;
  result: unknown;
};

class ConsumerOwnerReplayError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

function remoteOwnerUrl(consumerId: string, topic: string): string | null {
  if (consumerId === 'course-service.enrollment-count' && topic === TOPICS.ENROLLMENT_CREATED) {
    return (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
  }
  if (consumerId === 'payment-service.earnings-writer' && topic === TOPICS.PAYMENT_ORDER_COMPLETED) {
    return (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');
  }
  if (consumerId === 'notification-service.events.v1' && [
    TOPICS.PAYMENT_ORDER_COMPLETED,
    TOPICS.ENROLLMENT_CREATED,
    TOPICS.COMPLETION_DECIDED,
    TOPICS.CERTIFICATE_ISSUED,
    TOPICS.QA_QUESTION_CREATED,
    TOPICS.QA_ANSWER_CREATED,
  ].includes(topic as never)) {
    return (process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
  }
  return null;
}

async function replayAtConsumerOwner(url: string, event: { consumerId: string; topic: string; payload: unknown; traceId: string }): Promise<unknown> {
  let response: globalThis.Response;
  try {
    response = await fetch(`${url}/internal/dlq/replay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-call': 'learning-service',
        'x-internal-secret': process.env.INTERNAL_SERVICE_SECRET || '',
        'x-trace-id': event.traceId,
      },
      body: JSON.stringify({ consumerId: event.consumerId, topic: event.topic, event: event.payload }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ConsumerOwnerReplayError(503, `Consumer owner unavailable for ${event.consumerId}`);
  }

  let body: unknown;
  try { body = await response.json(); } catch { body = null; }
  const ownerResponse = isRecord(body) ? body : null;
  const ownerCode = ownerResponse && typeof ownerResponse.code === 'number' && Number.isInteger(ownerResponse.code)
    ? ownerResponse.code
    : null;
  const ownerSucceeded = ownerResponse?.success === true && ownerCode !== null && ownerCode >= 200 && ownerCode < 400;
  if (!response.ok || !ownerSucceeded) {
    const statusCode = !response.ok
      ? response.status
      : ownerCode !== null && ownerCode >= 400
        ? ownerCode
        : 502;
    const message = ownerResponse && typeof ownerResponse.message === 'string'
      ? ownerResponse.message
      : `Consumer owner rejected replay with ${response.status}`;
    throw new ConsumerOwnerReplayError(statusCode, message);
  }
  return ownerResponse.data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseEnvelope<T>(payload: unknown, InvalidEvent: new () => Error = InvalidPaymentOrderCompletedEventError): KafkaEventEnvelope<T> {
  const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const envelope = KafkaEventEnvelopeSchema.safeParse(parsed);
  if (!envelope.success || !isRecord(envelope.data.data)) {
    throw new InvalidEvent();
  }
  return envelope.data as KafkaEventEnvelope<T>;
}

@Controller('api/admin/dlq')
@Roles('admin')
@UseGuards(AuthGuard, RoleGuard)
export class DlqController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stats')
  async getFailedEventStats(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const [byStatus, byTopic] = await Promise.all([
        this.prisma.failedEvent.groupBy({ by: ['status'], _count: { id: true } }),
        this.prisma.failedEvent.groupBy({ by: ['topic'], _count: { id: true } }),
      ]);

      const statusMap: Record<string, number> = {};
      for (const g of byStatus) statusMap[g.status] = g._count.id;

      const topicMap: Record<string, number> = {};
      for (const g of byTopic) topicMap[g.topic] = g._count.id;

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { byStatus: statusMap, byTopic: topicMap },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, traceId }, 'getFailedEventStats failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal server error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get()
  async listFailedEvents(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const skip = (page - 1) * limit;

      const status = req.query.status as string | undefined;
      const topic = req.query.topic as string | undefined;

      const where: Record<string, unknown> = {};
      if (status && ['PENDING', 'RETRIED', 'RESOLVED', 'IGNORED'].includes(status)) {
        where.status = status;
      }
      if (topic) where.topic = topic;

      const [events, total] = await Promise.all([
        this.prisma.failedEvent.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
        this.prisma.failedEvent.count({ where }),
      ]);

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Failed events fetched',
        data: {
          events,
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, traceId }, 'listFailedEvents failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal server error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get(':id')
  async getFailedEvent(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { id } = req.params;

    try {
      const event = await this.prisma.failedEvent.findUnique({ where: { id } });
      if (!event) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Failed event not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<typeof event> = {
        success: true,
        code: 200,
        message: 'OK',
        data: event,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id, traceId }, 'getFailedEvent failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal server error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post(':id/retry')
  async retryFailedEvent(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { id } = req.params;

    try {
      const event = await this.prisma.failedEvent.findUnique({ where: { id } });
      if (!event) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Failed event not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const learningOwner = event.consumerId === 'learning-service.enrollment-creator'
        && [TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.PAYMENT_ORDER_REFUNDED].includes(event.topic as never);
      const ownerUrl = remoteOwnerUrl(event.consumerId, event.topic);
      if (!learningOwner && !ownerUrl) {
        const response: ApiResponse<null> = {
          success: false, code: 409, message: `No registered consumer owner can replay ${event.topic} for ${event.consumerId}`,
          data: null, trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      const claimed = await this.prisma.failedEvent.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'RETRIED' },
      });
      if (claimed.count !== 1) {
        const response: ApiResponse<null> = {
          success: false, code: 409, message: 'Failed event is no longer pending retry',
          data: null, trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      let result: ManualRetryResult['result'];
      try {
        if (ownerUrl) {
          logger.info({ eventId: id, consumerId: event.consumerId, topic: event.topic, traceId }, 'Admin replay dispatched to original consumer owner');
          result = await replayAtConsumerOwner(ownerUrl, { consumerId: event.consumerId, topic: event.topic, payload: event.payload, traceId });
        } else if (event.topic === TOPICS.PAYMENT_ORDER_COMPLETED) {
          logger.info({ eventId: id, consumerId: event.consumerId, topic: event.topic, traceId }, 'Admin retry handling payment.order.completed');
          const envelope = parseEnvelope<PaymentOrderCompletedEvent>(event.payload);
          if (envelope.event_type !== event.topic) throw new InvalidPaymentOrderCompletedEventError();
          result = await handlePaymentOrderCompletedEvent(envelope);
        } else {
          logger.info({ eventId: id, consumerId: event.consumerId, topic: event.topic, traceId }, 'Admin retry handling payment.order.refunded');
          const envelope = parseEnvelope<PaymentOrderRefundedEvent>(event.payload, InvalidPaymentOrderRefundedEventError);
          if (envelope.event_type !== event.topic) throw new InvalidPaymentOrderRefundedEventError();
          result = await handlePaymentOrderRefundedEvent(envelope);
        }
      } catch (error) {
        await this.prisma.failedEvent.updateMany({ where: { id, status: 'RETRIED' }, data: { status: 'PENDING' } });
        throw error;
      }

      const updated = await this.prisma.failedEvent.update({
        where: { id },
        data: {
          retryCount: { increment: 1 },
          retriedAt: new Date(),
        },
      });

      logger.info({ eventId: id, topic: event.topic, traceId, result }, 'Admin retried failed event');
      logger.info({ eventId: id, topic: event.topic, traceId, result }, 'Admin failed event retry succeeded');

      const response: ApiResponse<ManualRetryResult> = {
        success: true,
        code: 200,
        message: 'Failed event retried successfully',
        data: { failedEvent: updated, result },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id, traceId }, 'Admin failed event retry failed');
      if (err instanceof InvalidPaymentOrderCompletedEventError || err instanceof InvalidPaymentOrderRefundedEventError || err instanceof SyntaxError) {
        const message = err instanceof InvalidPaymentOrderRefundedEventError
          ? 'Invalid payment.order.refunded.v1 payload'
          : 'Invalid payment.order.completed payload';
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message,
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }
      if (err instanceof ConsumerOwnerReplayError) {
        const response: ApiResponse<null> = { success: false, code: err.statusCode, message: err.message, data: null, trace_id: traceId };
        return res.status(err.statusCode).json(response);
      }
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Failed event retry handling failed',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Patch(':id/resolve')
  async resolveFailedEvent(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { id } = req.params;
    const { status } = (req.body ?? {}) as { status?: string };

    if (!status || !['RESOLVED', 'IGNORED'].includes(status)) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Invalid status. Must be RESOLVED or IGNORED',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const changed = await this.prisma.failedEvent.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: status as 'RESOLVED' | 'IGNORED' },
      });
      if (changed.count !== 1) {
        const conflict: ApiResponse<null> = { success: false, code: 409, message: 'Only pending failed events can be resolved', data: null, trace_id: traceId };
        return res.status(409).json(conflict);
      }
      const updated = await this.prisma.failedEvent.findUniqueOrThrow({ where: { id } });

      logger.info({ eventId: id, status, traceId }, 'Admin resolved failed event');

      const response: ApiResponse<typeof updated> = {
        success: true,
        code: 200,
        message: `Failed event marked as ${status}`,
        data: updated,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id, traceId }, 'resolveFailedEvent failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal server error',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }
}
