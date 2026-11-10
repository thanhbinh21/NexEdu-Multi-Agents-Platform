import { describe, expect, it } from 'vitest';
import {
  deriveLearnerReportStatus,
  matchesLearnerReportFilter,
  normalizeLearnerReportQuery,
  type LearnerReportRow,
} from '../../src/modules/learning/learner-report.js';

const baseRow: LearnerReportRow = {
  userId: 'student-1',
  name: 'Nguyễn Văn A',
  email: 'vana@example.com',
  completionOutcome: 'IN_PROGRESS',
  revokedAt: null,
  lastActivityAt: new Date('2026-08-20T00:00:00.000Z'),
  passedAssessmentCount: 0,
  requiredAssessmentCount: 1,
};

describe('learner report filters', () => {
  it('normalizes bounded query values and preserves the server-owned defaults', () => {
    expect(normalizeLearnerReportQuery({ page: '0', pageSize: '500', inactiveDays: '999', search: '  Nguyen  ', status: 'stalled' })).toEqual({
      page: 1,
      pageSize: 100,
      inactiveDays: 90,
      search: 'Nguyen',
      status: 'stalled',
      attention: 'all',
    });
  });

  it('derives stalled and assessment-needed independently from completion percentage', () => {
    expect(deriveLearnerReportStatus(baseRow, new Date('2026-09-05T00:00:00.000Z'))).toBe('stalled');
    expect(matchesLearnerReportFilter(baseRow, { status: 'assessment-needed', attention: 'all', search: '', inactiveDays: 14 }, new Date('2026-09-05T00:00:00.000Z'))).toBe(true);
  });

  it('does not classify a canonical completed learner as stalled or assessment-needed', () => {
    const completed = { ...baseRow, completionOutcome: 'COMPLETED' as const, passedAssessmentCount: 1 };
    expect(deriveLearnerReportStatus(completed, new Date('2026-08-31T00:00:00.000Z'))).toBe('completed');
    expect(matchesLearnerReportFilter(completed, { status: 'stalled', attention: 'all', search: '', inactiveDays: 14 }, new Date('2026-08-31T00:00:00.000Z'))).toBe(false);
    expect(matchesLearnerReportFilter(completed, { status: 'assessment-needed', attention: 'all', search: '', inactiveDays: 14 }, new Date('2026-08-31T00:00:00.000Z'))).toBe(false);
  });
});
