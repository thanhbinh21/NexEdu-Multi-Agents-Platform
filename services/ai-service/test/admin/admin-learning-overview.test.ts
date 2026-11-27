import { describe, expect, it, vi } from 'vitest';
import { AdminGuard, InternalGuard, verifyAdminCapability } from '@lms/nestjs-common';
import { readAdminLearningOverview } from '../../src/admin/admin-learning-overview.js';
import { InternalAdminLearningOverviewController } from '../../src/admin/internal-admin-learning-overview.controller.js';

vi.mock('@lms/nestjs-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/nestjs-common')>();
  return { ...actual, verifyAdminCapability: vi.fn() };
});

describe('readAdminLearningOverview', () => {
  it('returns current AI-owned counts and bounded recent metadata using the Web DTO shape', async () => {
    const acceptedAt = new Date('2026-11-27T01:02:03.000Z');
    const updatedAt = new Date('2026-11-27T02:03:04.000Z');
    const createdAt = new Date('2026-11-27T03:04:05.000Z');
    const settledAt = new Date('2026-11-27T04:05:06.000Z');
    const prisma = {
      learningOperatorTask: {
        count: vi.fn()
          .mockResolvedValueOnce(9)
          .mockResolvedValueOnce(2)
          .mockResolvedValueOnce(5)
          .mockResolvedValueOnce(2),
        findMany: vi.fn().mockResolvedValue([{
          id: 'task-1', ownerId: 'learner-1', kind: 'SKILLS', status: 'COMPLETED',
          executionMode: 'OPERATOR', taskRevision: 3, consentVersion: 'consent.v1', acceptedAt, updatedAt,
        }]),
      },
      learningOperatorUsageAttempt: {
        count: vi.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(1),
        findMany: vi.fn().mockResolvedValue([{
          id: 'attempt-1', taskId: 'task-1', attemptNumber: 2, profileVersion: 'profile.v2', status: 'SETTLED',
          outcome: 'SUCCEEDED', reservedUsdMicros: 123n, actualUsdMicros: 91n, createdAt, settledAt,
        }]),
      },
      learningCompanionConversation: { count: vi.fn().mockResolvedValue(6) },
    };

    const overview = await readAdminLearningOverview(prisma as never, new Date('2026-11-27T05:06:07.000Z'));

    expect(overview).toEqual({
      totalOperatorTasks: 9,
      activeOperatorTasks: 2,
      completedOperatorTasks: 5,
      failedOperatorTasks: 2,
      totalUsageAttempts: 4,
      unknownUsageAttempts: 1,
      totalCompanionConversations: 6,
      recentTasks: [{
        id: 'task-1', ownerId: 'learner-1', kind: 'SKILLS', status: 'COMPLETED', executionMode: 'OPERATOR',
        taskRevision: 3, consentVersion: 'consent.v1', acceptedAt: acceptedAt.toISOString(), updatedAt: updatedAt.toISOString(),
      }],
      recentUsage: [{
        id: 'attempt-1', taskId: 'task-1', attemptNumber: 2, profileVersion: 'profile.v2', status: 'SETTLED',
        outcome: 'SUCCEEDED', reservedUsdMicros: '123', actualUsdMicros: '91', createdAt: createdAt.toISOString(), settledAt: settledAt.toISOString(),
      }],
      capturedAt: '2026-11-27T05:06:07.000Z',
    });
    expect(prisma.learningOperatorTask.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
    expect(prisma.learningOperatorUsageAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
  });
});

describe('InternalAdminLearningOverviewController', () => {
  it('refuses reads when the initiating admin lacks the AI read grant', async () => {
    vi.mocked(verifyAdminCapability).mockResolvedValue({ allowed: false, code: 403, message: 'denied' });
    const prisma = {} as never;
    const controller = new InternalAdminLearningOverviewController(prisma);
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn((body: unknown) => body),
    };

    const result = await controller.getLearningOverview({
      userId: 'admin-1',
      headers: { 'x-user-id': 'admin-1', 'x-trace-id': 'trace-1' },
    }, response);

    expect(verifyAdminCapability).toHaveBeenCalledWith({ caller: 'ai-service', userId: 'admin-1', capability: 'ai.read', traceId: 'trace-1' });
    expect(response.status).toHaveBeenCalledWith(403);
    expect(result).toMatchObject({ success: false, code: 403, data: null, trace_id: 'trace-1' });
    expect(Reflect.getMetadata('internal_scopes', InternalAdminLearningOverviewController.prototype.getLearningOverview))
      .toEqual(['ai:admin-learning:read']);
    expect(Reflect.getMetadata('__guards__', InternalAdminLearningOverviewController))
      .toEqual(expect.arrayContaining([InternalGuard, AdminGuard]));
  });
});
