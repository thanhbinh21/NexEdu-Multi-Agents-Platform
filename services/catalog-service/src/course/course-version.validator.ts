import { UnprocessableEntityException } from '@nestjs/common';
import { z } from 'zod';
import type { CoursePromise, CompletionPolicySnapshot, CreatorContentSnapshot } from '@lms/types';

const TRANSIENT_RESOURCE_QUERY_PARAMS = new Set([
  'x-amz-algorithm', 'x-amz-credential', 'x-amz-date', 'x-amz-expires',
  'x-amz-signedheaders', 'x-amz-signature', 'x-amz-security-token',
  'x-goog-algorithm', 'x-goog-credential', 'x-goog-date', 'x-goog-expires',
  'x-goog-signedheaders', 'x-goog-signature',
  'signature', 'key-pair-id', 'policy', 'awsaccesskeyid', 'googleaccessid', 'expires', 'token', 'access_token', 'auth_token',
  'sv', 'se', 'sp', 'sr', 'sig', 'sip', 'spr', 'st', 'skoid', 'sktid', 'skt', 'ske', 'sks', 'skv',
  'sdd', 'saoid', 'suoid', 'scid', 'rscc', 'rscd', 'rsce', 'rscl', 'rsct',
]);

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && !url.username
      && !url.password
      && ![...url.searchParams.keys()].some((key) => {
        const normalized = key.toLowerCase();
        return TRANSIENT_RESOURCE_QUERY_PARAMS.has(normalized)
          || normalized.startsWith('x-amz-')
          || normalized.startsWith('x-goog-')
          || normalized.startsWith('cloudfront-');
      });
  } catch {
    return false;
  }
}

const SafeHttpUrlSchema = z.string().trim().url().refine(isSafeHttpUrl, 'Only safe HTTP(S) URLs are accepted');

export const CreatorResourceSchema = z.object({
  key: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(240),
  kind: z.enum(['FILE', 'CODE', 'LINK']),
  description: z.string().max(2_000).optional(),
  uri: SafeHttpUrlSchema.optional(),
  mediaAssetId: z.string().uuid().optional(),
}).strict().superRefine((resource, context) => {
  if (Boolean(resource.uri) === Boolean(resource.mediaAssetId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Each resource needs exactly one safe URL or canonical media asset ID' });
  }
  if (resource.kind === 'LINK' && !resource.uri) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['uri'], message: 'Link resources require a safe HTTP(S) URL' });
  }
});

export const ContentSourceReferenceSchema = z.object({
  title: z.string().trim().min(1).max(240),
  uri: SafeHttpUrlSchema,
  owner: z.string().trim().min(1).max(240).optional(),
  version: z.string().trim().min(1).max(120).optional(),
  locator: z.string().trim().min(1).max(500).optional(),
  accessedAt: z.string().datetime().optional(),
}).strict();

export const CreatorContentSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  format: z.literal('SINGLE_VIDEO'),
  primaryLessonKey: z.string().trim().min(1).max(200),
  tips: z.array(z.string().trim().min(1).max(2_000)).max(50),
  resources: z.array(CreatorResourceSchema).max(100),
  sources: z.array(ContentSourceReferenceSchema).max(100),
  support: z.object({
    mode: z.enum(['NONE', 'INCLUDED']),
    types: z.array(z.literal('QA_QUESTION')).max(1).optional(),
    termsSummary: z.string().trim().min(1).max(2_000).optional(),
  }).strict(),
}).strict().superRefine((content, context) => {
  const keys = content.resources.map((resource) => resource.key);
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['resources'], message: 'Resource keys must be unique' });
  }
  if (content.support.mode === 'INCLUDED'
    && (!content.support.types?.includes('QA_QUESTION') || !content.support.termsSummary?.trim())) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['support'], message: 'Included support needs an explicit Q&A type and terms' });
  }
  if (content.support.mode === 'NONE' && (content.support.types?.length || content.support.termsSummary)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['support'], message: 'NONE support cannot declare included channels or terms' });
  }
});

