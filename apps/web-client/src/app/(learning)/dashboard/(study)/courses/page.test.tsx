import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { getMyCoursesAction } = vi.hoisted(() => ({ getMyCoursesAction: vi.fn() }));
vi.mock('@/app/actions/learning', () => ({ getMyCoursesAction }));
import MyCoursesPage from './page';

describe('owned courses', () => {
  it('links the learner to open courses and keeps unavailable history visible', async () => {
    getMyCoursesAction.mockResolvedValue({
      success: true,
      data: [
        { id: 'current', title: 'HTTP fundamentals', progressPercent: 25, accessStatus: 'ACTIVE', creatorResourceKind: 'COURSE' },
        { id: 'legacy', title: 'Previous lesson', accessStatus: 'REVOKED', creatorResourceKind: 'CONTENT' },
      ],
    });
    const markup = renderToStaticMarkup(await MyCoursesPage());
    expect(markup).toContain('Khóa học của tôi');
    expect(markup).toContain('/learn/current?returnTo=%2Fdashboard%2Fcourses');
    expect(markup).toContain('Tiến độ 25%');
    expect(markup).toContain('Previous lesson');
    expect(markup).toContain('Hiện không thể truy cập');
    expect(markup).not.toContain('/learn/legacy');
    expect(markup).toContain('/dashboard/creator-paths');
  });
});
