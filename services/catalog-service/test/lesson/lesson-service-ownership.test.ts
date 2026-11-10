import { beforeEach, describe, expect, it, vi } from 'vitest';

const authoring = vi.hoisted(() => ({ withCourseDraftLock: vi.fn() }));
vi.mock('../../src/modules/curriculum/application/course-authoring-command.js', () => authoring);

import { LessonService } from '../../src/modules/curriculum/application/lesson.service.js';

describe('LessonService course ownership', () => {
  const tx = {
    lesson: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    course: { update: vi.fn() },
  };
  const prisma = { $transaction: vi.fn() };
  const service = new LessonService(prisma as never);
  const input = {
    courseId: 'creator-course', chapterId: 'foreign-chapter', lessonId: 'foreign-lesson',
    actor: { userId: 'creator', userRole: 'CREATOR' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((work: (transaction: typeof tx) => Promise<unknown>) => work(tx));
    authoring.withCourseDraftLock.mockResolvedValue({ nextRevision: 1, editorIds: ['creator'], course: {} });
    tx.lesson.findFirst.mockResolvedValue(null);
  });

  it.each([
    ['update', () => service.update({ ...input, data: {} })],
    ['delete', () => service.delete(input)],
  ])('scopes %s lookup to the locked course', async (_operation, operation) => {
    await expect(operation()).rejects.toThrow('Lesson not found');

    expect(tx.lesson.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ chapter: { courseId: input.courseId } }),
    }));
    expect(tx.lesson.update).not.toHaveBeenCalled();
    expect(tx.lesson.updateMany).not.toHaveBeenCalled();
  });
});
