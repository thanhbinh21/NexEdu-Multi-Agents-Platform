import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApi = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi }));

import { getPublicCoursesAction } from './courses';

describe('getPublicCoursesAction', () => {
  beforeEach(() => callApi.mockResolvedValue({ success: true, data: { courses: [], total: 0, page: 1, limit: 12 } }));

  it('sends catalog discriminator and creator scope as owner-side query filters', async () => {
    await getPublicCoursesAction(2, 12, 'react', 'CONTENT', 'creator-1');
    const [url] = callApi.mock.calls[0] as [string];
    const query = new URL(url, 'http://localhost').searchParams;
    expect(query.get('creatorResourceKind')).toBe('CONTENT');
    expect(query.get('instructorId')).toBe('creator-1');
    expect(query.get('q')).toBe('react');
    expect(query.get('page')).toBe('2');
  });
});