export const CourseSupportPromiseSchema = z.object({
  hasDirectSupport: z.boolean(),
  supportedTypes: z.array(z.enum(['QA_QUESTION', 'PRACTICAL_REVIEW', 'COMMUNITY_DISCUSSION'])).optional(),
  expectedResponseWindowHours: z.number().int().min(1).nullable().optional(),
  supportTermsSummary: z.string().max(2_000).optional(),
  exclusions: z.array(z.string().max(500)).optional(),
});

export const CoursePromiseSchema = z.object({
  outcomes: z.array(z.string().min(1)),
  targetLearners: z.array(z.string().min(1)).min(1, 'Phải có ít nhất 1 đối tượng người học'),
  prerequisites: z.array(z.string()).default([]),
  workload: z.string().min(1, 'Phải nêu rõ thời lượng ước tính'),
  guidedLearningMinutes: z.number().int().min(0).nullable().optional(),
  optionalPracticeMinutes: z.number().int().min(0).nullable().optional(),
  language: z.string().default('vi'),
  completionSummary: z.string().min(5, 'Phải có tóm tắt điều kiện hoàn thành'),
  accessibilitySummary: z.string().optional(),
  supportPromise: CourseSupportPromiseSchema.nullable().optional(),
  instructorRelevanceStatement: z.string().max(2_000).nullable().optional(),
});

export const LessonCompletionRuleSchema = z.object({
  type: z.enum(['WATCH_THRESHOLD', 'ACKNOWLEDGE', 'ASSESSMENT_PASS']),
  thresholdPercent: z.number().min(1).max(100).optional(),
});

export const CourseOutcomeMappingSchema = z.object({
  outcome: z.string().trim().min(1),
  lessonKeys: z.array(z.string().trim().min(1)).min(1),
  assessmentVersionIds: z.array(z.string().trim().min(1)),
  assessmentEvidence: z.array(z.object({
    assessmentVersionId: z.string().trim().min(1),
    itemKeys: z.array(z.string().trim().min(1)).min(1),
  })).default([]),
});

export const CompletionPolicySnapshotSchema = z.object({
  completionMode: z.enum(['CONTENT_ONLY', 'ASSESSED']).optional(),
  schemaVersion: z.number().int().default(1),
  evaluatorVersion: z.string().default('v2.0.0'),
  requiredLessonKeys: z.array(z.string()),
  requiredAssessmentKeys: z.array(z.string()).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
  outcomeMappings: z.array(CourseOutcomeMappingSchema).optional(),
  supportPromise: CourseSupportPromiseSchema.nullable().optional(),
  instructorRelevanceStatement: z.string().max(2_000).nullable().optional(),
  certificateEligible: z.boolean().optional(),
});

export function validateCreatorContent(data: unknown): CreatorContentSnapshot {
  return CreatorContentSnapshotSchema.parse(data);
}

export function validateCoursePromise(data: unknown, options: { allowEmptyOutcomes?: boolean } = {}): CoursePromise {
  const parsed = CoursePromiseSchema.parse(data);
  if (!options.allowEmptyOutcomes && parsed.outcomes.length === 0) throw new UnprocessableEntityException('Course promise requires at least one outcome');
  if (parsed.targetLearners.length === 0) throw new UnprocessableEntityException('Course promise requires at least one target learner');
  if (!parsed.workload.trim()) throw new UnprocessableEntityException('Course promise requires an estimated workload');
  if (parsed.completionSummary.trim().length < 5) throw new UnprocessableEntityException('Course promise requires a completion summary');
  if (parsed.supportPromise?.supportedTypes?.includes('QA_QUESTION')
    && (!parsed.supportPromise.hasDirectSupport || !parsed.supportPromise.supportTermsSummary?.trim())) {
    throw new UnprocessableEntityException('Included Q&A support requires an explicit support promise and terms');
  }
  return parsed;
}

export function validateCompletionPolicy(data: unknown): CompletionPolicySnapshot {
  const parsed = CompletionPolicySnapshotSchema.parse(data);
  if (parsed.schemaVersion >= 2 && parsed.certificateEligible === undefined) {
    throw new UnprocessableEntityException('New completion policies must declare certificate eligibility');
  }
  return parsed;
}

export function hasUsableLessonContent(content: string | null | undefined): boolean {
  if (!content) return false;
  const visibleText = content
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&(?:[a-z]+|#\d+|#x[\da-f]+);/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return visibleText.length > 0;
}
