import crypto from 'node:crypto';
import type {
  CompletionPolicySnapshot,
  CompletionOutcome,
  CompletionDecisionDto,
} from '@lms/types';

export interface EvaluateCompletionParams {
  enrollmentId: string;
  courseId: string;
  courseVersionId: string;
  policy: CompletionPolicySnapshot;
  completedLessonKeys: string[];
  passedAssessmentKeys: string[];
}

export function evaluateCourseCompletion(params: EvaluateCompletionParams): CompletionDecisionDto {
  const {
    enrollmentId,
    courseId,
    courseVersionId,
    policy,
    completedLessonKeys,
    passedAssessmentKeys,
  } = params;

  const completedLessonSet = new Set(completedLessonKeys);
  const passedAssessmentSet = new Set(passedAssessmentKeys);

  const missingRequirements: string[] = [];

  // Check required lessons
  for (const reqLesson of policy.requiredLessonKeys) {
    if (!completedLessonSet.has(reqLesson)) {
      missingRequirements.push(`MISSING_LESSON:${reqLesson}`);
    }
  }

  // Check required assessments
  for (const reqAssessment of policy.requiredAssessmentKeys) {
    if (!passedAssessmentSet.has(reqAssessment)) {
      missingRequirements.push(`MISSING_ASSESSMENT:${reqAssessment}`);
    }
  }

  const outcome: CompletionOutcome = missingRequirements.length === 0 ? 'COMPLETED' : 'INELIGIBLE';

  const rawFingerprintPayload = JSON.stringify({
    enrollmentId,
    courseId,
    courseVersionId,
    evaluatorVersion: policy.evaluatorVersion,
    policySchemaVersion: policy.schemaVersion,
    ...(policy.schemaVersion >= 2 ? {
      completionMode: policy.completionMode,
      certificateEligible: policy.certificateEligible === true,
    } : {}),
    requiredLessons: [...(policy.requiredLessonKeys || [])].sort(),
    requiredAssessments: [...(policy.requiredAssessmentKeys || [])].sort(),
    minPassScore: policy.minPassScore ?? null,
    outcome,
    completedLessons: Array.from(completedLessonSet).sort(),
    passedAssessments: Array.from(passedAssessmentSet).sort(),
  });

  const decisionFingerprint = crypto.createHash('sha256').update(rawFingerprintPayload).digest('hex');

  return {
    id: `decision-${crypto.randomUUID()}`,
    enrollmentId,
    courseId,
    courseVersionId,
    outcome,
    decisionFingerprint,
    completedLessonKeys,
    passedAssessmentKeys,
    missingRequirements,
    evaluatedAt: new Date().toISOString(),
  };
}

export function generateCertificateNumber(courseId: string, userId: string, salt = ''): string {
  const timestamp = new Date().getFullYear();
  const hash = crypto
    .createHash('sha256')
    .update(`${courseId}:${userId}:${salt}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `CERT-${timestamp}-${hash}`;
}
