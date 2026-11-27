import type { PrismaService } from '../infrastructure/prisma/prisma.service.js';

export interface AdminLearningOverview {
  totalOperatorTasks: number;
  activeOperatorTasks: number;
  completedOperatorTasks: number;
  failedOperatorTasks: number;
  totalUsageAttempts: number;
  unknownUsageAttempts: number;
  totalCompanionConversations: number;
  recentTasks: Array<{
    id: string;
    ownerId: string;
    kind: string;
    status: string;
    executionMode: string;
    taskRevision: number;
    consentVersion: string;
    acceptedAt: string;
    updatedAt: string;
  }>;
  recentUsage: Array<{
    id: string;
    taskId: string;
    attemptNumber: number;
    profileVersion: string;
    status: string;
    outcome: string | null;
    reservedUsdMicros: string;
    actualUsdMicros: string | null;
    createdAt: string;
    settledAt: string | null;
  }>;
  capturedAt: string;
}

export async function readAdminLearningOverview(prisma: PrismaService, capturedAt = new Date()): Promise<AdminLearningOverview> {
  const [
    totalOperatorTasks,
    activeOperatorTasks,
    completedOperatorTasks,
    failedOperatorTasks,
    totalUsageAttempts,
    unknownUsageAttempts,
    totalCompanionConversations,
    recentTasksRaw,
    recentUsageRaw,
  ] = await Promise.all([
    prisma.learningOperatorTask.count(),
    prisma.learningOperatorTask.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
    prisma.learningOperatorTask.count({ where: { status: 'COMPLETED' } }),
    prisma.learningOperatorTask.count({ where: { status: { in: ['FAILED', 'CANCELLED', 'HELD'] } } }),
    prisma.learningOperatorUsageAttempt.count(),
    prisma.learningOperatorUsageAttempt.count({ where: { status: 'UNKNOWN' } }),
    prisma.learningCompanionConversation.count(),
    prisma.learningOperatorTask.findMany({
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: 20,
      select: {
        id: true,
        ownerId: true,
        kind: true,
        status: true,
        executionMode: true,
        taskRevision: true,
        consentVersion: true,
        acceptedAt: true,
        updatedAt: true,
      },
    }),
    prisma.learningOperatorUsageAttempt.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
      select: {
        id: true,
        taskId: true,
        attemptNumber: true,
        profileVersion: true,
        status: true,
        outcome: true,
        reservedUsdMicros: true,
        actualUsdMicros: true,
        createdAt: true,
        settledAt: true,
      },
    }),
  ]);

  return {
    totalOperatorTasks,
    activeOperatorTasks,
    completedOperatorTasks,
    failedOperatorTasks,
    totalUsageAttempts,
    unknownUsageAttempts,
    totalCompanionConversations,
    recentTasks: recentTasksRaw.map((task) => ({
      ...task,
      acceptedAt: task.acceptedAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    })),
    recentUsage: recentUsageRaw.map((attempt) => ({
      ...attempt,
      reservedUsdMicros: attempt.reservedUsdMicros.toString(),
      actualUsdMicros: attempt.actualUsdMicros?.toString() ?? null,
      createdAt: attempt.createdAt.toISOString(),
      settledAt: attempt.settledAt?.toISOString() ?? null,
    })),
    capturedAt: capturedAt.toISOString(),
  };
}
