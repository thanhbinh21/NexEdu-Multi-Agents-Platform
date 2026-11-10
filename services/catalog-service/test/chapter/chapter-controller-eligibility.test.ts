import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);

import { ChapterController } from '../../src/modules/curriculum/api/chapter.controller.js';

function responseMock() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

describe('Course chapter Creator eligibility boundary', () => {
  const prisma = {
    course: { findUnique: vi.fn() },
    chapter: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.course.findUnique.mockResolvedValue({ instructorId: 'creator-1' });
    prisma.chapter.findFirst.mockResolvedValue(null);
    prisma.chapter.create.mockResolvedValue({ id: 'chapter-1' });
    prisma.chapter.update.mockResolvedValue({ id: 'chapter-1' });
    prisma.chapter.delete.mockResolvedValue({ id: 'chapter-1' });
    prisma.$transaction.mockResolvedValue([]);
    auth.checkCreatorMutationEligibility.mockResolvedValue({
      allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation',
    });
  });

  it.each(['createChapter', 'updateChapter', 'deleteChapter', 'reorderChapters'] as const)(
    'blocks %s when the Creator credential is revoked', async (method) => {
      const res = responseMock();
      const req = {
        headers: { 'x-trace-id': `trace-${method}` },
        params: { courseId: 'course-1', chapterId: 'chapter-1' },
        user: { userId: 'creator-1', userRole: 'CREATOR' },
        body: { title: 'Chapter title', chapters: [] },
      };

      await new ChapterController(prisma as never)[method](req as never, res);

      expect(auth.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', `trace-${method}`);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(prisma.chapter.create).not.toHaveBeenCalled();
      expect(prisma.chapter.update).not.toHaveBeenCalled();
      expect(prisma.chapter.delete).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );
});
