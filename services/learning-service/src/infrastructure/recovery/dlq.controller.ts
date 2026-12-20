import { fetchWithTimeout } from '../clients/http.js';
import { Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import type { Prisma } from '../../generated/prisma/index.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  TOPICS,
  KafkaEventEnvelopeSchema,
  CreatorPathOrderCompletedSchema,
  type CreatorPathOrderCompletedEvent,
  type KafkaEventEnvelope,
  type PaymentOrderCompletedEvent,
} from '@lms/kafka-client';
import {
  handleCreatorPathOrderCompletedEvent,
  handlePaymentOrderCompletedEvent,
  InvalidPaymentOrderCompletedEventError,
} from '../messaging/kafka-consumer.js';
import { AuthGuard, hashEvidence, internalHeaders, RoleGuard, Roles, verifyAdminCapability } from '@lms/nestjs-common';
import { type Request, createResponseAdapter } from '../../common/http.js';
import { requeueLearningOutbox } from '../messaging/outbox.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';

type ManualRetryResult = {
  failedEvent: ReturnType<typeof mapFailedEvent>;
  result: unknown;
  verification: { verified: boolean; reason?: string; checks?: Record<string, unknown> };
};

const DLQ_ERROR_CODES = new Set([
  'INVALID_EVENT_JSON', 'INVALID_EVENT_ENVELOPE', 'INVALID_EVENT_PAYLOAD',
  'HANDLER_FAILED', 'OWNER_REPLAY_FAILED', 'OWNER_REPLAY_UNAVAILABLE',
  'REPLAY_POSTCONDITION_FAILED', 'KAFKA_EVENT_MOVED_TO_DLQ', 'UNKNOWN',
]);

const SENSITIVE_DLQ_KEY_RE = /(password|token|secret|authorization|cookie|bankaccount|bank_account|iban|routingnumber)/i;

function redactDlqData(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactDlqData);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_DLQ_KEY_RE.test(k) ? '[REDACTED]' : redactDlqData(v);
    }
    return out;
  }
  return value;
}

function classifyDlqErrorCode(errorMessage?: string | null, lastFailureReason?: string | null): string {
  const msg = String(errorMessage ?? '').trim();
  const reason = String(lastFailureReason ?? '').trim();
  if (DLQ_ERROR_CODES.has(msg)) return msg;
  if (/UNKNOWN/i.test(msg) || /UNKNOWN/i.test(reason)) return 'UNKNOWN';
  return 'HANDLER_FAILED';
}

function mapFailedEvent(event: {
  id: string; topic: string; consumerId: string; eventId: string; traceId: string | null;
  retryCount: number; status: string; errorMessage: string; lastFailureReason?: string | null;
  createdAt: Date; claimedAt?: Date | null; retriedAt?: Date | null;
}) {
  return {
    id: event.id,
    topic: event.topic,
    consumerId: event.consumerId,
    eventId: event.eventId,
    traceId: event.traceId,
    retryCount: event.retryCount,
    status: event.status,
    errorCode: classifyDlqErrorCode(event.errorMessage, event.lastFailureReason),
    createdAt: event.createdAt,
    ...(event.claimedAt !== undefined ? { claimedAt: event.claimedAt } : {}),
    ...(event.retriedAt !== undefined ? { retriedAt: event.retriedAt } : {}),
  };
}

function outboxErrorCode(value: string | null): string {
  if (value === 'OUTBOX_PUBLISH_FAILED' || value === 'INVALID_EVENT_PAYLOAD' || value === 'MANUAL_REQUEUE') return value;
  return 'OUTBOX_FAILED';
}

class ConsumerOwnerReplayError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

class InvalidCreatorPathOrderCompletedEventError extends Error {}

