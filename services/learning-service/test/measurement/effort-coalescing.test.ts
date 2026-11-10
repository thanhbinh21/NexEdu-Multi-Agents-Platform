import { describe, expect, it } from 'vitest';
import { coalesceActiveSeconds, computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEffortInterval,
} from '@lms/types';

describe('18-A2: Effort Interval Coalescing (M17-03)', () => {
  it('coalesces overlapping intervals so concurrent tabs do not inflate total active time', () => {
    const intervals: MeasurementEffortInterval[] = [
      {
        intervalId: 'int-1',
        subjectId: 'subj-1',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-tab-1',
        startTime: '2026-09-09T10:00:00.000Z',
        endTime: '2026-09-09T10:00:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
      // Tab 2 overlapping with Tab 1 from 10:00:10 to 10:00:40 (total real elapsed: 40s)
      {
        intervalId: 'int-2',
        subjectId: 'subj-1',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-tab-2',
        startTime: '2026-09-09T10:00:10.000Z',
        endTime: '2026-09-09T10:00:40.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const coalescedSec = coalesceActiveSeconds(intervals);
    // Real span from 10:00:00 to 10:00:40 is 40 seconds (not 60s!)
    expect(coalescedSec).toBe(40);
  });

  it('correctly handles distinct non-overlapping intervals across time', () => {
    const intervals: MeasurementEffortInterval[] = [
      {
        intervalId: 'int-1',
        subjectId: 'subj-1',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-09T10:00:00.000Z',
        endTime: '2026-09-09T10:00:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
      {
        intervalId: 'int-2',
        subjectId: 'subj-1',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-09T10:05:00.000Z',
        endTime: '2026-09-09T10:05:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const coalescedSec = coalesceActiveSeconds(intervals);
    expect(coalescedSec).toBe(60);
  });
});
