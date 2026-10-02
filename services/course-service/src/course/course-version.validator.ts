import { z } from 'zod';
import type { CoursePromise, CompletionPolicySnapshot } from '@lms/types';

export const CourseSupportPromiseSchema = z.object({
  hasDirectSupport: z.boolean(),
  supportedTypes: z.array(z.enum(['QA_QUESTION', 'PRACTICAL_REVIEW', 'COMMUNITY_DISCUSSION'])).optional(),
  expectedResponseWindowHours: z.number().int().min(1).nullable().optional(),
  supportTermsSummary: z.string().max(2_000).optional(),
  exclusions: z.array(z.string().max(500)).optional(),
});

export const CoursePromiseSchema = z.object({
  outcomes: z.array(z.string().min(1)).min(1, 'Phải có ít nhất 1 outcome'),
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
  assessmentVersionIds: z.array(z.string().trim().min(1)).min(1),
  assessmentEvidence: z.array(z.object({
    assessmentVersionId: z.string().trim().min(1),
    itemKeys: z.array(z.string().trim().min(1)).min(1),
  })).default([]),
});

export const CompletionPolicySnapshotSchema = z.object({
  schemaVersion: z.number().int().default(1),
  evaluatorVersion: z.string().default('v2.0.0'),
  requiredLessonKeys: z.array(z.string()),
  requiredAssessmentKeys: z.array(z.string()).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
  outcomeMappings: z.array(CourseOutcomeMappingSchema).optional(),
  supportPromise: CourseSupportPromiseSchema.nullable().optional(),
  instructorRelevanceStatement: z.string().max(2_000).nullable().optional(),
});

export function validateCoursePromise(data: unknown): CoursePromise {
  return CoursePromiseSchema.parse(data);
}

export function validateCompletionPolicy(data: unknown): CompletionPolicySnapshot {
  return CompletionPolicySnapshotSchema.parse(data);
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
