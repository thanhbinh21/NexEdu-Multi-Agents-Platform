/**
 * One-off audited data-copy transformer and migration script
 * from ai_quiz_sessions (ai_db) to assessment_sessions (learning_db).
 */

export interface RawAiQuizSession {
  id: string;
  user_id: string;
  course_id: string;
  lesson_id: string | null;
  quiz_type: string;
  status: string;
  questions_client: unknown;
  correct_data: unknown;
  context_snapshot: unknown | null;
  quality_report: unknown | null;
  score: number | null;
  total_questions: number;
  correct_answers: number | null;
  submitted_at: Date | null;
  expires_at: Date;
  created_at: Date;
}

export interface TransformedAssessmentSession {
  id: string;
  userId: string;
  courseId: string;
  lessonId: string | null;
  quizType: string;
  status: string;
  questions: unknown;
  correctData: unknown;
  contextSnapshot: unknown | null;
  qualityReport: unknown | null;
  score: number | null;
  totalQ: number;
  correctQ: number | null;
  submittedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

export function transformAiQuizToAssessmentSession(raw: RawAiQuizSession): TransformedAssessmentSession {
  return {
    id: raw.id,
    userId: raw.user_id,
    courseId: raw.course_id,
    lessonId: raw.lesson_id ?? null,
    quizType: raw.quiz_type || 'LESSON',
    status: raw.status || 'PENDING',
    questions: raw.questions_client,
    correctData: raw.correct_data,
    contextSnapshot: raw.context_snapshot ?? null,
    qualityReport: raw.quality_report ?? null,
    score: raw.score ?? null,
    totalQ: raw.total_questions,
    correctQ: raw.correct_answers ?? null,
    submittedAt: raw.submitted_at ?? null,
    expiresAt: raw.expires_at,
    createdAt: raw.created_at,
  };
}
