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
    }, 'CREATOR')).toBe('/creator/studio/qa?courseId=course-123&questionId=question-456&lessonId=lesson-789');
  });

  it('uses the Creator Q&A inbox and omits malformed identifiers', () => {
    expect(resolveNotificationTarget({
      type: 'QA_QUESTION_CREATED',
      metadata: { courseId: '../external', questionId: 'question-456', route: '/learn/forbidden' },
    }, 'CREATOR')).toBe('/creator/studio/qa?questionId=question-456');
  });

  it('does not send a Q&A notification to a learner-only route for non-owner roles', () => {
    expect(resolveNotificationTarget({
      type: 'QA_QUESTION_CREATED',
      metadata: { courseId: 'course-123', questionId: 'question-456', route: '/learn/course-123' },
    }, 'STUDENT')).toBe('/dashboard');
  });

  it('keeps exact Path and version context for author follow-up notifications', () => {
    const notification = { type: 'QA_FOLLOW_UP_CREATED', metadata: { courseId: 'course-1', questionId: 'question-1', courseVersionId: 'version-1', creatorPathId: 'path-1', creatorPathRevision: 2 } };
    const route = resolveNotificationTarget(notification, 'CREATOR');
    const query = new URL(route, 'http://localhost').searchParams;
    expect(query.get('courseVersionId')).toBe('version-1');
    expect(query.get('creatorPathId')).toBe('path-1');
    expect(query.get('creatorPathRevision')).toBe('2');
    expect(resolveNotificationTarget(notification, 'STUDENT')).toBe('/dashboard');
  });
});
