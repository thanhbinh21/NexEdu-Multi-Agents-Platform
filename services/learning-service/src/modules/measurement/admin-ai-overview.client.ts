import { fetchBounded, internalHeaders } from '@lms/nestjs-common';
import { z } from 'zod';

const adminAiOverviewSchema = z.object({
  totalOperatorTasks: z.number().int().nonnegative(),
  activeOperatorTasks: z.number().int().nonnegative(),
  completedOperatorTasks: z.number().int().nonnegative(),
  failedOperatorTasks: z.number().int().nonnegative(),
  totalUsageAttempts: z.number().int().nonnegative(),
  unknownUsageAttempts: z.number().int().nonnegative(),
  totalCompanionConversations: z.number().int().nonnegative(),
  recentTasks: z.array(z.object({
    id: z.string(),
    ownerId: z.string(),
    kind: z.string(),
    status: z.string(),
    executionMode: z.string(),
    taskRevision: z.number().int(),
    consentVersion: z.string(),
    acceptedAt: z.string(),
    updatedAt: z.string(),
  }).strict()),
  recentUsage: z.array(z.object({
    id: z.string(),
    taskId: z.string(),
    attemptNumber: z.number().int(),
    profileVersion: z.string(),
    status: z.string(),
    outcome: z.string().nullable(),
    reservedUsdMicros: z.string(),
    actualUsdMicros: z.string().nullable(),
    createdAt: z.string(),
    settledAt: z.string().nullable(),
  }).strict()),
  capturedAt: z.string(),
}).strict();

export type AdminAiOverview = z.infer<typeof adminAiOverviewSchema>;

export class AdminAiOverviewClientError extends Error {
  constructor(readonly statusCode = 503) {
    super(statusCode === 403 ? 'AI_OVERVIEW_FORBIDDEN' : 'AI_OVERVIEW_UNAVAILABLE');
    this.name = 'AdminAiOverviewClientError';
  }
}

export class AdminAiOverviewClient {
  private readonly baseUrl: string;

  constructor(baseUrl = process.env.AI_SERVICE_URL || 'http://localhost:3007') {
    this.baseUrl = baseUrl.replace(/\/$/u, '');
  }

  async get(actor: { userId: string; userRole: string; traceId: string }): Promise<AdminAiOverview> {
    const deadlineAt = Date.now() + 5_000;
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}/internal/admin/learning-overview`, {
        method: 'GET',
        headers: {
          ...internalHeaders('learning-service', actor.traceId),
          'x-user-id': actor.userId,
          'x-user-role': actor.userRole,
        },
      }, { deadlineAt, maxResponseBytes: 512 * 1024, dependency: 'ai-service', capability: 'owner-read' });
    } catch {
      throw new AdminAiOverviewClientError();
    }

    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch {
      throw new AdminAiOverviewClientError(response.status || 503);
    }
    if (!response.ok || !envelope || typeof envelope !== 'object' || Array.isArray(envelope)
      || (envelope as Record<string, unknown>).success !== true) {
      const status = response.status === 403 ? 403 : response.status >= 500 ? 503 : 503;
      throw new AdminAiOverviewClientError(status);
    }

    const parsed = adminAiOverviewSchema.safeParse((envelope as Record<string, unknown>).data);
    if (!parsed.success) throw new AdminAiOverviewClientError();
    return parsed.data;
  }
}
