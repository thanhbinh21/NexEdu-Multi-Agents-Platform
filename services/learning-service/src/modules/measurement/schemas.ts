import { z } from 'zod';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementPopulationSubject,
  MeasurementOutcomeSpecification,
} from '@lms/types';

export const measurementRunManifestSchema = z.object({
  runId: z.string().trim().min(1, 'runId is required'),
  environmentAlias: z.string().trim().min(1, 'environmentAlias is required'),
  sourceRevision: z.string().trim().min(1, 'sourceRevision is required'),
  sourceDiffHash: z.string().trim().optional(),
  contentVersion: z.string().trim().min(1, 'contentVersion is required'),
  policyVersion: z.string().trim().min(1, 'policyVersion is required'),
  measurementDefinitionVersion: z.string().trim().min(1, 'measurementDefinitionVersion is required'),
  cutoffAt: z.string().datetime({ message: 'cutoffAt must be a valid ISO datetime string' }),
  createdAt: z.string().datetime({ message: 'createdAt must be a valid ISO datetime string' }),
});

export const measurementPopulationSubjectSchema = z.object({
  subjectId: z.string().trim().min(1, 'subjectId is required'),
  userId: z.string().trim().min(1, 'userId is required'),
  populationClass: z.enum(['FIXTURE', 'FORMATIVE', 'MAIN_STUDY', 'UNCLASSIFIED']),
  goalPlanIds: z.array(z.string().trim().min(1)).min(1, 'At least one goalPlanId is required per subject'),
  requirementVersion: z.string().trim().min(1).optional(),
  notes: z.string().optional(),
});

export const measurementPopulationManifestSchema = z.object({
  manifestVersion: z.string().trim().min(1, 'manifestVersion is required'),
  runId: z.string().trim().min(1, 'runId is required'),
  subjects: z.array(measurementPopulationSubjectSchema).min(1, 'At least one subject is required'),
}).superRefine((data, ctx) => {
  const subjectIds = new Set<string>();
  const userIds = new Set<string>();

  for (let i = 0; i < data.subjects.length; i++) {
    const s = data.subjects[i];
    if (subjectIds.has(s.subjectId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Duplicate subjectId found: "${s.subjectId}" at index ${i}`,
        path: ['subjects', i, 'subjectId'],
      });
    }
    subjectIds.add(s.subjectId);

    if (userIds.has(s.userId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Duplicate userId found: "${s.userId}" at index ${i}`,
        path: ['subjects', i, 'userId'],
      });
    }
    userIds.add(s.userId);
  }
});

export const measurementOutcomeSpecificationSchema = z.object({
  specificationId: z.string().trim().min(1),
  claimKey: z.string().trim().min(1),
  targetItemOrTaskKey: z.string().trim().min(1),
  rubricOrItemVersion: z.string().trim().min(1),
  purpose: z.enum(['DELAYED_RECALL', 'OUTCOME']),
  eligibilityRules: z.object({
    minWindowDays: z.number().int().nonnegative(),
    maxWindowDays: z.number().int().nonnegative().optional(),
    requiresDemonstratedPrior: z.boolean(),
  }).superRefine((rules, ctx) => {
    if (rules.maxWindowDays !== undefined && rules.maxWindowDays < rules.minWindowDays) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'maxWindowDays must be greater than or equal to minWindowDays' });
    }
  }),
});

export function validateRunManifest(data: unknown): { success: true; data: MeasurementRunManifest } | { success: false; error: string } {
  const res = measurementRunManifestSchema.safeParse(data);
  if (!res.success) {
    return {
      success: false,
      error: res.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
    };
  }
  return { success: true, data: res.data as MeasurementRunManifest };
}

export function validatePopulationManifest(data: unknown): { success: true; data: MeasurementPopulationManifest } | { success: false; error: string } {
  const res = measurementPopulationManifestSchema.safeParse(data);
  if (!res.success) {
    return {
      success: false,
      error: res.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
    };
  }
  return { success: true, data: res.data as MeasurementPopulationManifest };
}

export function validateOutcomeSpecifications(data: unknown): { success: true; data: MeasurementOutcomeSpecification[] } | { success: false; error: string } {
  const res = z.array(measurementOutcomeSpecificationSchema).min(1).safeParse(data);
  if (!res.success) {
    return {
      success: false,
      error: res.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
    };
  }
  return { success: true, data: res.data as MeasurementOutcomeSpecification[] };
}

export function validateManifestPair(
  runManifestData: unknown,
  populationManifestData: unknown,
): { success: true; runManifest: MeasurementRunManifest; populationManifest: MeasurementPopulationManifest } | { success: false; error: string } {
  const runRes = validateRunManifest(runManifestData);
  if (!runRes.success) return { success: false, error: `Invalid Run Manifest: ${runRes.error}` };

  const popRes = validatePopulationManifest(populationManifestData);
  if (!popRes.success) return { success: false, error: `Invalid Population Manifest: ${popRes.error}` };

  if (runRes.data.runId !== popRes.data.runId) {
    return {
      success: false,
      error: `runId mismatch: Run manifest has "${runRes.data.runId}" but population manifest has "${popRes.data.runId}"`,
    };
  }

  return {
    success: true,
    runManifest: runRes.data,
    populationManifest: popRes.data,
  };
}
