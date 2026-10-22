import { describe, expect, it } from 'vitest';
import { resolveNotificationTarget } from './notification-target';

describe('resolveNotificationTarget', () => {
  it('routes Creator Q&A notifications to the Q&A inbox even when stored metadata has the old learner route', () => {
    expect(resolveNotificationTarget({
      type: 'QA_QUESTION_CREATED',
      metadata: {
        courseId: 'course-123',
        questionId: 'question-456',
        lessonId: 'lesson-789',
        route: '/learn/course-123/lesson/lesson-789',
      },
    }, 'CREATOR')).toBe('/instructor/qa?courseId=course-123&questionId=question-456');
  });

  it('uses the same Q&A inbox for legacy Instructors and omits malformed identifiers', () => {
    expect(resolveNotificationTarget({
      type: 'QA_QUESTION_CREATED',
      metadata: { courseId: '../external', questionId: 'question-456', route: '/learn/forbidden' },
    }, 'INSTRUCTOR')).toBe('/instructor/qa?questionId=question-456');
  });

  it('does not send a Q&A notification to a learner-only route for non-owner roles', () => {
    expect(resolveNotificationTarget({
      type: 'QA_QUESTION_CREATED',
      metadata: { courseId: 'course-123', questionId: 'question-456', route: '/learn/course-123' },
    }, 'STUDENT')).toBe('/dashboard');
  });
});
