import { z } from 'zod';

export const creatorPracticeSubmissionStatusSchema = z.enum(['SUBMITTED', 'PASSED', 'NEEDS_REVISION']);
export const creatorPracticeSubmissionReviewStatusSchema = z.enum(['PASSED', 'NEEDS_REVISION']);

const webLinkSchema = z.string().trim().min(1).max(2_000).url().refine((value) => {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Only credential-free HTTP(S) links are allowed.');

export const creatorPracticeSubmissionInputSchema = z.object({
  courseVersionId: z.string().trim().min(1).max(160),
  lessonVersionId: z.string().trim().min(1).max(160),
  textContent: z.string().trim().min(1).max(20_000).optional(),
  linkUrl: webLinkSchema.optional(),
}).strict().refine((value) => Boolean(value.textContent || value.linkUrl), {
  message: 'Provide a text answer or a link.',
});

export const creatorPracticeSubmissionReviewInputSchema = z.object({
  status: creatorPracticeSubmissionReviewStatusSchema,
  reviewNotes: z.string().trim().min(1).max(5_000).optional(),
  expectedUpdatedAt: z.string().datetime({ offset: true }),
}).strict().superRefine((value, context) => {
  if (value.status === 'NEEDS_REVISION' && !value.reviewNotes) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reviewNotes'],
      message: 'Feedback is required when requesting a revision.',
    });
  }
});

export const creatorPracticeSubmissionQueueQuerySchema = z.object({
  status: creatorPracticeSubmissionStatusSchema.optional().default('SUBMITTED'),
  limit: z.coerce.number().int().min(1).max(50).default(25),
  cursor: z.string().min(1).max(512).optional(),
}).strict();

export type CreatorPracticeSubmissionStatus = z.infer<typeof creatorPracticeSubmissionStatusSchema>;
export type CreatorPracticeSubmissionReviewStatus = z.infer<typeof creatorPracticeSubmissionReviewStatusSchema>;
export type CreatorPracticeSubmissionInput = z.infer<typeof creatorPracticeSubmissionInputSchema>;
export type CreatorPracticeSubmissionReviewInput = z.infer<typeof creatorPracticeSubmissionReviewInputSchema>;
export type CreatorPracticeSubmissionQueueQuery = z.infer<typeof creatorPracticeSubmissionQueueQuerySchema>;

export interface CreatorPracticeSubmissionDto {
  id: string;
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  attemptNumber: number;
  textContent: string | null;
  linkUrl: string | null;
  status: CreatorPracticeSubmissionStatus;
  reviewNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  updatedAt: string;
}

export interface CreatorPracticeSubmissionQueueItemDto extends CreatorPracticeSubmissionDto {
  practiceTitle: string;
  prompt: string;
  successCriteria: string[];
  courseTitle: string;
  learnerId: string;
  learnerName: string | null;
}

export interface CreatorPracticeSubmissionQueuePageDto {
  items: CreatorPracticeSubmissionQueueItemDto[];
  nextCursor: string | null;
}
