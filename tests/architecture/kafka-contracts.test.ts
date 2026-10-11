import { describe, expect, it } from 'vitest';
import { QaAnswerCreatedSchema, QaQuestionCreatedSchema } from '../../packages/kafka-client/src/index';

describe('Kafka question and answer event contracts', () => {
  it('accepts public question events with course-version lineage', () => {
    expect(QaQuestionCreatedSchema.safeParse({
      question_id: 'question-1',
      actor_user_id: 'student-1',
      recipient_user_id: 'instructor-1',
      course_id: '22222222-2222-4222-8222-222222222222',
      course_version_id: '33333333-3333-4333-8333-333333333333',
      lesson_id: 'lesson-1',
      title: 'How do retry boundaries work?',
      created_at: '2026-09-25T10:00:00.000Z',
    }).success).toBe(true);
  });

  it('rejects malformed course identity and timestamps before outbox enqueue', () => {
    const result = QaAnswerCreatedSchema.safeParse({
      answer_id: 'answer-1',
      question_id: 'question-1',
      actor_user_id: 'instructor-1',
      recipient_user_id: 'student-1',
      course_id: 'legacy-course-id',
      created_at: 'not-a-timestamp',
    });
    expect(result.success).toBe(false);
  });
});
