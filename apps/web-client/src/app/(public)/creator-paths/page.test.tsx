import { beforeEach, describe, expect, it, vi } from 'vitest';

const { redirect } = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect }));

import CreatorPathsPage from './page';

describe('retired Creator Path catalog URL', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preserves useful catalog filters while sending the old list URL to Courses', async () => {
    await CreatorPathsPage({
      searchParams: Promise.resolve({ q: 'SQL', creatorId: 'creator-1', price: 'free', sortBy: 'title', page: '2' }),
    });

    expect(redirect).toHaveBeenCalledWith('/creator-content?q=SQL&creatorId=creator-1&price=free&sortBy=title&page=2');
  });
});
