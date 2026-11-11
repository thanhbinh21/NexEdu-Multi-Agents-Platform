export const LEARNING_JOURNEY_EVENT_TYPES = [
  'ENROLLMENT_ACTIVATED',
  'PRACTICE_STARTED',
  'PRACTICE_SUBMITTED',
  'COURSE_COMPLETED',
  'CREATOR_CONTENT_STARTED',
  'CREATOR_CONTENT_COMPLETED',
  'CREATOR_PATH_CONTENT_STARTED',
  'LEARNING_DAY_ACTIVE',
] as const;

export type LearningJourneyEventType = typeof LEARNING_JOURNEY_EVENT_TYPES[number];

export type LearningJourneyEventInput = {
  userId: string;
  goalPlanId?: string | null;
  eventType: LearningJourneyEventType;
  entityType?: string | null;
  entityId?: string | null;
  dedupeKey: string;
  occurredAt?: Date;
  metadata?: Record<string, unknown>;
};

export async function recordLearningJourneyEvent(client: any, input: LearningJourneyEventInput) {
  return client.learningJourneyEvent.upsert({
    where: { dedupeKey: input.dedupeKey },
    update: {},
    create: {
      userId: input.userId,
      goalPlanId: input.goalPlanId ?? null,
      eventType: input.eventType,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      dedupeKey: input.dedupeKey,
      occurredAt: input.occurredAt ?? new Date(),
      metadata: input.metadata ?? {},
    },
  });
}

export type MetricSnapshotInput = {
  key: string;
  rule: string;
  numerator: number;
  denominator: number;
  capturedAt: Date;
  value?: number | null;
};

export function buildMetricSnapshot(input: MetricSnapshotInput) {
  if (input.denominator <= 0) {
    return {
      key: input.key,
      status: 'NOT_AVAILABLE' as const,
      value: null,
      numerator: null,
      denominator: 0,
      rule: input.rule,
      capturedAt: input.capturedAt.toISOString(),
    };
  }

  return {
    key: input.key,
    status: 'AVAILABLE' as const,
    value: input.value ?? Math.round((input.numerator / input.denominator) * 10000) / 100,
    numerator: input.numerator,
    denominator: input.denominator,
    rule: input.rule,
    capturedAt: input.capturedAt.toISOString(),
  };
}
