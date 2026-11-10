import { describe, expect, it, vi } from 'vitest';
import { PilotMetricsController } from '../../src/modules/measurement/pilot-metrics.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => { result.statusCode = code; return result; });
  result.json = vi.fn((body: unknown) => { result.body = body; return body; });
  return result;
}

describe('pilot metrics controller', () => {
  it('returns explicit NOT_AVAILABLE snapshots for an empty cohort', async () => {
    const prisma: any = {
      enrollment: { findMany: vi.fn().mockResolvedValue([]) },
      learningJourneyEvent: { findMany: vi.fn() },
      completionDecision: { findMany: vi.fn() },
    };
    const controller = new PilotMetricsController(prisma);
    const res = response();

    await controller.getPilotMetrics({
      query: {}, headers: { 'x-trace-id': 'trace-metrics' }, method: 'GET', url: '/api/admin/pilot-metrics',
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.cohort.eligibleEnrollments).toBe(0);
    expect(res.body.data.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'activation_24h', status: 'NOT_AVAILABLE', value: null, numerator: null }),
      expect.objectContaining({ key: 'completion', status: 'NOT_AVAILABLE', value: null, numerator: null }),
    ]));
    expect(prisma.learningJourneyEvent.findMany).not.toHaveBeenCalled();
  });

  it('computes activation and completion from canonical events and decisions', async () => {
    const enrolledAt = new Date('2026-08-01T00:00:00.000Z');
    const prisma: any = {
      enrollment: { findMany: vi.fn().mockResolvedValue([{ id: 'enrollment-1', userId: 'student-1', courseId: 'course-1', enrolledAt, revokedAt: null }]) },
      learningJourneyEvent: { findMany: vi.fn().mockResolvedValue([
        { eventType: 'ENROLLMENT_ACTIVATED', entityId: 'enrollment-1', occurredAt: new Date('2026-08-01T01:00:00.000Z'), metadata: {} },
        { eventType: 'LEARNING_DAY_ACTIVE', entityId: 'enrollment-1', occurredAt: new Date('2026-08-08T01:00:00.000Z'), metadata: {} },
      ]) },
      completionDecision: { findMany: vi.fn().mockResolvedValue([{ enrollmentId: 'enrollment-1', outcome: 'COMPLETED', evaluatedAt: new Date('2026-08-10T00:00:00.000Z') }]) },
    };
    const controller = new PilotMetricsController(prisma);
    const res = response();

    await controller.getPilotMetrics({
      query: { from: '2026-08-01', to: '2026-08-31' }, headers: { 'x-trace-id': 'trace-metrics-ready' }, method: 'GET', url: '/api/admin/pilot-metrics',
    } as any, res);

    expect(res.body.data.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'activation_24h', status: 'AVAILABLE', numerator: 1, denominator: 1, value: 100 }),
      expect.objectContaining({ key: 'completion', status: 'AVAILABLE', numerator: 1, denominator: 1, value: 100 }),
    ]));
    expect(prisma.learningJourneyEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ occurredAt: expect.objectContaining({ lte: new Date('2026-08-31T00:00:00.000Z') }) }),
    }));
    expect(prisma.completionDecision.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ evaluatedAt: { lte: new Date('2026-08-31T00:00:00.000Z') } }),
    }));
  });

  it('rejects an inverted cohort window', async () => {
    const prisma: any = {
      enrollment: { findMany: vi.fn() },
      learningJourneyEvent: { findMany: vi.fn() },
      completionDecision: { findMany: vi.fn() },
    };
    const controller = new PilotMetricsController(prisma);
    const res = response();

    await controller.getPilotMetrics({
      query: { from: '2026-08-31', to: '2026-08-01' }, headers: { 'x-trace-id': 'trace-inverted' }, method: 'GET', url: '/api/admin/pilot-metrics',
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400 });
    expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
  });

  it('uses the first assessment practice and only activated learners for retention', async () => {
    const enrolledAt = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    const secondEnrolledAt = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    const prisma: any = {
      enrollment: { findMany: vi.fn().mockResolvedValue([
        { id: 'enrollment-1', userId: 'student-1', courseId: 'course-1', enrolledAt, revokedAt: null },
        { id: 'enrollment-2', userId: 'student-2', courseId: 'course-2', enrolledAt: secondEnrolledAt, revokedAt: null },
      ]) },
      learningJourneyEvent: { findMany: vi.fn().mockResolvedValue([
        { eventType: 'ENROLLMENT_ACTIVATED', entityId: 'enrollment-1', occurredAt: new Date(enrolledAt.getTime() + 60 * 60 * 1000), metadata: {} },
        { eventType: 'PRACTICE_STARTED', entityId: 'attempt-1', occurredAt: new Date(enrolledAt.getTime() + 2 * 60 * 60 * 1000), metadata: { enrollmentId: 'enrollment-1', requiresAssessment: true } },
        { eventType: 'PRACTICE_STARTED', entityId: 'attempt-2', occurredAt: new Date(enrolledAt.getTime() + 4 * 60 * 60 * 1000), metadata: { enrollmentId: 'enrollment-1', requiresAssessment: true } },
        { eventType: 'LEARNING_DAY_ACTIVE', entityId: 'enrollment-1', occurredAt: new Date(enrolledAt.getTime() + 8 * 24 * 60 * 60 * 1000), metadata: {} },
      ]) },
      completionDecision: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const controller = new PilotMetricsController(prisma);
    const res = response();

    await controller.getPilotMetrics({ query: {}, headers: {}, method: 'GET', url: '/api/admin/pilot-metrics' } as any, res);

    expect(res.body.data.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'median_time_to_practice_minutes', status: 'AVAILABLE', value: 120, numerator: 1, denominator: 1 }),
      expect.objectContaining({ key: 'retention_day_7_13', status: 'AVAILABLE', numerator: 1, denominator: 1, value: 100 }),
    ]));
  });
});
