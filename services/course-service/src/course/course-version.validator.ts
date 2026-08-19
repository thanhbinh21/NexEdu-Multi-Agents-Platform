import { z } from 'zod';
import type { CoursePromise, CompletionPolicySnapshot } from '@lms/types';

export const CoursePromiseSchema = z.object({
  outcomes: z.array(z.string().min(1)).min(1, 'Phải có ít nhất 1 outcome'),
  targetLearners: z.array(z.string().min(1)).min(1, 'Phải có ít nhất 1 đối tượng người học'),
  prerequisites: z.array(z.string()).default([]),
  workload: z.string().min(1, 'Phải nêu rõ thời lượng ước tính'),
  language: z.string().default('vi'),
  completionSummary: z.string().min(5, 'Phải có tóm tắt điều kiện hoàn thành'),
  accessibilitySummary: z.string().optional(),
});

export const LessonCompletionRuleSchema = z.object({
  type: z.enum(['WATCH_THRESHOLD', 'ACKNOWLEDGE', 'ASSESSMENT_PASS']),
  thresholdPercent: z.number().min(1).max(100).optional(),
});

export const CompletionPolicySnapshotSchema = z.object({
  schemaVersion: z.number().int().default(1),
  evaluatorVersion: z.string().default('v2.0.0'),
  requiredLessonKeys: z.array(z.string()),
  requiredAssessmentKeys: z.array(z.string()).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
});

export function validateCoursePromise(data: unknown): CoursePromise {
  return CoursePromiseSchema.parse(data);
}

export function validateCompletionPolicy(data: unknown): CompletionPolicySnapshot {
  return CompletionPolicySnapshotSchema.parse(data);
}
