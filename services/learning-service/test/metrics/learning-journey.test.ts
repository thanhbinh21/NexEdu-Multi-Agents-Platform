import { describe, expect, it, vi } from 'vitest';
import { buildMetricSnapshot, recordLearningJourneyEvent } from '../../src/modules/measurement/learning-journey.js';

describe('learning journey metrics contracts', () => {
  it('returns NOT_AVAILABLE instead of a fake zero when the denominator is empty', () => {
    expect(buildMetricSnapshot({
      key: 'activation_24h',
      rule: 'canonical activation event within 24h / eligible enrollments',
      numerator: 0,
      denominator: 0,
      capturedAt: new Date('2026-08-31T00:00:00.000Z'),
    })).toMatchObject({ key: 'activation_24h', status: 'NOT_AVAILABLE', value: null, numerator: null, denominator: 0 });
  });

  it('computes a percentage only from a reliable cohort', () => {
    expect(buildMetricSnapshot({
      key: 'activation_24h',
      rule: 'canonical activation event within 24h / eligible enrollments',
      numerator: 3,
      denominator: 4,
      capturedAt: new Date('2026-08-31T00:00:00.000Z'),
    })).toMatchObject({ status: 'AVAILABLE', value: 75, numerator: 3, denominator: 4 });
  });

  it('deduplicates a server-owned event by its stable key', async () => {
    const upsert = vi.fn().mockResolvedValue({ id: 'event-1' });
    const result = await recordLearningJourneyEvent({ learningJourneyEvent: { upsert } }, {
      userId: 'student-1',
      eventType: 'ENROLLMENT_ACTIVATED',
      entityType: 'ENROLLMENT',
      entityId: 'enrollment-1',
      dedupeKey: 'enrollment-1:ENROLLMENT_ACTIVATED',
      metadata: { courseId: 'course-1' },
    });

    expect(result).toEqual({ id: 'event-1' });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'enrollment-1:ENROLLMENT_ACTIVATED' },
      update: {},
    }));
  });
});
