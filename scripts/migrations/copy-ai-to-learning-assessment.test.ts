import { describe, it, expect } from 'vitest';
import { transformAiQuizToAssessmentSession } from './copy-ai-to-learning-assessment.js';

describe('AI to Learning Assessment Session Data Migration Transformer (IMP-022)', () => {
  it('should map AiQuizSession fields to AssessmentSession correctly without data loss', () => {
    const rawAiSession = {
      id: 'session-uuid-1',
      user_id: 'user-uuid-1',
      course_id: 'course-uuid-1',
      lesson_id: 'lesson-uuid-1',
      quiz_type: 'LESSON',
      status: 'SUBMITTED',
      questions_client: [{ question: 'What is 1+1?' }],
      correct_data: [{ question: 'What is 1+1?', correctIndex: 1 }],
      context_snapshot: { key: 'val' },
      quality_report: { score: 95 },
      score: 100,
      total_questions: 1,
      correct_answers: 1,
      submitted_at: new Date('2026-08-15T12:00:00Z'),
      expires_at: new Date('2026-08-15T12:30:00Z'),
      created_at: new Date('2026-08-15T11:55:00Z'),
    };

    const transformed = transformAiQuizToAssessmentSession(rawAiSession);

    expect(transformed.id).toBe('session-uuid-1');
    expect(transformed.userId).toBe('user-uuid-1');
    expect(transformed.courseId).toBe('course-uuid-1');
    expect(transformed.lessonId).toBe('lesson-uuid-1');
    expect(transformed.quizType).toBe('LESSON');
    expect(transformed.status).toBe('SUBMITTED');
    expect(transformed.questions).toEqual([{ question: 'What is 1+1?' }]);
    expect(transformed.correctData).toEqual([{ question: 'What is 1+1?', correctIndex: 1 }]);
    expect(transformed.contextSnapshot).toEqual({ key: 'val' });
    expect(transformed.qualityReport).toEqual({ score: 95 });
    expect(transformed.score).toBe(100);
    expect(transformed.totalQ).toBe(1);
    expect(transformed.correctQ).toBe(1);
    expect(transformed.submittedAt).toEqual(new Date('2026-08-15T12:00:00Z'));
  });

  it('should handle null lesson_id and null submitted_at for pending session', () => {
    const rawAiSession = {
      id: 'session-uuid-2',
      user_id: 'user-uuid-1',
      course_id: 'course-uuid-1',
      lesson_id: null,
      quiz_type: 'FINAL_COURSE',
      status: 'PENDING',
      questions_client: [],
      correct_data: [],
      context_snapshot: null,
      quality_report: null,
      score: null,
      total_questions: 5,
      correct_answers: null,
      submitted_at: null,
      expires_at: new Date('2026-08-15T12:30:00Z'),
      created_at: new Date('2026-08-15T12:00:00Z'),
    };

    const transformed = transformAiQuizToAssessmentSession(rawAiSession);

    expect(transformed.lessonId).toBeNull();
    expect(transformed.submittedAt).toBeNull();
    expect(transformed.score).toBeNull();
    expect(transformed.correctQ).toBeNull();
    expect(transformed.quizType).toBe('FINAL_COURSE');
  });
});
