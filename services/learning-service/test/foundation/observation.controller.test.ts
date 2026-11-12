import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservationController, MAX_HEARTBEAT_INTERVAL_SECONDS } from '../../src/modules/roadmap-knowledge/foundation/observation.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => {
    result.statusCode = code;
    return result;
  });
  result.json = vi.fn((body: unknown) => {
    result.body = body;
    return body;
  });
  return result;
}

function request(body: unknown, role = 'STUDENT', actorId = 'student-1') {
  return {
    headers: { 'x-trace-id': 'trace-obs' },
    params: {},
    query: {},
    body,
    method: 'POST',
    url: '/api/observations/heartbeat',
    user: { userId: actorId, userRole: role },
  } as any;
}

describe('18-A2: ObservationController Authorization & Validation (M17-03)', () => {
  let prisma: any;
  let controller: ObservationController;

  beforeEach(() => {
    prisma = {
      goalPlan: {
        findFirst: vi.fn().mockImplementation(({ where }) => {
          if (where.userId === 'creator-1') return Promise.resolve(null);
          return Promise.resolve({ id: 'plan-active-1', userId: where.userId || 'student-1' });
        }),
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id === 'plan-active-1') return Promise.resolve({ id: 'plan-active-1', userId: 'student-1' });
          if (where.id === 'plan-owned' || where.id === 'gp-goal-123') return Promise.resolve({ id: where.id, userId: 'student-1' });
          if (where.id === 'plan-foreign') return Promise.resolve({ id: 'plan-foreign', userId: 'other-user' });
          return Promise.resolve(null);
        }),
      },
      practicalSubmission: {
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id === 'sub-author-self') return Promise.resolve({ id: 'sub-author-self', userId: 'reviewer-1' });
          if (where.id === 'sub-valid') return Promise.resolve({ id: 'sub-valid', userId: 'learner-author' });
          return Promise.resolve(null);
        }),
      },
      spacedReviewItem: {
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id === 'item-owned') return Promise.resolve({ id: 'item-owned', userId: 'student-1' });
          if (where.id === 'item-foreign') return Promise.resolve({ id: 'item-foreign', userId: 'other-user' });
          return Promise.resolve(null);
        }),
      },
      learningJourneyEvent: {
        upsert: vi.fn().mockImplementation(({ create }) => Promise.resolve({ id: 'event-1', ...create })),
      },
    };
    controller = new ObservationController(prisma);
  });

  it('rejects heartbeat if inactive or not visible without incrementing active time', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request({
        targetType: 'UNIT',
        targetId: 'unit-1',
        visible: false,
        interacted: false,
        activeSeconds: 30,
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.recorded).toBe(false);
    expect(res.body.data.reason).toBe('INACTIVE_OR_HIDDEN');
    expect(prisma.learningJourneyEvent.upsert).not.toHaveBeenCalled();
  });

  it('ignores client-sent bucketIndex and uses server-derived time bucket for deduplication', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request({
        targetType: 'UNIT',
        targetId: 'unit-1',
        visible: true,
        interacted: true,
        activeSeconds: 45, // Exceeds 30s
        bucketIndex: 9999999, // Client attempts to force forged bucket index
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.recorded).toBe(true);
    expect(res.body.data.activeSeconds).toBe(MAX_HEARTBEAT_INTERVAL_SECONDS);

    // Verify server-derived bucket is used in dedupeKey, NOT the client bucketIndex
    const upsertCall = prisma.learningJourneyEvent.upsert.mock.calls[0][0];
    expect(upsertCall.where.dedupeKey).not.toContain('9999999');
    expect(upsertCall.where.dedupeKey).toMatch(/^effort:student-1:plan-active-1:EFFORT_HEARTBEAT:\d+$/);
    expect(upsertCall.update).toEqual({}); // Duplicate does not mutate historic record
    expect(upsertCall.create.metadata.clientReportedVisibility).toBe(true);
    expect(upsertCall.create.metadata.clientReportedInteraction).toBe(true);
  });

  it('rejects practical review effort if actor is not a reviewer role', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request(
        {
          targetType: 'PRACTICAL_REVIEW',
          targetId: 'sub-valid',
          visible: true,
          interacted: true,
          activeSeconds: 30,
        },
        'STUDENT',
        'student-1',
      ),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/only reviewers/i);
    expect(prisma.learningJourneyEvent.upsert).not.toHaveBeenCalled();
  });

  it('rejects practical review effort if reviewer is reviewing their own submission', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request(
        {
          targetType: 'PRACTICAL_REVIEW',
          targetId: 'sub-author-self',
          visible: true,
          interacted: true,
          activeSeconds: 30,
        },
        'CREATOR',
        'reviewer-1',
      ),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/cannot record review effort on their own submissions/i);
    expect(prisma.learningJourneyEvent.upsert).not.toHaveBeenCalled();
  });

  it('records reviewer role effort for valid review on third-party submission', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request(
        {
          targetType: 'PRACTICAL_REVIEW',
          targetId: 'sub-valid',
          visible: true,
          interacted: true,
          activeSeconds: 25,
        },
        'CREATOR',
        'reviewer-1',
      ),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.eventType).toBe('REVIEW_EFFORT_HEARTBEAT');
    expect(prisma.learningJourneyEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          userId: 'reviewer-1',
          eventType: 'REVIEW_EFFORT_HEARTBEAT',
          metadata: expect.objectContaining({
            actorRole: 'REVIEWER',
            activeSeconds: 25,
          }),
        }),
      }),
    );
  });

  it('acknowledges creator preview without recording learner effort', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request(
        {
          targetType: 'UNIT',
          targetId: 'unit-preview-1',
          visible: true,
          interacted: true,
          activeSeconds: 30,
        },
        'CREATOR',
        'creator-1',
      ),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.recorded).toBe(false);
    expect(res.body.data.reason).toBe('CREATOR_PREVIEW');
    expect(prisma.learningJourneyEvent.upsert).not.toHaveBeenCalled();
  });

  it('rejects learner heartbeat with forged goalPlanId belonging to another user', async () => {
    const res = response();
    await controller.recordHeartbeat(
      request({
        targetType: 'UNIT',
        targetId: 'unit-1',
        goalPlanId: 'plan-foreign',
        visible: true,
        interacted: true,
        activeSeconds: 30,
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/does not belong to actor/i);
    expect(prisma.learningJourneyEvent.upsert).not.toHaveBeenCalled();
  });

  it('records content exposure with goalScope in dedupeKey to avoid cross-goal swallowing', async () => {
    const res = response();
    await controller.recordExposure(
      request(
        {
          targetType: 'UNIT',
          targetId: 'unit-retry-01',
          goalPlanId: 'gp-goal-123',
          unitKey: 'RETRY_MENTAL_MODEL',
          packVersionId: 'pack-v4',
          renderedAt: '2026-09-09T10:00:00.000Z',
        },
        'STUDENT',
        'student-1',
      ),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.recorded).toBe(true);
    const upsertCall = prisma.learningJourneyEvent.upsert.mock.calls[0][0];
    expect(upsertCall.where.dedupeKey).toContain('gp-goal-123');
  });
});
