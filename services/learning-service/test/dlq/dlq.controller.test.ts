import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();
const outboxMock = vi.hoisted(() => ({ requeueLearningOutbox: vi.fn() }));
const kafkaConsumerMock = vi.hoisted(() => ({
  handlePaymentOrderCompletedEvent: vi.fn(),
  handlePaymentOrderRefundedEvent: vi.fn(),
  handleCreatorPathOrderCompletedEvent: vi.fn(),
  InvalidPaymentOrderCompletedEventError: class InvalidPaymentOrderCompletedEventError extends Error {},
  InvalidPaymentOrderRefundedEventError: class InvalidPaymentOrderRefundedEventError extends Error {},
}));

vi.mock('../../src/infrastructure/messaging/outbox.js', () => outboxMock);
vi.mock('../../src/infrastructure/messaging/kafka-consumer.js', () => kafkaConsumerMock);
vi.mock('@lms/nestjs-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/nestjs-common')>();
  return {
    ...actual,
    verifyAdminCapability: vi.fn().mockResolvedValue({ allowed: true }),
  };
});

const { DlqController } = await import('../../src/infrastructure/recovery/dlq.controller.js');

function request() {
  return {
    headers: { 'x-trace-id': 'trace-owner-replay', 'x-user-id': 'admin-1' },
    params: { id: 'failed-event-1' },
    query: {},
    method: 'POST',
    url: '/api/admin/dlq/failed-event-1/retry',
    body: { reason: 'Verify one failed event after owner outage' },
  } as any;
}

