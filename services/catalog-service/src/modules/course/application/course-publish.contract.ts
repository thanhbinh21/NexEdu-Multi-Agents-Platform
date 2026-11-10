import { z } from 'zod';
import { CoursePromiseSchema, CourseOutcomeMappingSchema } from '../../curriculum/domain/course-version.validator.js';

export const publishCourseSchema = z.object({
  commandId: z.string().min(1).optional(),
  submissionId: z.string().min(1).optional(),
  expectedRevision: z.number().int().min(0).optional(),
  expectedDraftRevision: z.number().int().min(0).optional(),
  completionMode: z.enum(['CONTENT_ONLY', 'ASSESSED']).optional(),
  thumbnail: z.string().url().optional(),
  promise: CoursePromiseSchema.optional(),
  requiredAssessmentKeys: z.array(z.string().min(1)).default([]),
  minPassScore: z.number().min(0).max(100).optional(),
  outcomeMappings: z.array(CourseOutcomeMappingSchema).optional(),
  expectedSourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

export type PublishCourseRequest = z.infer<typeof publishCourseSchema>;
