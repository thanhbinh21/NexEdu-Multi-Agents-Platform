import { z } from 'zod';

const ref = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);

export const researchReportReviewV1Schema = z.object({
  version: z.literal(1),
  action: z.enum(['ACCEPT', 'REFINE', 'RESEARCH_GAP']),
  criteria: z.array(z.object({
    goalId: ref,
    criterionId: ref,
    verdict: z.enum(['ANSWERED', 'PARTIAL', 'MISSING']),
    assertionIds: z.array(ref).max(80),
  }).strict()).min(1).max(64),
  unsupportedAssertionIds: z.array(ref).max(80),
  safeAssertionIds: z.array(ref).max(80).default([]),
  issues: z.array(z.object({
    issueId: ref,
    goalId: ref.optional(),
    criterionId: ref.optional(),
    assertionId: ref.optional(),
    code: z.enum(['GROUNDING', 'LANGUAGE', 'COVERAGE', 'ACTIONABILITY', 'CONTRADICTION', 'DISCLOSURE']),
    severity: z.enum(['CRITICAL', 'MAJOR', 'MINOR']),
    message: z.string().trim().min(1).max(500),
    repairAction: z.string().trim().min(1).max(500),
  }).strict()).max(24),
  researchGaps: z.array(z.object({
    goalId: ref,
    criterionIds: z.array(ref).min(1).max(8),
    queries: z.array(z.string().trim().min(2).max(160)).min(1).max(3),
  }).strict()).max(8),
}).strict().superRefine((review, ctx) => {
  if (review.action === 'ACCEPT' && (review.unsupportedAssertionIds.length || review.researchGaps.length
    || review.issues.some(issue => issue.severity !== 'MINOR') || review.criteria.some(item => item.verdict !== 'ANSWERED'))) {
    ctx.addIssue({ code: 'custom', path: ['action'], message: 'Acceptance cannot contain unresolved material issues' });
  }
  if (review.action === 'RESEARCH_GAP' && !review.researchGaps.length) {
    ctx.addIssue({ code: 'custom', path: ['researchGaps'], message: 'A research gap needs a bounded search target' });
  }
});

export type ResearchReportReviewV1 = z.infer<typeof researchReportReviewV1Schema>;
