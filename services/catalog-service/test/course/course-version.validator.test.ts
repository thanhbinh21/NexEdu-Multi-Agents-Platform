import { describe, it, expect } from 'vitest';
import {
  validateCoursePromise,
  validateCompletionPolicy,
  validateCreatorContent,
} from '../../src/modules/curriculum/domain/course-version.validator.js';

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

  it('requires scope for included Q&A without inventing a response-time SLA', () => {
    const promise = {
      outcomes: ['Explain bounded retries'], targetLearners: ['Web developers'], prerequisites: [],
      workload: 'One short lesson', language: 'vi', completionSummary: 'Read the lesson and pass the check.',
      supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'], supportTermsSummary: 'Hỏi đáp về nội dung khóa học.' },
    };
    expect(validateCoursePromise(promise).supportPromise?.expectedResponseWindowHours).toBeUndefined();
    expect(() => validateCoursePromise({ ...promise, supportPromise: { ...promise.supportPromise, supportTermsSummary: undefined } }))
      .toThrow('Included Q&A support requires an explicit support promise and terms');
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

  it('accepts a structured single-video bundle with versioned source attribution', () => {
    const content = validateCreatorContent({
      schemaVersion: 1,
      format: 'SINGLE_VIDEO',
      primaryLessonKey: 'lesson:lesson-1',
      tips: ['Start with a bounded retry budget.'],
      resources: [{ key: 'sample', title: 'Code sample', kind: 'CODE', uri: 'https://example.test/sample' }],
      sources: [{ title: 'HTTP Semantics', uri: 'https://example.test/semantics', owner: 'Example', version: 'v2', locator: 'Retry', accessedAt: '2026-10-07T00:00:00.000Z' }],
      support: { mode: 'NONE' },
    });
    expect(content.resources[0]).toMatchObject({ key: 'sample', kind: 'CODE' });
    expect(content.sources[0]).toMatchObject({ owner: 'Example', version: 'v2', locator: 'Retry' });
  });

  it.each(['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', 'https://user:pass@example.test/path'])(
    'rejects unsafe Creator resource URI %s', (uri) => {
      expect(() => validateCreatorContent({
        schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [],
        resources: [{ key: 'unsafe', title: 'Unsafe', kind: 'LINK', uri }], sources: [], support: { mode: 'NONE' },
      })).toThrow();
    },
  );

  it.each([
    'https://cdn.example.test/manual.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=temporary&X-Amz-Signature=secret',
    'https://storage.googleapis.test/manual.pdf?X-Goog-Signature=secret&X-Goog-Expires=600',
    'https://cdn.example.test/manual.pdf?Policy=encoded&Signature=secret&Key-Pair-Id=temporary',
    'https://account.blob.core.windows.net/manual.pdf?sv=2025-01-01&se=2026-10-07&sp=r&sig=secret',
    'https://s3.example.test/manual.pdf?AWSAccessKeyId=temporary&Expires=123&Signature=secret',
  ])('rejects transient signed Creator resource URL %s', (uri) => {
    expect(() => validateCreatorContent({
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [],
      resources: [{ key: 'signed', title: 'Temporary file URL', kind: 'FILE', uri }], sources: [], support: { mode: 'NONE' },
    })).toThrow();
  });

  it('rejects transient signed URLs in source references too', () => {
    expect(() => validateCreatorContent({
      schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [],
      sources: [{ title: 'Temporary source URL', uri: 'https://storage.googleapis.test/source?X-Goog-Signature=secret' }],
      support: { mode: 'NONE' },
    })).toThrow();
  });

  it('rejects duplicate resource keys and undeclared NONE support terms', () => {
    const base = { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], sources: [] };
    expect(() => validateCreatorContent({
      ...base,
      resources: [
        { key: 'same', title: 'One', kind: 'LINK', uri: 'https://example.test/one' },
        { key: 'same', title: 'Two', kind: 'LINK', uri: 'https://example.test/two' },
      ],
      support: { mode: 'NONE' },
    })).toThrow('Resource keys must be unique');
    expect(() => validateCreatorContent({ ...base, resources: [], support: { mode: 'NONE', termsSummary: 'Creator Q&A' } }))
      .toThrow('NONE support cannot declare included channels or terms');
  });
});
