import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityService } from '../../src/modules/community/community.service.js';

const { getUsersBatch } = vi.hoisted(() => ({ getUsersBatch: vi.fn() }));

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById: vi.fn(),
  getTechnologyOpportunityById: vi.fn(),
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ getUsersBatch }));

describe('Community thread lock concurrency', () => {
  let prisma: any;
  let service: CommunityService;
  let tx: any;

  beforeEach(() => {
    vi.clearAllMocks();
    getUsersBatch.mockResolvedValue({});
    tx = {
      question: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        update: vi.fn(),
        findUnique: vi.fn().mockResolvedValue({
          visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: new Date('2026-10-07T12:00:00Z'),
        }),
      },
      answer: {
        create: vi.fn().mockResolvedValue({ id: 'reply-new', userId: 'learner-2' }),
        update: vi.fn().mockResolvedValue({ id: 'reply-1', userId: 'learner-1' }),
        updateMany: vi.fn(),
      },
    };
    prisma = {
      question: {
        findFirst: vi.fn().mockResolvedValue({ id: 'thread-1', lockedAt: null }),
        findUnique: vi.fn().mockResolvedValue({
          visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: new Date('2026-10-07T12:00:00Z'),
        }),
      },
      answer: {
        findFirst: vi.fn().mockResolvedValue({ id: 'reply-1', userId: 'learner-1' }),
        update: vi.fn(),
      },
      $transaction: vi.fn(async (callback: (transaction: any) => unknown) => callback(tx)),
    };
    service = new CommunityService(prisma);
  });

  it('rejects a reply when the thread is locked before the reply transaction acquires it', async () => {
    const result = await service.reply('thread-1', { content: 'A useful reply.' }, { userId: 'learner-2', role: 'LEARNER' });

    expect(result).toEqual({ error: 'LOCKED' });
    expect(tx.question.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'thread-1', visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: null }),
    }));
    expect(tx.answer.create).not.toHaveBeenCalled();
  });

  it('acquires the unlocked parent before creating a reply', async () => {
    const order: string[] = [];
    tx.question.updateMany.mockImplementation(async () => {
      order.push('parent-gate');
      return { count: 1 };
    });
    tx.answer.create.mockImplementation(async () => {
      order.push('answer-create');
      return { id: 'reply-new', userId: 'learner-2', content: 'A useful reply.' };
    });
    tx.question.update.mockImplementation(async () => { order.push('answered'); });

    const result = await service.reply('thread-1', { content: 'A useful reply.' }, { userId: 'learner-2', role: 'LEARNER' });

    expect(result).toMatchObject({ item: { id: 'reply-new', content: 'A useful reply.' } });
    expect(order).toEqual(['parent-gate', 'answer-create', 'answered']);
  });

  it('rejects reply edits and removals when a moderator locks the parent first', async () => {
    const actor = { userId: 'learner-1', role: 'LEARNER' };

    await expect(service.updateReply('thread-1', 'reply-1', { content: 'Edited reply.' }, actor))
      .resolves.toEqual({ error: 'LOCKED' });
    expect(tx.answer.updateMany).not.toHaveBeenCalled();

    tx.question.updateMany.mockClear();
    await expect(service.removeReply('thread-1', 'reply-1', actor))
      .resolves.toEqual({ error: 'LOCKED' });
    expect(tx.answer.updateMany).not.toHaveBeenCalled();
  });
});
