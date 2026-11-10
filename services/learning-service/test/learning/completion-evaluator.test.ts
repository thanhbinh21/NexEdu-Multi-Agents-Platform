import { describe, it, expect } from 'vitest';
import {
  evaluateCourseCompletion,
  generateCertificateNumber,
} from '../../src/modules/learning/completion-evaluator.js';
import type { CompletionPolicySnapshot } from '@lms/types';

describe('Completion Evaluator & Reconciler (P2-08)', () => {
  const samplePolicy: CompletionPolicySnapshot = {
    schemaVersion: 1,
    evaluatorVersion: 'v2.0.0',
    requiredLessonKeys: ['lesson-1', 'lesson-2', 'lesson-3'],
    requiredAssessmentKeys: ['final-quiz'],
    minPassScore: 80,
  };

  it('should return INELIGIBLE when required lesson or assessment is missing', () => {
    const decision = evaluateCourseCompletion({
      enrollmentId: 'enrollment-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      policy: samplePolicy,
      completedLessonKeys: ['lesson-1', 'lesson-2'], // missing lesson-3
      passedAssessmentKeys: ['final-quiz'],
    });

    expect(decision.outcome).toBe('INELIGIBLE');
    expect(decision.missingRequirements).toContain('MISSING_LESSON:lesson-3');
  });

  it('should return COMPLETED when all policy requirements are satisfied regardless of event ordering', () => {
    // Sequence A: Passed assessment first, then finished lessons
    const decisionA = evaluateCourseCompletion({
      enrollmentId: 'enrollment-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      policy: samplePolicy,
      completedLessonKeys: ['lesson-1', 'lesson-2', 'lesson-3'],
      passedAssessmentKeys: ['final-quiz'],
    });

    // Sequence B: Finished lessons first, then passed assessment
    const decisionB = evaluateCourseCompletion({
      enrollmentId: 'enrollment-1',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      policy: samplePolicy,
      completedLessonKeys: ['lesson-3', 'lesson-2', 'lesson-1'],
      passedAssessmentKeys: ['final-quiz'],
    });

    expect(decisionA.outcome).toBe('COMPLETED');
    expect(decisionB.outcome).toBe('COMPLETED');
    expect(decisionA.decisionFingerprint).toBe(decisionB.decisionFingerprint);
    expect(decisionA.decisionFingerprint).toBe('6ed204ba7484ac0eed6000c020375f8526ff539d56a9dd80b05b424a5611611a');
  });

  it('should generate valid certificate numbers', () => {
    const certNumber = generateCertificateNumber('course-1', 'user-1');
    expect(certNumber).toMatch(/^CERT-\d{4}-[A-F0-9]{8}$/);
  });

  it('completes a declared content-only version from required reading while retaining old assessment requirements', () => {
    const input = { enrollmentId: 'new-enrollment', courseId: 'free-course', courseVersionId: 'content-version', completedLessonKeys: samplePolicy.requiredLessonKeys, passedAssessmentKeys: [] };
    const contentPolicy: CompletionPolicySnapshot = { ...samplePolicy, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [] };
    expect(evaluateCourseCompletion({ ...input, policy: contentPolicy }).outcome).toBe('COMPLETED');
    const historical = evaluateCourseCompletion({ ...input, courseVersionId: 'historical-version', policy: samplePolicy });
    expect(historical.outcome).toBe('INELIGIBLE');
    expect(historical.missingRequirements).toContain('MISSING_ASSESSMENT:final-quiz');
  });
});
