import { describe, it, expect } from 'vitest';
import {
  validateCoursePromise,
  validateCompletionPolicy,
} from '../../src/course/course-version.validator.js';

describe('Course Version Validators (P2-02)', () => {
  it('should validate structured course promise', () => {
    const validPromise = {
      outcomes: ['Build scalable APIs', 'Understand Microservices'],
      targetLearners: ['Backend Developers'],
      prerequisites: ['Basic JavaScript / TypeScript'],
      workload: '15 hours',
      language: 'vi',
      completionSummary: 'Complete all required lessons and assessments.',
    };

    const parsed = validateCoursePromise(validPromise);
    expect(parsed.outcomes).toHaveLength(2);
    expect(parsed.workload).toBe('15 hours');
  });

  it('should accept valid support promise and instructor relevance statement', () => {
    const validPromise = {
      outcomes: ['Build scalable APIs'],
      targetLearners: ['Backend Developers'],
      prerequisites: ['Basic JavaScript'],
      workload: '10 hours',
      language: 'vi',
      completionSummary: 'Complete all required lessons.',
      supportPromise: {
        hasDirectSupport: true,
        supportedTypes: ['QA_QUESTION', 'PRACTICAL_REVIEW'],
        expectedResponseWindowHours: 48,
        supportTermsSummary: 'Giải đáp bài tập trong tab Q&A',
      },
      instructorRelevanceStatement: '5 năm kinh nghiệm backend NestJS thực tế tại các dự án enterprise.',
    };

    const parsed = validateCoursePromise(validPromise);
    expect(parsed.supportPromise?.hasDirectSupport).toBe(true);
    expect(parsed.supportPromise?.expectedResponseWindowHours).toBe(48);
    expect(parsed.instructorRelevanceStatement).toContain('NestJS');
  });

  it('should reject promise without outcomes or target learners', () => {
    expect(() =>
      validateCoursePromise({
        outcomes: [],
        targetLearners: [],
        workload: '5 hours',
        completionSummary: 'Short summary',
      }),
    ).toThrow();
  });

  it('should validate completion policy snapshot', () => {
    const policy = {
      schemaVersion: 1,
      evaluatorVersion: 'v2.0.0',
      requiredLessonKeys: ['lesson-1', 'lesson-2'],
      requiredAssessmentKeys: ['quiz-1'],
      minPassScore: 80,
    };

    const parsed = validateCompletionPolicy(policy);
    expect(parsed.requiredLessonKeys).toEqual(['lesson-1', 'lesson-2']);
    expect(parsed.minPassScore).toBe(80);
  });
});