function remoteOwnerUrl(consumerId: string, topic: string): string | null {
  if (consumerId === 'course-service.enrollment-count' && topic === TOPICS.ENROLLMENT_CREATED) {
    return (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
  }
  if (consumerId === 'payment-service.earnings-writer' && [TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.CREATOR_PATH_ORDER_COMPLETED].includes(topic as never)) {
    return (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');
  }
  if (consumerId === 'notification-service.events.v1' && [
    TOPICS.PAYMENT_ORDER_COMPLETED,
    TOPICS.CREATOR_PATH_ORDER_COMPLETED,
    TOPICS.ENROLLMENT_CREATED,
    TOPICS.PATH_ENROLLED,
    TOPICS.COMPLETION_DECIDED,
    TOPICS.CERTIFICATE_ISSUED,
    TOPICS.QA_QUESTION_CREATED,
    TOPICS.QA_ANSWER_CREATED,
    TOPICS.QA_FOLLOW_UP_CREATED,
    TOPICS.PAYMENT_EARNING_AVAILABLE,
    TOPICS.PAYOUT_REQUESTED,
    TOPICS.PAYOUT_STATUS_CHANGED,
  ].includes(topic as never)) {
    return (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');
  }
  return null;
}

async function replayAtConsumerOwner(url: string, event: { consumerId: string; topic: string; payload: unknown; traceId: string }): Promise<unknown> {
  let response: globalThis.Response;
  try {
    response = await fetchWithTimeout(`${url}/internal/${event.consumerId === 'notification-service.events.v1' ? 'notification/' : ''}dlq/replay`, {
      method: 'POST',
      headers: {
        ...internalHeaders('learning-service', event.traceId),
        'Content-Type': 'application/json',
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
@UseGuards(AuthGuard, RoleGuard, ActiveAccountGuard)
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
        data: {
          pendingCount: (statusMap.PENDING ?? 0) + (statusMap.FAILED_AGAIN ?? 0),
          byStatus: statusMap,
          byTopic: topicMap,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'ADMIN_DLQ_STATS_FAILED', traceId }, 'Admin failed event statistics could not be loaded');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Chưa tải được thống kê sự kiện. Hãy thử lại.',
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

      const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : undefined;
      const topic = typeof req.query.topic === 'string' ? req.query.topic.trim() : undefined;
      const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.trim() : undefined;
      const consumerId = typeof req.query.consumerId === 'string' ? req.query.consumerId.trim() : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

      const where: Record<string, unknown> = {};
      const andConditions: Record<string, unknown>[] = [];
      if (status === 'UNKNOWN') {
        andConditions.push({
          OR: [
            { errorMessage: { contains: 'UNKNOWN', mode: 'insensitive' } },
            { lastFailureReason: { contains: 'UNKNOWN', mode: 'insensitive' } },
          ],
        });
      } else if (status && ['PENDING', 'CLAIMED', 'FAILED_AGAIN', 'REPLAYED', 'RETRIED', 'RESOLVED', 'IGNORED'].includes(status)) {
        where.status = status;
      }
      if (topic) where.topic = topic;
      if (eventId) where.eventId = eventId;
      if (consumerId) where.consumerId = consumerId;
      if (search) {
        andConditions.push({
          OR: [
            { id: { contains: search, mode: 'insensitive' } },
            { eventId: { contains: search, mode: 'insensitive' } },
            { topic: { contains: search, mode: 'insensitive' } },
            { traceId: { contains: search, mode: 'insensitive' } },
            { errorMessage: { contains: search, mode: 'insensitive' } },
            { lastFailureReason: { contains: search, mode: 'insensitive' } },
          ],
        });
      }
      if (andConditions.length > 0) {
        where.AND = andConditions;
      }

      const [events, total] = await Promise.all([
        this.prisma.failedEvent.findMany({
          where, skip, take: limit, orderBy: { createdAt: 'desc' },
          select: {
            id: true, topic: true, consumerId: true, eventId: true, traceId: true,
            retryCount: true, status: true, errorMessage: true, lastFailureReason: true,
            createdAt: true, claimedAt: true, retriedAt: true,
          },
        }),
        this.prisma.failedEvent.count({ where }),
      ]);

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Đã tải danh sách sự kiện cần xử lý.',
        data: {
          events: events.map(mapFailedEvent),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'ADMIN_DLQ_LIST_FAILED', traceId }, 'Admin failed event list could not be loaded');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Chưa tải được danh sách sự kiện cần xử lý. Hãy thử lại.',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Get('order-entitlement/:orderId')
  async getOrderEntitlementReadback(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = readActorId(req);
    const orderId = String(req.params.orderId ?? '').trim();
    if (!/^[a-z0-9-]{1,128}$/i.test(orderId)) {
      return res.status(400).json({ success: false, code: 400, message: 'Thiếu mã đơn hàng cần kiểm tra quyền học.', data: null, trace_id: traceId });
    }
    const capability = await verifyAdminCapability({ caller: 'learning-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!capability.allowed) {
      return res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId });
    }
    try {
      const [enrollment, sources, pathManifest, learningOutbox] = await Promise.all([
        this.prisma.enrollment.findUnique({
          where: { orderId },
          select: { id: true, courseId: true, courseVersionId: true, orderId: true, enrolledAt: true, revokedAt: true },
        }),
        this.prisma.enrollmentEntitlementSource.findMany({
          where: { sourceType: { in: ['LEGACY_ORDER', 'PATH_ORDER'] }, sourceId: orderId },
          select: {
            sourceType: true,
            sourceLineId: true,
            courseVersionId: true,
            grantedAt: true,
            revokedAt: true,
            enrollment: { select: { id: true, courseId: true, courseVersionId: true, revokedAt: true } },
          },
        }),
        this.prisma.creatorPathEnrollmentManifest.findUnique({
          where: { requestKey: orderId },
          select: { id: true, pathId: true, pathRevision: true, pathFingerprint: true, sourceOrderId: true, manifest: true, createdAt: true },
        }),
        this.prisma.outboxEvent.findMany({
          // Both signal types are partitioned by learner. Only dedupeKey binds the order.
          where: {
            OR: [
              { topic: TOPICS.ENROLLMENT_CREATED, dedupeKey: `${TOPICS.ENROLLMENT_CREATED}:${orderId}` },
              { topic: TOPICS.ENROLLMENT_CREATED, dedupeKey: { startsWith: `${TOPICS.ENROLLMENT_CREATED}:${orderId}:` } },
              { topic: TOPICS.PATH_ENROLLED, dedupeKey: `${TOPICS.PATH_ENROLLED}:${orderId}` },
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, topic: true, status: true, retryCount: true, nextAttemptAt: true, lastError: true, publishedAt: true, createdAt: true, updatedAt: true },
        }),
      ]);

      const manifestRecord = pathManifest && isRecord(pathManifest.manifest) ? pathManifest.manifest : null;
      const manifestEntries = manifestRecord && Array.isArray(manifestRecord.entries) ? manifestRecord.entries : [];

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã đọc trạng thái quyền học từ Learning.',
        data: {
          orderId,
          observedAt: new Date().toISOString(),
          courseEntitlement: enrollment
            ? {
                status: enrollment.revokedAt ? 'REVOKED' : 'ACTIVE',
                enrollmentId: enrollment.id,
                courseId: enrollment.courseId,
                courseVersionId: enrollment.courseVersionId,
                enrolledAt: enrollment.enrolledAt.toISOString(),
                revokedAt: enrollment.revokedAt?.toISOString() ?? null,
              }
            : null,
          entitlementSources: sources.map((source) => ({
            sourceType: source.sourceType,
            sourceLineId: source.sourceLineId,
            courseVersionId: source.courseVersionId,
            grantedAt: source.grantedAt.toISOString(),
            revokedAt: source.revokedAt?.toISOString() ?? null,
            enrollmentStatus: source.enrollment.revokedAt ? 'REVOKED' : 'ACTIVE',
            enrollmentCourseId: source.enrollment.courseId,
            enrollmentCourseVersionId: source.enrollment.courseVersionId,
          })),
          creatorPathManifest: pathManifest
            ? {
                id: pathManifest.id,
                pathId: pathManifest.pathId,
                pathRevision: pathManifest.pathRevision,
                sourceOrderId: pathManifest.sourceOrderId,
                entryCount: manifestEntries.length,
                createdAt: pathManifest.createdAt.toISOString(),
              }
            : null,
          learningOutbox: learningOutbox.map((row) => ({
            id: row.id,
            topic: row.topic,
            status: row.status,
            attemptCount: row.retryCount,
            errorCode: row.lastError ? outboxErrorCode(row.lastError) : 'NONE',
            publishedAt: row.publishedAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
          })),
        },
        trace_id: traceId,
      });
    } catch {
      logger.error({ errorCode: 'ADMIN_DLQ_ENTITLEMENT_READ_FAILED', orderId, traceId }, 'Failed to read order entitlement readback');
      return res.status(500).json({ success: false, code: 500, message: 'Chưa đọc được trạng thái quyền học. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Get('outbox')
  async listFailedLearningOutbox(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const rows = await this.prisma.outboxEvent.findMany({
        where: { status: 'FAILED' },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        select: { id: true, topic: true, status: true, retryCount: true, nextAttemptAt: true, lastError: true, traceId: true, createdAt: true, updatedAt: true },
      });
      const data = rows.map((event) => ({
        id: event.id,
        topic: event.topic,
        status: event.status,
        attemptCount: event.retryCount,
        nextAttemptAt: event.nextAttemptAt,
        traceId: event.traceId,
        errorCode: outboxErrorCode(event.lastError),
        createdAt: event.createdAt,
        updatedAt: event.updatedAt,
      }));
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải sự kiện Learning cần khôi phục.', data, trace_id: traceId });
    } catch {
      return res.status(500).json({ success: false, code: 500, message: 'Chưa tải được sự kiện Learning cần xử lý. Hãy thử lại.', data: null, trace_id: traceId });
    }
  }

  @Get(':id')
  async getFailedEvent(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const { id } = req.params;

    try {
      const event = await this.prisma.failedEvent.findUnique({
        where: { id },
        select: {
          id: true, topic: true, consumerId: true, eventId: true, traceId: true,
          retryCount: true, status: true, errorMessage: true, lastFailureReason: true,
          resolvedBy: true, resolutionReason: true, retriedAt: true, claimedAt: true,
          createdAt: true, payload: true,
        },
      });
      if (!event) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Không tìm thấy sự kiện cần xử lý.',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const auditRows = typeof this.prisma.supportActionAudit?.findMany === 'function'
        ? await this.prisma.supportActionAudit.findMany({
            where: { resourceType: 'FAILED_EVENT', resourceId: id },
            orderBy: { createdAt: 'desc' },
            take: 20,
            select: {
              id: true, actorId: true, action: true, reason: true,
              traceId: true, request: true, result: true, createdAt: true,
            },
          })
        : [];

      const safeEvent = {
        ...mapFailedEvent(event),
        resolvedBy: event.resolvedBy ?? null,
        resolutionReason: event.resolutionReason ?? null,
        retriedAt: event.retriedAt ?? null,
        claimedAt: event.claimedAt ?? null,
        payload: redactDlqData(event.payload ?? null),
        supportActionAudit: auditRows.map((row) => ({
          ...row,
          request: redactDlqData(row.request),
          result: redactDlqData(row.result),
        })),
      };
      const response: ApiResponse<typeof safeEvent> = {
        success: true,
        code: 200,
        message: 'Đã tải thông tin sự kiện.',
        data: safeEvent,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'ADMIN_DLQ_DETAIL_FAILED', eventId: id, traceId }, 'Admin failed event details could not be loaded');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Chưa tải được thông tin sự kiện. Hãy thử lại.',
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
    const body = (req.body ?? {}) as { reason?: unknown };
    const reason = readOptionalDlqReason(body.reason, 'Admin yêu cầu xử lý lại sự kiện.');
    const actorId = readActorId(req);
    if (!actorId || reason === null) {
      return res.status(400).json({ success: false, code: 400, message: 'Chưa xác nhận được thao tác. Hãy tải lại trang rồi thử lại.', data: null, trace_id: traceId });
    }

    const capability = await verifyAdminCapability({ caller: 'learning-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!capability.allowed) return res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId });

    try {
      const event = await this.prisma.failedEvent.findUnique({ where: { id } });
      if (!event) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Không tìm thấy sự kiện cần xử lý.',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (classifyDlqErrorCode(event.errorMessage, event.lastFailureReason) === 'UNKNOWN') {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Sự kiện đang ở trạng thái bất định (UNKNOWN). Hệ thống chặn phát lại tự động để tránh trùng lặp tác động.',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      const learningOwner = event.consumerId === 'learning-service.enrollment-creator'
        && [TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.CREATOR_PATH_ORDER_COMPLETED].includes(event.topic as never);
      const ownerUrl = remoteOwnerUrl(event.consumerId, event.topic);
      if (!learningOwner && !ownerUrl) {
        const response: ApiResponse<null> = {
          success: false, code: 409, message: 'Sự kiện chưa có luồng phục hồi tự động. Hãy chuyển cho quản trị viên kiểm tra.',
          data: null, trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      const attemptNumber = event.retryCount + 1;
      const idempotencyKey = `dlq:${id}:attempt:${attemptNumber}`;
      const claimedAt = new Date();
      const claimed = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.failedEvent.updateMany({
          where: { id, status: { in: ['PENDING', 'FAILED_AGAIN'] }, retryCount: event.retryCount },
          data: { status: 'CLAIMED', claimedAt, claimedBy: actorId, lastFailureReason: null },
        });
        if (changed.count !== 1) return false;
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'DLQ_REPLAY_CLAIMED',
            resourceType: 'FAILED_EVENT',
            resourceId: id,
            reason,
            idempotencyKey,
            traceId,
            request: { topic: event.topic, consumerId: event.consumerId, eventId: event.eventId, payloadHash: hashEvidence(event.payload) },
            result: { attemptNumber, status: 'CLAIMED' },
          },
        });
        return true;
      });
      const claimWhere = { id, status: 'CLAIMED' as const, retryCount: event.retryCount, claimedBy: actorId, claimedAt };
      if (!claimed) {
        const response: ApiResponse<null> = {
          success: false, code: 409, message: 'Sự kiện đã được cập nhật ở nơi khác. Hãy tải lại danh sách.',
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
          result = await handlePaymentOrderCompletedEvent(this.prisma, envelope);
        } else if (event.topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
          logger.info({ eventId: id, consumerId: event.consumerId, topic: event.topic, traceId }, 'Admin retry handling creator path order completion');
          const envelope = parseEnvelope<CreatorPathOrderCompletedEvent>(event.payload, InvalidCreatorPathOrderCompletedEventError);
          const data = CreatorPathOrderCompletedSchema.safeParse(envelope.data);
          if (envelope.event_type !== event.topic || !data.success) throw new InvalidCreatorPathOrderCompletedEventError();
          result = await handleCreatorPathOrderCompletedEvent(this.prisma, { data: data.data, event_id: envelope.event_id, trace_id: envelope.trace_id });
        }
      } catch (error) {
        const uncertain = error instanceof ConsumerOwnerReplayError && error.statusCode >= 500;
        const failureReason = uncertain ? 'UNKNOWN' : 'OWNER_REPLAY_FAILED';
        await this.prisma.$transaction(async (tx) => {
          const changed = await tx.failedEvent.updateMany({
            where: claimWhere,
            data: {
              ...(uncertain ? {} : { status: 'FAILED_AGAIN', claimedAt: null }),
              retryCount: { increment: 1 }, retriedAt: new Date(), lastFailureReason: failureReason,
            },
          });
          if (changed.count !== 1) throw new Error('DLQ_REPLAY_CLAIM_LOST');
          await tx.supportActionAudit.create({
            data: {
              actorId,
              action: uncertain ? 'DLQ_REPLAY_UNCERTAIN' : 'DLQ_REPLAY_FAILED',
              resourceType: 'FAILED_EVENT',
              resourceId: id,
              reason,
              idempotencyKey: `${idempotencyKey}:${uncertain ? 'unknown' : 'failed'}`,
              traceId,
              request: { topic: event.topic, consumerId: event.consumerId },
              result: { attemptNumber, status: uncertain ? 'CLAIMED' : 'FAILED_AGAIN', errorCode: failureReason },
            },
          });
        });
        throw error;
      }

      const verification = await verifyReplay(this.prisma, event);
      if (!verification.verified) {
        const failureReason = 'REPLAY_POSTCONDITION_FAILED';
        await this.prisma.$transaction(async (tx) => {
          const changed = await tx.failedEvent.updateMany({
            where: claimWhere,
            data: { status: 'FAILED_AGAIN', retryCount: { increment: 1 }, retriedAt: new Date(), claimedAt: null, lastFailureReason: failureReason },
          });
          if (changed.count !== 1) throw new Error('DLQ_REPLAY_CLAIM_LOST');
          await tx.supportActionAudit.create({
            data: {
              actorId,
              action: 'DLQ_REPLAY_UNVERIFIED',
              resourceType: 'FAILED_EVENT',
              resourceId: id,
              reason,
              idempotencyKey: `${idempotencyKey}:unverified`,
              traceId,
              request: { topic: event.topic, consumerId: event.consumerId },
              result: { attemptNumber, status: 'FAILED_AGAIN', errorCode: failureReason, verification } as Prisma.InputJsonValue,
            },
          });
        });
        throw new Error(failureReason);
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.failedEvent.updateMany({
          where: claimWhere,
          data: { status: 'REPLAYED', retryCount: { increment: 1 }, retriedAt: new Date(), claimedAt: null, lastFailureReason: null },
        });
        if (changed.count !== 1) throw new Error('DLQ_REPLAY_CLAIM_LOST');
        const replayed = await tx.failedEvent.findUniqueOrThrow({ where: { id } });
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: 'DLQ_REPLAY_VERIFIED',
            resourceType: 'FAILED_EVENT',
            resourceId: id,
            reason,
            idempotencyKey: `${idempotencyKey}:verified`,
            traceId,
            request: { topic: event.topic, consumerId: event.consumerId },
            result: { attemptNumber, status: 'REPLAYED', verification } as Prisma.InputJsonValue,
          },
        });
        return replayed;
      });

      logger.info({ eventId: id, topic: event.topic, traceId }, 'Admin failed event replay verified');

      const response: ApiResponse<ManualRetryResult> = {
        success: true,
        code: 200,
        message: 'Đã phát lại sự kiện và xác minh kết quả.',
        data: { failedEvent: mapFailedEvent(updated), result, verification },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      const failure = err instanceof Error
        ? { errorName: err.name, databaseCode: 'code' in err && typeof err.code === 'string' ? err.code : undefined }
        : { errorName: 'UnknownError' };
      logger.error({ errorCode: 'ADMIN_DLQ_REPLAY_FAILED', eventId: id, traceId, ...failure }, 'Admin failed event retry failed');
      if (err instanceof InvalidPaymentOrderCompletedEventError
        || err instanceof InvalidCreatorPathOrderCompletedEventError || err instanceof SyntaxError) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Dữ liệu sự kiện không hợp lệ nên chưa thể phát lại.',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }
      if (err instanceof ConsumerOwnerReplayError) {
        const response: ApiResponse<null> = {
          success: false,
          code: err.statusCode,
          message: err.statusCode >= 500
            ? 'Service nhận sự kiện chưa xác nhận kết quả. Sự kiện đang được giữ để đối chiếu; không phát lại tự động.'
            : 'Service nhận sự kiện chưa xác nhận được kết quả. Hãy kiểm tra trạng thái rồi thử lại.',
          data: null,
          trace_id: traceId,
        };
        return res.status(err.statusCode).json(response);
      }
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Chưa xử lý được sự kiện. Sự kiện vẫn được giữ để kiểm tra và thử lại.',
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
    const { status, reason } = (req.body ?? {}) as { status?: string; reason?: unknown };
    const normalizedReason = readOptionalDlqReason(reason, status === 'IGNORED'
      ? 'Admin xác nhận bỏ qua sự kiện.'
      : 'Admin xác nhận đã xử lý sự kiện.');
    const actorId = readActorId(req);

    if ((status !== 'RESOLVED' && status !== 'IGNORED') || !actorId || normalizedReason === null) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Chưa xác nhận được trạng thái đã chọn. Hãy tải lại trang rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    const capability = await verifyAdminCapability({ caller: 'learning-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!capability.allowed) return res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId });

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.failedEvent.updateMany({
          where: { id, status: { in: ['PENDING', 'FAILED_AGAIN'] } },
          data: { status, resolvedBy: actorId, resolutionReason: normalizedReason, claimedAt: null },
        });
        if (changed.count !== 1) return null;
        const resolved = await tx.failedEvent.findUniqueOrThrow({ where: { id } });
        await tx.supportActionAudit.create({
          data: {
            actorId,
            action: `DLQ_${status}`,
            resourceType: 'FAILED_EVENT',
            resourceId: id,
            reason: normalizedReason,
            idempotencyKey: `dlq:${id}:${status}:${Date.now()}`,
            traceId,
            request: { topic: resolved.topic, consumerId: resolved.consumerId, eventId: resolved.eventId },
            result: { status },
          },
        });
        return resolved;
      });
      if (!updated) {
        const conflict: ApiResponse<null> = { success: false, code: 409, message: 'Sự kiện đã được cập nhật ở nơi khác. Hãy tải lại danh sách.', data: null, trace_id: traceId };
        return res.status(409).json(conflict);
      }

      logger.info({ eventId: id, status, traceId }, 'Admin resolved failed event');

      const response: ApiResponse<ReturnType<typeof mapFailedEvent>> = {
        success: true,
        code: 200,
        message: status === 'RESOLVED' ? 'Đã ghi nhận sự kiện được xử lý.' : 'Đã ghi nhận sự kiện được bỏ qua.',
        data: mapFailedEvent(updated),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'ADMIN_DLQ_RESOLVE_FAILED', eventId: id, traceId }, 'Admin failed event resolution could not be saved');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Chưa cập nhật được trạng thái sự kiện. Hãy tải lại rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      return res.status(500).json(response);
    }
  }

  @Post('outbox/:id/requeue')
  async requeueOutbox(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = readActorId(req);
    const reason = typeof (req.body as { reason?: unknown } | undefined)?.reason === 'string'
      ? String((req.body as { reason: string }).reason).trim()
      : '';
    if (!actorId || reason.length < 10 || reason.length > 500) return res.status(400).json({ success: false, code: 400, message: 'Nhập lý do khôi phục từ 10 đến 500 ký tự.', data: null, trace_id: traceId });
    const capability = await verifyAdminCapability({ caller: 'learning-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!capability.allowed) return res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId });

    try {
      const result = await requeueLearningOutbox(this.prisma, req.params.id, actorId, reason);
      await this.prisma.supportActionAudit.create({
        data: {
          actorId,
          action: 'OUTBOX_REQUEUE',
          resourceType: 'OUTBOX_EVENT',
          resourceId: req.params.id,
          reason,
          idempotencyKey: `learning-outbox-requeue:${req.params.id}:${Date.now()}`,
          traceId,
          request: { outboxId: req.params.id },
          result,
        },
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.', data: result, trace_id: traceId });
    } catch (error) {
      const code = error instanceof Error && error.message === 'OUTBOX_NOT_FOUND' ? 404 : 409;
      const message = code === 404
        ? 'Không tìm thấy sự kiện cần xử lý.'
        : 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái rồi thử lại.';
      return res.status(code).json({ success: false, code, message, data: null, trace_id: traceId });
    }
  }
}

function readOptionalDlqReason(value: unknown, defaultReason: string): string | null {
  if (value === undefined) return defaultReason;
  if (typeof value !== 'string') return null;
  const reason = value.trim();
  return reason.length >= 10 && reason.length <= 500 ? reason : null;
}

function readActorId(req: Request): string {
  return String((req as Request & { userId?: string }).userId || req.user?.userId || req.headers['x-user-id'] || '').trim();
}

async function verifyReplay(prisma: PrismaService, event: { topic: string; consumerId: string; payload: unknown }): Promise<{ verified: boolean; reason?: string; checks?: Record<string, unknown> }> {
  let envelope: KafkaEventEnvelope<Record<string, unknown>>;
  try {
    envelope = parseEnvelope<Record<string, unknown>>(event.payload);
  } catch {
    return { verified: false, reason: 'invalid event envelope after owner replay' };
  }
  const data = envelope.data;
  if (event.consumerId === 'learning-service.enrollment-creator' && event.topic === TOPICS.PAYMENT_ORDER_COMPLETED) {
    const source = await prisma.enrollmentEntitlementSource.findUnique({
      where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: String(data.order_id), sourceLineId: String(data.course_id) } },
      select: {
        enrollmentId: true,
        courseVersionId: true,
        revokedAt: true,
        enrollment: { select: { userId: true, courseId: true, revokedAt: true } },
      },
    });
    const matches = source
      && source.courseVersionId === String(data.course_version_id)
      && source.enrollment.userId === String(data.user_id)
      && source.enrollment.courseId === String(data.course_id);
    return matches
      ? { verified: true, checks: { entitlementSource: true, sourceActive: !source.revokedAt, enrollmentActive: !source.enrollment.revokedAt } }
      : { verified: false, reason: 'matching legacy order entitlement source is still missing or mismatched' };
  }
  if (event.consumerId === 'learning-service.enrollment-creator' && event.topic === TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
    const parsed = CreatorPathOrderCompletedSchema.safeParse(data);
    if (!parsed.success) return { verified: false, reason: 'invalid Creator Path completion payload' };
    const pathManifest = await prisma.creatorPathEnrollmentManifest.findUnique({
      where: { requestKey: parsed.data.order_id },
      select: { id: true, sourceOrderId: true, pathId: true, pathRevision: true, pathFingerprint: true, manifest: true },
    });
    const storedManifest = isRecord(pathManifest?.manifest) ? pathManifest.manifest : null;
    const storedEntries = storedManifest && Array.isArray(storedManifest.entries) ? storedManifest.entries : [];
    const entriesMatch = storedEntries.length === parsed.data.entries.length
      && parsed.data.entries.every((entry) => storedEntries.some((storedEntry) => isRecord(storedEntry)
        && storedEntry.contentId === entry.content_id
        && storedEntry.requestedCourseVersionId === entry.course_version_id));
    return pathManifest
      && pathManifest.sourceOrderId === parsed.data.order_id
      && pathManifest.pathId === parsed.data.creator_path_id
      && pathManifest.pathRevision === parsed.data.path_revision
      && pathManifest.pathFingerprint === parsed.data.path_fingerprint
      && entriesMatch
      ? { verified: true, checks: { manifestId: pathManifest.id, contentCount: storedEntries.length } }
      : { verified: false, reason: 'Creator Path entitlement manifest is still missing or mismatched' };
  }
  if (event.consumerId === 'course-service.enrollment-count' && event.topic === TOPICS.ENROLLMENT_CREATED) {
    const url = `${(process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '')}/internal/reconciliation/enrollment-signals?orderIds=${encodeURIComponent(String(data.order_id))}`;
    try {
      const response = await fetchWithTimeout(url, { headers: internalHeaders('learning-service', envelope.trace_id), signal: AbortSignal.timeout(8_000) });
      const body = await response.json() as { success?: boolean; data?: { items?: Array<{ orderId?: string; courseId?: string; courseVersionId?: string }> } };
      const courseSignal = body.data?.items?.some((item) => item.orderId === String(data.order_id)
        && item.courseId === String(data.course_id)
        && item.courseVersionId === String(data.course_version_id)) ?? false;
      return response.ok && body.success === true && courseSignal
        ? { verified: true, checks: { courseSignal: true, courseId: data.course_id } }
        : { verified: false, reason: 'course enrollment signal is still missing' };
    } catch {
      return { verified: false, reason: 'course owner verification unavailable' };
    }
  }
  if (event.consumerId === 'payment-service.earnings-writer' && [TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.CREATOR_PATH_ORDER_COMPLETED].includes(event.topic as never)) {
    const url = `${(process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '')}/internal/orders/${encodeURIComponent(String(data.order_id))}/earning-evidence`;
    try {
      const response = await fetchWithTimeout(url, { headers: internalHeaders('learning-service', envelope.trace_id), signal: AbortSignal.timeout(8_000) });
      const body = await response.json() as { success?: boolean; data?: unknown };
      return response.ok && body.success === true ? { verified: true, checks: { earning: true } } : { verified: false, reason: 'earning projection is still missing' };
    } catch {
      return { verified: false, reason: 'payment owner verification unavailable' };
    }
  }
  if (event.consumerId === 'notification-service.events.v1' && [
    TOPICS.PAYMENT_ORDER_COMPLETED,
    TOPICS.CREATOR_PATH_ORDER_COMPLETED,
    TOPICS.ENROLLMENT_CREATED,
    TOPICS.PATH_ENROLLED,
    TOPICS.COMPLETION_DECIDED,
    TOPICS.CERTIFICATE_ISSUED,
    TOPICS.QA_QUESTION_CREATED,
    TOPICS.QA_ANSWER_CREATED,
    TOPICS.QA_FOLLOW_UP_CREATED,
    TOPICS.PAYMENT_EARNING_AVAILABLE,
    TOPICS.PAYOUT_REQUESTED,
    TOPICS.PAYOUT_STATUS_CHANGED,
  ].includes(event.topic as never)) {
    const url = `${(process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '')}/internal/notification/dlq/verify`;
    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { ...internalHeaders('learning-service', envelope.trace_id), 'Content-Type': 'application/json' },
        body: JSON.stringify({ consumerId: event.consumerId, topic: event.topic, eventId: envelope.event_id }),
        signal: AbortSignal.timeout(8_000),
      });
      const body = await response.json() as { success?: boolean; data?: { verified?: boolean; notificationCount?: number } };
      return response.ok && body.success === true && body.data?.verified === true
        ? { verified: true, checks: { notifications: body.data.notificationCount ?? 0 } }
        : { verified: false, reason: 'notification delivery is not confirmed' };
    } catch {
      return { verified: false, reason: 'notification owner verification unavailable' };
    }
  }
  return { verified: false, reason: `no verification contract for ${event.consumerId}:${event.topic}` };
}
