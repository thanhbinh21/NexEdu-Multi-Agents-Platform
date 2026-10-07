import { z } from 'zod';

export const SubmitQuizDtoSchema = z.object({
  sessionId: z.string().uuid('Invalid sessionId format, must be UUID'),
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(50),
});

export type SubmitQuizDto = z.infer<typeof SubmitQuizDtoSchema>;

export const QuizHistoryQuerySchema = z.object({
  courseId: z.string().optional(),
  quizType: z.enum(['LESSON_CHECK', 'FINAL_COURSE']).optional(),
});

export type QuizHistoryQuery = z.infer<typeof QuizHistoryQuerySchema>;

export const CheckQuizPassedInternalQuerySchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  courseId: z.string().min(1, 'courseId is required'),
});

export type CheckQuizPassedInternalQuery = z.infer<typeof CheckQuizPassedInternalQuerySchema>;

const AssessmentChoiceSchema = z.object({
  key: z.string().trim().min(1).max(20),
  text: z.string().trim().min(1).max(2000),
});

const AssessmentItemSchema = z.object({
  itemKey: z.string().trim().min(1).max(100),
  prompt: z.string().trim().min(1).max(10000),
  choices: z.array(AssessmentChoiceSchema).min(2).max(10),
  correctKey: z.string().trim().min(1).max(20),
  rationale: z.string().trim().max(10000).optional(),
  points: z.number().int().min(1).max(1000).default(1),
});

const AssessmentSourceReferenceSchema = z.object({
  title: z.string().trim().min(1).max(300),
  uri: z.string().trim().url().max(2000),
  version: z.string().trim().min(1).max(100),
  reviewedAt: z.string().datetime().optional(),
});

export const CreateAssessmentSchema = z.object({
  courseId: z.string().trim().min(1),
  scope: z.enum(['LESSON', 'FINAL_COURSE']).default('FINAL_COURSE'),
  purpose: z.enum(['COURSE_COMPLETION', 'KNOWLEDGE_CHECK']).default('COURSE_COMPLETION'),
  contentUnitKey: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/).optional(),
  conceptKeys: z.array(z.string().trim().min(1).max(160)).max(100).default([]),
  skillKeys: z.array(z.string().trim().min(1).max(160)).max(100).default([]),
  definitionVersion: z.string().trim().min(1).max(100).default('v1'),
  sourceReferences: z.array(AssessmentSourceReferenceSchema).max(100).default([]),
  lessonId: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(5000).optional(),
  passScore: z.number().int().min(0).max(100).default(80),
  attemptLimit: z.number().int().min(1).max(100).default(3),
  retryDelaySec: z.number().int().min(0).max(2_592_000).default(0),
  timeLimitSec: z.number().int().min(60).max(86_400).optional(),
  feedbackPolicy: z.enum(['IMMEDIATE', 'ON_SUBMIT', 'AFTER_PASS']).default('ON_SUBMIT'),
  items: z.array(AssessmentItemSchema).min(1).max(200),
}).superRefine((value, context) => {
  if (value.scope === 'LESSON' && !value.lessonId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['lessonId'], message: 'lessonId is required for LESSON scope' });
  }
  if (value.purpose === 'KNOWLEDGE_CHECK') {
    if (!value.contentUnitKey) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['contentUnitKey'], message: 'contentUnitKey is required for KNOWLEDGE_CHECK' });
    }
    if (value.conceptKeys.length === 0 && value.skillKeys.length === 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['conceptKeys'], message: 'At least one conceptKey or skillKey is required for KNOWLEDGE_CHECK' });
    }
    if (value.sourceReferences.length === 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceReferences'], message: 'Versioned sourceReferences are required for KNOWLEDGE_CHECK' });
    }
  }
  const itemKeys = new Set<string>();
  value.items.forEach((item, index) => {
    if (itemKeys.has(item.itemKey)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'itemKey'], message: 'itemKey must be unique' });
    }
    itemKeys.add(item.itemKey);
    const choiceKeys = new Set(item.choices.map((choice) => choice.key));
    if (choiceKeys.size !== item.choices.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'choices'], message: 'choice keys must be unique' });
    }
    if (!choiceKeys.has(item.correctKey)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'correctKey'], message: 'correctKey must reference a choice' });
    }
  });
});

export const StartAssessmentAttemptSchema = z.object({
  assessmentVersionId: z.string().trim().min(1),
});

export const KnowledgeCheckQuerySchema = z.object({
  courseId: z.string().trim().min(1),
  contentUnitKey: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/),
});

