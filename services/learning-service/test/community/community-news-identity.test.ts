import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCommunityListQuery } from '../../src/modules/community/community.policy.js';
import { CommunityService } from '../../src/modules/community/community.service.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn(),
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  getUsersBatch: vi.fn().mockResolvedValue({}),
}));

describe('Community NEWS context retirement', () => {
  let prisma: any;
  let service: CommunityService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = { question: { create: vi.fn() } };
    service = new CommunityService(prisma);
  });

  it('rejects NEWS contextType in list queries and ignores NEWS on thread creation', async () => {
    expect(parseCommunityListQuery({ contextType: 'NEWS', contextId: 'news-1' })).toBeNull();

    prisma.question.create.mockResolvedValue({ id: 'thread-1', userId: 'learner-1', contextType: null, contextId: 'news-1', answers: [] });
    const result = await service.create({
      title: 'Thảo luận kỹ thuật',
      content: 'Nội dung thảo luận không còn gắn với NEWS.',
      kind: 'QUESTION',
      contextType: 'NEWS',
      contextId: 'news-1',
    }, { userId: 'learner-1', role: 'STUDENT' });

    expect(prisma.question.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ contextType: null }),
    }));
    expect(result.item?.contextType).toBeNull();
  });
});
