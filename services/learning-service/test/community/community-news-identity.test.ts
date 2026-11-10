import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityService } from '../../src/modules/community/community.service.js';

const { getTechnologyOpportunityById, getUsersBatch } = vi.hoisted(() => ({
  getTechnologyOpportunityById: vi.fn(),
  getUsersBatch: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn(),
  getTechnologyOpportunityById,
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ getUsersBatch }));

describe('Community NEWS context identity', () => {
  let prisma: any;
  let service: CommunityService;

  beforeEach(() => {
    vi.clearAllMocks();
    getUsersBatch.mockResolvedValue({});
    prisma = { question: { create: vi.fn().mockResolvedValue({ id: 'thread-1', userId: 'learner-1', answers: [] }) } };
    service = new CommunityService(prisma);
  });

  it('rejects new threads attached to an archived NEWS identity', async () => {
    getTechnologyOpportunityById.mockResolvedValue({ id: 'news-1', status: 'ARCHIVED', archived: true, availableForNewContext: false });

    const result = await service.create({
      title: 'Thảo luận về nguồn cũ', content: 'Tôi muốn hỏi về nguồn tin đã hết hạn.',
      kind: 'QUESTION', contextType: 'NEWS', contextId: 'news-1',
    }, { userId: 'learner-1', role: 'STUDENT' });

    expect(result).toEqual({ error: 'CONTEXT_NOT_FOUND' });
    expect(prisma.question.create).not.toHaveBeenCalled();
  });

  it('keeps existing NEWS ids on thread presentation without revalidating their availability', async () => {
    const thread = {
      id: 'thread-1', userId: 'learner-1', title: 'Nguồn đã lưu trữ', content: 'Thảo luận lưu lịch sử nguồn cũ.',
      kind: 'DISCUSSION', topicKey: null, tags: [], courseId: null, contextType: 'NEWS', contextId: 'news-1',
      lockedAt: null, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'), answers: [],
    };
    prisma.question.findMany = vi.fn().mockResolvedValue([thread]);
    prisma.question.count = vi.fn().mockResolvedValue(1);
    getTechnologyOpportunityById.mockResolvedValue({ id: 'news-1', status: 'ARCHIVED', archived: true, availableForNewContext: false });

    const result = await service.list({ contextType: 'NEWS', contextId: 'news-1' });

    expect(result?.items[0]).toMatchObject({ contextType: 'NEWS', contextId: 'news-1' });
    expect(getTechnologyOpportunityById).not.toHaveBeenCalled();
  });
});
