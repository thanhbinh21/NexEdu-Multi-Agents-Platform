import { describe, it, expect } from 'vitest';
import {
  computeEvidenceHash,
  validateLessonCompletionEvidence,
} from '../../src/modules/learning/lesson-evidence.js';

describe('Lesson Completion Evidence & Validation (P2-07)', () => {
  it('should validate watch threshold for VIDEO lessons', () => {
    const rule = { type: 'WATCH_THRESHOLD' as const, thresholdPercent: 80 };

    const insufficient = validateLessonCompletionEvidence(rule, {
      watchedSeconds: 70,
      totalDuration: 100,
    });
    expect(insufficient.isSatisfied).toBe(false);
    expect(insufficient.reason).toContain('Watch threshold not met');

    const satisfied = validateLessonCompletionEvidence(rule, {
      watchedSeconds: 85,
      totalDuration: 100,
    });
    expect(satisfied.isSatisfied).toBe(true);
  });

  it('should validate acknowledgment for ARTICLE lessons', () => {
    const rule = { type: 'ACKNOWLEDGE' as const };

    const unacknowledged = validateLessonCompletionEvidence(rule, {
      acknowledged: false,
    });
    expect(unacknowledged.isSatisfied).toBe(false);

    const acknowledged = validateLessonCompletionEvidence(rule, {
      acknowledged: true,
    });
    expect(acknowledged.isSatisfied).toBe(true);
  });

  it('should generate deterministic evidence hashes', () => {
    const hash1 = computeEvidenceHash('enroll-1', 'lesson-1', 'WATCH_THRESHOLD', { watched: 300 });
    const hash2 = computeEvidenceHash('enroll-1', 'lesson-1', 'WATCH_THRESHOLD', { watched: 300 });
    const hash3 = computeEvidenceHash('enroll-1', 'lesson-1', 'WATCH_THRESHOLD', { watched: 350 });

    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hash3);
  });
});