export const AssessmentReferenceQuerySchema = z.object({
  courseId: z.string().trim().min(1),
});

export const SaveAssessmentAnswerSchema = z.object({
  itemKey: z.string().trim().min(1).max(100),
  selectedKey: z.string().trim().min(1).max(20),
  revision: z.number().int().min(0),
});

const GoalPackObjectiveReferenceSchema = z.object({
  versionId: z.string().trim().min(1).max(160),
  courseId: z.string().trim().min(1).max(160),
  courseVersionId: z.string().trim().min(1).max(160),
  unitKeys: z.array(z.string().trim().min(1).max(120)).min(1).max(50),
  itemKeys: z.array(z.string().trim().min(1).max(120)).min(1).max(50),
});

export const UpdateAssessmentDraftSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  purpose: z.enum(['COURSE_COMPLETION', 'KNOWLEDGE_CHECK']).default('COURSE_COMPLETION'),
  contentUnitKey: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/).optional(),
  conceptKeys: z.array(z.string().trim().min(1).max(160)).max(100).default([]),
  skillKeys: z.array(z.string().trim().min(1).max(160)).default([]),
  definitionVersion: z.string().trim().min(1).max(100).default('v1'),
  sourceReferences: z.array(AssessmentSourceReferenceSchema).max(100).default([]),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(5000).optional(),
  passScore: z.number().int().min(0).max(100).default(80),
  attemptLimit: z.number().int().min(1).max(100).default(3),
  retryDelaySec: z.number().int().min(0).max(2_592_000).default(0),
  timeLimitSec: z.number().int().min(60).max(86_400).optional(),
  feedbackPolicy: z.enum(['IMMEDIATE', 'ON_SUBMIT', 'AFTER_PASS']).default('ON_SUBMIT'),
  items: z.array(AssessmentItemSchema).min(1).max(200),
}).superRefine((value, context) => {
  if (value.purpose === 'KNOWLEDGE_CHECK') {
    if (!value.contentUnitKey) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['contentUnitKey'], message: 'contentUnitKey is required for KNOWLEDGE_CHECK' });
    }
    if (value.conceptKeys.length === 0 && value.skillKeys.length === 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['conceptKeys'], message: 'At least one conceptKey or skillKey is required for KNOWLEDGE_CHECK' });
    }
    if (value.sourceReferences.length === 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceReferences'], message: 'Versioned sourceReferences are required for KNOWLEDGE_CHECK' });
    }
  }
  const itemKeys = new Set<string>();
  value.items.forEach((item, index) => {
    if (itemKeys.has(item.itemKey)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'itemKey'], message: 'itemKey must be unique' });
    }
    itemKeys.add(item.itemKey);
    const choiceKeys = new Set(item.choices.map((choice) => choice.key));
    if (choiceKeys.size !== item.choices.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'choices'], message: 'choice keys must be unique' });
    }
    if (!choiceKeys.has(item.correctKey)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'correctKey'], message: 'correctKey must reference a choice' });
    }
  });
});

// Optional for older clients; when supplied, publish is pinned to the revision
// the author reviewed. The service still uses its loaded timestamp as a CAS for
// compatibility with clients that have not sent this field yet.
export const PublishAssessmentSchema = z.object({
  expectedUpdatedAt: z.string().datetime().optional(),
});

const GoalPackPracticalReferenceSchema = z.object({
  definitionId: z.string().trim().min(1).max(160),
  rubricKeys: z.array(z.string().trim().min(1).max(120)).min(1).max(50),
  goalId: z.string().trim().min(1).max(80).optional(),
});

const GoalPackRetrievalReferenceSchema = z.object({
  definitionId: z.string().trim().min(1).max(160),
  itemIds: z.array(z.string().trim().min(1).max(160)).min(1).max(50),
});

export const GoalPackProducerPreflightSchema = z.object({
  objective: z.array(GoalPackObjectiveReferenceSchema).max(200).default([]),
  practical: z.array(GoalPackPracticalReferenceSchema).max(200).default([]),
  retrieval: z.array(GoalPackRetrievalReferenceSchema).max(200).default([]),
});

export type GoalPackProducerPreflightDto = z.infer<typeof GoalPackProducerPreflightSchema>;

export type CreateAssessmentDto = z.infer<typeof CreateAssessmentSchema>;
export type UpdateAssessmentDraftDto = z.infer<typeof UpdateAssessmentDraftSchema>;
export type PublishAssessmentDto = z.infer<typeof PublishAssessmentSchema>;
export type SaveAssessmentAnswerDto = z.infer<typeof SaveAssessmentAnswerSchema>;
