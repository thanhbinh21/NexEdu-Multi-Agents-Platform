import { expect, it, vi } from 'vitest';
import { LearningController } from './learning.controller.js';
import { getCoursesAndVersionsBatch } from '../../infrastructure/clients/course-client.js';

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCoursesAndVersionsBatch: vi.fn(),
  getCourseVersionById: vi.fn().mockResolvedValue(null),
}));

it('keeps lesson links beyond eight reads and falls back only for missing or unrelated versions', async () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), completedAt: new Date(Date.now() - i * 1000),
    lessonVersionId: 'version-' + i, stableLessonKey: i === 0 ? 'key-0' : 'lesson:key-' + i,
    enrollment: { courseId: 'course-' + i, courseVersionId: 'v-' + i },
  }));
  const versions = Object.fromEntries(rows.slice(0, 11).map(({ enrollment, lessonVersionId, stableLessonKey }, i) => [
    enrollment.courseVersionId, {
      id: enrollment.courseVersionId, courseId: i === 10 ? 'other' : enrollment.courseId,
      title: 'Course', sections: [{ lessons: [{ id: lessonVersionId, stableLessonKey, title: 'Lesson ' + i }] }],
    },
  ]));
  vi.mocked(getCoursesAndVersionsBatch).mockResolvedValue({ courses: {}, versions });
  const empty = { findMany: async () => [] };
  const controller = new LearningController({
    learningJourneyEvent: empty, lessonCompletionEvidence: { findMany: async () => rows },
    lessonProgress: empty, creatorPathEnrollmentManifest: empty,
  } as never, {} as never);
  const response = await controller.getLearnerActivity({
    headers: {}, user: { userId: 'learner' }, query: {}, method: 'GET', url: '/api/learner-activity',
  } as never);
  expect(response).toMatchObject({ success: true, data: { total: 12, events: rows.map((_, i) => ({
    href: i < 10
      ? expect.stringContaining('/learn/course-' + i + '/lesson/key-' + i + '?')
      : expect.stringContaining('/learn/course-' + i + '?'),
  })) } });
  expect(getCoursesAndVersionsBatch).toHaveBeenCalledTimes(1);
});
