import { describe, it, expect } from 'vitest';
import type {
  CourseVersionDto,
  LessonVersionSnapshot,
  CompletionDecisionDto,
  CertificateDto,
  TranscriptDto,
} from '../src/index.js';

describe('Phase 2 Contracts and Invariant Types', () => {
  it('should enforce immutable structure for CourseVersion and typed lessons', () => {
    const lesson: LessonVersionSnapshot = {
      id: 'lesson-1',
      stableLessonKey: 'intro-lesson',
      title: 'Introduction to Architecture',
      order: 1,
      type: 'VIDEO',
      videoSource: 'UPLOAD',
      mediaAssetId: 'asset-123',
      videoUrl: null, // Immutable truth must not store ephemeral signed URL
      duration: 300,
      isRequired: true,
      isFree: true,
      completionRule: {
        type: 'WATCH_THRESHOLD',
        thresholdPercent: 80,
      },
    };

    const courseVersion: CourseVersionDto = {
      id: 'version-1',
      courseId: 'course-101',
      versionNumber: 1,
      status: 'PUBLISHED',
      title: 'System Design Mastery',
      price: 500000,
      level: 'INTERMEDIATE',
      promise: {
        outcomes: ['Understand Microservices', 'Master Event-driven architecture'],
        targetLearners: ['Backend Engineers', 'Tech Leads'],
        prerequisites: ['Basic Node.js'],
        workload: '10 hours',
        language: 'vi',
        completionSummary: 'Complete all 5 video lessons and pass the final assessment with >= 80%.',
      },
      completionPolicy: {
        schemaVersion: 1,
        evaluatorVersion: 'v2.0.0',
        requiredLessonKeys: ['intro-lesson'],
        requiredAssessmentKeys: ['final-quiz'],
        minPassScore: 80,
      },
      sections: [
        {
          id: 'section-1',
          stableSectionKey: 'module-1',
          title: 'Module 1: Foundations',
          order: 1,
          lessons: [lesson],
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString(),
    };

    expect(courseVersion.status).toBe('PUBLISHED');
    expect(courseVersion.sections[0].lessons[0].type).toBe('VIDEO');
    expect(courseVersion.sections[0].lessons[0].videoSource).toBe('UPLOAD');
    expect(courseVersion.completionPolicy.requiredLessonKeys).toContain('intro-lesson');
  });

  it('should validate CompletionDecision and Certificate structure', () => {
    const decision: CompletionDecisionDto = {
      id: 'decision-1',
      enrollmentId: 'enrollment-1',
      courseId: 'course-101',
      courseVersionId: 'version-1',
      outcome: 'COMPLETED',
      decisionFingerprint: 'sha256-fingerprint-abc',
      completedLessonKeys: ['intro-lesson'],
      passedAssessmentKeys: ['final-quiz'],
      missingRequirements: [],
      evaluatedAt: new Date().toISOString(),
    };

    const cert: CertificateDto = {
      id: 'cert-1',
      certificateNumber: 'CERT-2026-00129',
      userId: 'user-456',
      courseId: 'course-101',
      courseVersionId: 'version-1',
      enrollmentId: 'enrollment-1',
      completionDecisionId: decision.id,
      status: 'ISSUED',
      recipientName: 'Nguyen Van A',
      courseTitle: 'System Design Mastery',
      issuedAt: new Date().toISOString(),
    };

    expect(decision.outcome).toBe('COMPLETED');
    expect(cert.status).toBe('ISSUED');
    expect(cert.certificateNumber).toMatch(/^CERT-/);
  });

  it('should ensure Transcript contract distinguishes VERBATIM_TRANSCRIPT from AI_CONTEXT', () => {
    const verbatimTranscript: TranscriptDto = {
      id: 'trans-1',
      lessonVersionId: 'lesson-1',
      sourceType: 'AUTO_STT',
      contentKind: 'VERBATIM_TRANSCRIPT',
      reviewStatus: 'APPROVED',
      language: 'vi',
      fullText: 'Xin chao cac ban den voi khoa hoc.',
      contentHash: 'hash-12345',
      createdAt: new Date().toISOString(),
    };

    const aiContext: TranscriptDto = {
      id: 'trans-2',
      lessonVersionId: 'lesson-1',
      sourceType: 'AUTO_CONTEXT',
      contentKind: 'AI_CONTEXT',
      reviewStatus: 'PENDING',
      language: 'vi',
      fullText: 'Tom tat noi dung bai hoc ve kien truc he thong.',
      contentHash: 'hash-67890',
      createdAt: new Date().toISOString(),
    };

    expect(verbatimTranscript.contentKind).toBe('VERBATIM_TRANSCRIPT');
    expect(verbatimTranscript.reviewStatus).toBe('APPROVED');
    expect(aiContext.contentKind).toBe('AI_CONTEXT');
  });
});