describe('Learning DLQ owner replay', () => {
  let controller: InstanceType<typeof DlqController>;
  let prisma: any;
  const event = {
    id: 'failed-event-1',
    consumerId: 'payment-service.earnings-writer',
    topic: 'payment.order.completed',
    eventId: 'event-1',
    retryCount: 0,
    payload: {
      event_id: 'event-1',
      event_type: 'payment.order.completed',
      timestamp: '2026-09-28T00:00:00.000Z',
      trace_id: 'trace-owner-replay',
      data: { order_id: 'order-1' },
    },
    status: 'PENDING',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    prisma = {
      failedEvent: {
        findUnique: vi.fn().mockResolvedValue(event),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ ...event, status: 'IGNORED' }),
        findMany: vi.fn().mockResolvedValue([event]),
        count: vi.fn().mockResolvedValue(1),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ ...event, status: 'RETRIED', retryCount: 1 }),
      },
    creatorPathEnrollmentManifest: {
      findUnique: vi.fn(),
    },
      enrollment: { findUnique: vi.fn() },
      enrollmentEntitlementSource: { findUnique: vi.fn() },
      supportActionAudit: {
        create: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    outboxMock.requeueLearningOutbox.mockResolvedValue({ id: 'outbox-1', topic: 'learning.enrollment.created.v1', status: 'PENDING' });
    prisma.$transaction = vi.fn(async (callback: (tx: any) => unknown) => callback(prisma));
    controller = new DlqController(prisma);
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, code: 200, data: { replayed: true } }),
    });
    kafkaConsumerMock.handleCreatorPathOrderCompletedEvent.mockResolvedValue('PATH_ENTITLEMENT_GRANTED');
  });

  it('finds enrollment signals by their order/curriculum dedupe key, including legacy keys', async () => {
    const orderId = '11111111-1111-4111-8111-111111111111';
    const prefix = 'learning.enrollment.created:' + orderId;
    prisma.enrollmentEntitlementSource.findMany = vi.fn().mockResolvedValue([]);
    prisma.outboxEvent = { findMany: vi.fn().mockResolvedValue([]) };
    const res = await controller.getOrderEntitlementReadback({ ...request(), params: { orderId } });
    expect(res.success).toBe(true);
    expect(prisma.outboxEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [
          { topic: 'learning.enrollment.created', dedupeKey: prefix },
          { topic: 'learning.enrollment.created', dedupeKey: { startsWith: prefix + ':' } },
          { topic: 'learning.path.enrolled.v1', dedupeKey: 'learning.path.enrolled.v1:' + orderId },
        ],
      },
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback(prisma));
    prisma.failedEvent.updateMany.mockResolvedValue({ count: 1 });
    prisma.supportActionAudit.create.mockResolvedValue({});
  });

  it('dispatches replay to the consumer owner and records successful retry', async () => {
    let inTransaction = false;
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => {
      inTransaction = true;
      try { return await callback(prisma); }
      finally { inTransaction = false; }
    });
    prisma.failedEvent.updateMany.mockImplementation(async ({ data }: { data: { status?: string } }) => {
      if (data.status === 'REPLAYED') expect(inTransaction).toBe(true);
      return { count: 1 };
    });
    prisma.supportActionAudit.create.mockImplementation(async ({ data }: { data: { action: string } }) => {
      if (data.action === 'DLQ_REPLAY_VERIFIED') expect(inTransaction).toBe(true);
      return {};
    });
    const req = { ...request(), body: undefined };
    const result = await controller.retryFailedEvent(req);
    const paymentUrl = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');

    expect(result).toMatchObject({ success: true, code: 200, data: { result: { replayed: true } }, trace_id: 'trace-owner-replay' });
    expect(fetchMock).toHaveBeenCalledWith(`${paymentUrl}/internal/dlq/replay`, expect.objectContaining({
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({ consumerId: event.consumerId, topic: event.topic, event: event.payload }),
    }));
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0][1].headers))).toMatchObject({ 'x-internal-call': 'learning-service', 'x-trace-id': 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: event.id, status: { in: ['PENDING', 'FAILED_AGAIN'] }, retryCount: 0 },
      data: expect.objectContaining({ status: 'CLAIMED' }),
    }));
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'CLAIMED', retryCount: 0 }),
      data: expect.objectContaining({ status: 'REPLAYED' }),
    }));
    expect(prisma.supportActionAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ actorId: 'admin-1', action: 'DLQ_REPLAY_VERIFIED', reason: 'Admin yêu cầu xử lý lại sự kiện.' }),
    }));
  });

  it('audits a status change when the admin confirms without entering a reason', async () => {
    let inTransaction = false;
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => {
      inTransaction = true;
      try { return await callback(prisma); }
      finally { inTransaction = false; }
    });
    prisma.failedEvent.updateMany.mockImplementation(async () => {
      expect(inTransaction).toBe(true);
      return { count: 1 };
    });
    prisma.supportActionAudit.create.mockImplementation(async () => {
      expect(inTransaction).toBe(true);
      return {};
    });
    const result = await controller.resolveFailedEvent({ ...request(), method: 'PATCH', body: { status: 'IGNORED' } });

    expect(result).toMatchObject({ success: true, code: 200, data: { status: 'IGNORED' } });
    expect(prisma.supportActionAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ actorId: 'admin-1', action: 'DLQ_IGNORED', reason: 'Admin xác nhận bỏ qua sự kiện.' }),
    }));
  });

  it('replays a Creator Path order through the Learning owner and verifies its manifest', async () => {
    const pathOrderId = 'a8be2a89-1878-412a-95c4-527d02b6e983';
    const pathId = 'e4f3d0fd-ddd2-4852-a927-441954f64c79';
    const pathEvent = {
      ...event,
      consumerId: 'learning-service.enrollment-creator',
      topic: 'payment.creator-path.order.completed.v1',
      eventId: 'path-payment-event-1',
      traceId: 'trace-creator-path-replay',
      payload: {
        event_id: 'path-payment-event-1',
        event_type: 'payment.creator-path.order.completed.v1',
        schema_version: 1,
        timestamp: '2026-10-27T00:00:00.000Z',
        trace_id: 'trace-creator-path-replay',
        data: {
          order_id: pathOrderId,
          user_id: 'learner-1',
          creator_id: 'creator-1',
          creator_path_id: pathId,
          path_revision: 2,
          path_fingerprint: 'path-fingerprint',
          path_title: 'Reliable APIs',
          entries: [{
            line_id: 'line-1',
            content_id: '6e3f0687-6fd8-487f-966e-2e0f56ef8fac',
            course_version_id: '114f8015-554b-465b-9fc3-1b7fe3188a79',
            content_title: 'Resilient API retries',
            content_slug: 'resilient-api-retries',
            unit_price_vnd: 50_000,
            charged_amount_vnd: 50_000,
            access_at_quote: 'NEW',
          }],
          amount: 50_000,
          currency: 'VND',
          payment_method: 'sepay',
          payment_reference: 'NEXEDU-PATH-ORDER',
          provider_transaction_id: 'provider-transaction-1',
          paid_at: '2026-10-27T00:00:00.000Z',
        },
      },
    };
    prisma.failedEvent.findUnique.mockResolvedValueOnce(pathEvent);
    prisma.creatorPathEnrollmentManifest.findUnique.mockResolvedValueOnce({
      id: 'manifest-path-1',
      sourceOrderId: pathOrderId,
      pathId,
      pathRevision: 2,
      pathFingerprint: 'path-fingerprint',
      manifest: { sourceOrderId: pathOrderId, pathId, pathRevision: 2, pathFingerprint: 'path-fingerprint', entries: [{ contentId: '6e3f0687-6fd8-487f-966e-2e0f56ef8fac', requestedCourseVersionId: '114f8015-554b-465b-9fc3-1b7fe3188a79' }] },
    });

    const result = await controller.retryFailedEvent(request());

    expect(result).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-owner-replay',
      data: { result: 'PATH_ENTITLEMENT_GRANTED', verification: { verified: true } },
    });
    expect(kafkaConsumerMock.handleCreatorPathOrderCompletedEvent).toHaveBeenCalledWith(prisma, expect.objectContaining({
      data: pathEvent.payload.data,
      trace_id: 'trace-creator-path-replay',
    }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.creatorPathEnrollmentManifest.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { requestKey: pathOrderId },
    }));
  });

  it('verifies a secondary legacy order source without trusting the enrollment primary order', async () => {
    const learningEvent = {
      ...event,
      consumerId: 'learning-service.enrollment-creator',
      topic: 'payment.order.completed',
      payload: {
        event_id: 'event-1',
        event_type: 'payment.order.completed',
        timestamp: '2026-09-28T00:00:00.000Z',
        trace_id: 'trace-owner-replay',
        data: {
          order_id: 'order-1', user_id: 'learner-1', course_id: 'course-1',
          course_version_id: 'purchase-version-1', paid_at: '2026-09-28T00:00:00.000Z',
        },
      },
    };
    prisma.failedEvent.findUnique.mockResolvedValueOnce(learningEvent);
    prisma.enrollmentEntitlementSource.findUnique.mockResolvedValueOnce({
      enrollmentId: 'enrollment-path',
      courseVersionId: 'purchase-version-1',
      revokedAt: null,
      enrollment: { userId: 'learner-1', courseId: 'course-1', revokedAt: null },
    });

    const result = await controller.retryFailedEvent(request());

    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: { verification: { verified: true, checks: { entitlementSource: true, sourceActive: true, enrollmentActive: true } } },
    });
    expect(prisma.enrollmentEntitlementSource.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceType_sourceId_sourceLineId: { sourceType: 'LEGACY_ORDER', sourceId: 'order-1', sourceLineId: 'course-1' } },
    }));
    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
  });

  it('does not accept a truthy non-boolean owner verification response', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true, code: 200, data: { replayed: true } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: 'true', data: { earning: true } }) });

    const result = await controller.retryFailedEvent(request());

    expect(result).toMatchObject({ success: false, code: 500, data: null });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'CLAIMED', retryCount: 0 }),
      data: expect.objectContaining({ status: 'FAILED_AGAIN', lastFailureReason: 'REPLAY_POSTCONDITION_FAILED' }),
    }));
    expect(prisma.supportActionAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'DLQ_REPLAY_UNVERIFIED' }),
    }));
  });

  it('keeps an owner replay claim and marks UNKNOWN when the response is lost', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connection refused'));
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 503, data: null, trace_id: 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'CLAIMED', retryCount: 0 }),
      data: expect.objectContaining({ retryCount: { increment: 1 }, lastFailureReason: 'UNKNOWN' }),
    }));
    expect(prisma.failedEvent.updateMany.mock.calls.some(([input]: [{ data: { status?: string } }]) => input.data.status === 'FAILED_AGAIN')).toBe(false);
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('keeps a claim UNKNOWN when the owner returns an uncertain server error', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ success: false, code: 500, message: 'Payment Service DLQ replay failed', data: null }),
    });
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 500, data: null, trace_id: 'trace-owner-replay' });
    expect(prisma.failedEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'CLAIMED', retryCount: 0 }),
      data: expect.objectContaining({ retryCount: { increment: 1 }, lastFailureReason: 'UNKNOWN' }),
    }));
    expect(prisma.failedEvent.updateMany.mock.calls.some(([input]: [{ data: { status?: string } }]) => input.data.status === 'FAILED_AGAIN')).toBe(false);
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('does not dispatch when another retry already claimed the event', async () => {
    prisma.failedEvent.updateMany.mockResolvedValueOnce({ count: 0 });
    const req = request();

    const result = await controller.retryFailedEvent(req);

    expect(result).toMatchObject({ success: false, code: 409, data: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.failedEvent.update).not.toHaveBeenCalled();
  });

  it('returns a Vietnamese confirmation when a Learning outbox event is requeued', async () => {
    const req = {
      ...request(),
      params: { id: 'outbox-1' },
      url: '/api/admin/dlq/outbox/outbox-1/requeue',
      body: { reason: 'Đã xác minh nguyên nhân và điều kiện xử lý.' },
    };

    const result = await controller.requeueOutbox(req);

    expect(result).toMatchObject({
      success: true,
      message: 'Đã đưa sự kiện trở lại hàng đợi xử lý.',
      trace_id: 'trace-owner-replay',
    });
    expect(outboxMock.requeueLearningOutbox).toHaveBeenCalledWith(prisma, 'outbox-1', 'admin-1', 'Đã xác minh nguyên nhân và điều kiện xử lý.');
  });

  it('does not expose internal outbox errors when requeue fails', async () => {
    outboxMock.requeueLearningOutbox.mockRejectedValueOnce(new Error('provider token hidden at internal/outbox.ts:9'));
    const req = {
      ...request(),
      params: { id: 'outbox-1' },
      url: '/api/admin/dlq/outbox/outbox-1/requeue',
      body: { reason: 'Đã xác minh nguyên nhân và điều kiện xử lý.' },
    };

    const result = await controller.requeueOutbox(req);

    expect(result).toMatchObject({
      success: false,
      message: 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra trạng thái rồi thử lại.',
    });
    expect(JSON.stringify(result)).not.toContain('provider token hidden');
    expect(JSON.stringify(result)).not.toContain('internal/outbox.ts');
  });

  it('preserves UNKNOWN errorCode and allows UNKNOWN and RETRIED status filters with server-side search', async () => {
    prisma.failedEvent.findMany.mockResolvedValueOnce([
      { ...event, id: 'failed-unknown-1', errorMessage: 'UNKNOWN_PROVIDER_OUTCOME', status: 'FAILED_AGAIN', lastFailureReason: 'UNKNOWN' },
    ]);
    prisma.failedEvent.count.mockResolvedValueOnce(1);

    const unknownList = await controller.listFailedEvents({
      ...request(),
      method: 'GET',
      query: { status: 'UNKNOWN', search: 'trace-xyz' },
    });

    expect(unknownList).toMatchObject({
      success: true,
      code: 200,
      data: {
        events: [expect.objectContaining({ id: 'failed-unknown-1', errorCode: 'UNKNOWN' })],
      },
    });
    expect(JSON.stringify(unknownList)).not.toContain('lastFailureReason');
    const whereArg = prisma.failedEvent.findMany.mock.calls[0][0].where;
    expect(whereArg.status).toBeUndefined();
    expect(JSON.stringify(whereArg)).toContain('UNKNOWN');
    expect(JSON.stringify(whereArg)).toContain('trace-xyz');

    await controller.listFailedEvents({
      ...request(),
      method: 'GET',
      query: { status: 'RETRIED' },
    });
    expect(prisma.failedEvent.findMany.mock.calls[1][0].where).toMatchObject({ status: 'RETRIED' });
  });

  it('returns redacted detail DTO with supportActionAudit history', async () => {
    prisma.failedEvent.findUnique.mockResolvedValueOnce({
      ...event,
      errorMessage: 'UNKNOWN',
      lastFailureReason: 'Private failure detail: /srv/learning/private-user-data.json token=secret-value',
      resolvedBy: null,
      resolutionReason: null,
      retriedAt: null,
      claimedAt: null,
      payload: {
        orderId: 'order-1',
        credentials: {
          password: 'plain-password',
          accessToken: 'jwt-secret-token',
          apiSecret: 'super-secret',
          authorization: 'Bearer abc',
          cookie: 'sid=123',
          bankAccount: '1234567890',
        },
      },
    });
    prisma.supportActionAudit.findMany.mockResolvedValueOnce([
      {
        id: 'audit-1',
        actorId: 'admin-1',
        action: 'DLQ_REPLAY_FAILED',
        reason: 'Manual verification',
        traceId: 'trace-owner-replay',
        request: { token: 'inner-token' },
        result: { status: 'FAILED_AGAIN' },
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);

    const result = await controller.getFailedEvent({ ...request(), method: 'GET' });

    expect(result).toMatchObject({
      success: true,
      code: 200,
      data: {
        id: event.id,
        errorCode: 'UNKNOWN',
        supportActionAudit: [expect.objectContaining({ id: 'audit-1', action: 'DLQ_REPLAY_FAILED' })],
      },
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('plain-password');
    expect(serialized).not.toContain('jwt-secret-token');
    expect(serialized).not.toContain('super-secret');
    expect(serialized).not.toContain('Bearer abc');
    expect(serialized).not.toContain('sid=123');
    expect(serialized).not.toContain('1234567890');
    expect(serialized).not.toContain('inner-token');
    expect(serialized).not.toContain('Private failure detail');
    expect(serialized).not.toContain('/srv/learning/private-user-data.json');
    expect(serialized).not.toContain('secret-value');
    expect(serialized).not.toContain('lastFailureReason');
  });
});
