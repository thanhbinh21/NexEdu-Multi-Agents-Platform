import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ redirect: vi.fn(), course: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('@/app/actions/instructor', () => ({ getPublicCourseDetailAction: mocks.course }));
import LegacyCourseDetailPage from './page';

describe('retired public Course detail', () => {
  beforeEach(() => vi.clearAllMocks());
  it('routes old Course URLs to Creator Paths without loading a Course product', async () => {
    await LegacyCourseDetailPage({ searchParams: Promise.resolve({}) });
    expect(mocks.redirect).toHaveBeenCalledWith('/creator-paths');
    expect(mocks.course).not.toHaveBeenCalled();
  });
  it('preserves a valid Creator Path return destination', async () => {
    await LegacyCourseDetailPage({ searchParams: Promise.resolve({ returnTo: '/creator-paths/my-path?view=sections&entry=entry-1' }) });
    expect(mocks.redirect).toHaveBeenCalledWith('/creator-paths/my-path?view=sections&entry=entry-1');
  });
  it.each(['https://example.com', '/courses/another', '/admin'])('rejects an unrelated return destination %s', async (returnTo) => {
    await LegacyCourseDetailPage({ searchParams: Promise.resolve({ returnTo }) });
    expect(mocks.redirect).toHaveBeenCalledWith('/creator-paths');
  });
});
