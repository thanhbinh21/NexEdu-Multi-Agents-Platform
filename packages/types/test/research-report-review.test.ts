import { expect, it } from 'vitest';
import { researchReportReviewV1Schema } from '../src/research-report-review.js';

it('accepts actionable criterion review and rejects contradictory acceptance or unbounded output', () => {
  const review = { version: 1, action: 'REFINE', criteria: [{ goalId: 'backend', criterionId: 'backend:criterion-1',
    verdict: 'MISSING', assertionIds: [] }], unsupportedAssertionIds: [], researchGaps: [], issues: [{
    issueId: 'missing-api', goalId: 'backend', criterionId: 'backend:criterion-1', code: 'COVERAGE',
    severity: 'MAJOR', message: 'The report does not explain API boundaries.', repairAction: 'Explain API responsibilities and data flow.' }],
  };
  expect(researchReportReviewV1Schema.safeParse(review).success).toBe(true);
  expect(researchReportReviewV1Schema.safeParse({ ...review, action: 'ACCEPT' }).success).toBe(false);
  expect(researchReportReviewV1Schema.safeParse({ ...review, issues: Array(25).fill(review.issues[0]) }).success).toBe(false);
  expect(researchReportReviewV1Schema.safeParse({ ...review, version: 2 }).success).toBe(false);
});

it('requires a concrete research gap and preserves clean acceptance', () => {
  const clean = { version: 1, action: 'ACCEPT', criteria: [{ goalId: 'g1', criterionId: 'g1:criterion-1',
    verdict: 'ANSWERED', assertionIds: ['a1'] }], unsupportedAssertionIds: [], issues: [], researchGaps: [] };
  expect(researchReportReviewV1Schema.safeParse(clean).success).toBe(true);
  expect(researchReportReviewV1Schema.safeParse({ ...clean, criteria: [] }).success).toBe(false);
  expect(researchReportReviewV1Schema.safeParse({ ...clean, action: 'RESEARCH_GAP' }).success).toBe(false);
  expect(researchReportReviewV1Schema.safeParse({ ...clean, unsupportedAssertionIds: ['a1'] }).success).toBe(false);
});
