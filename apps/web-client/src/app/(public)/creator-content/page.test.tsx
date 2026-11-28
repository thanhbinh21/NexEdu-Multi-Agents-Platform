import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublicCoursesAction } = vi.hoisted(() => ({ getPublicCoursesAction: vi.fn() }));
vi.mock('@/app/actions/instructor/courses', () => ({ getPublicCoursesAction }));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  PublicPageHeader: ({ title, description }: { title: React.ReactNode; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PublicState: ({ title }: { title: string }) => <p>{title}</p>,
}));

import CreatorCourseCatalogPage from './page';

describe('public Creator course catalog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicCoursesAction.mockResolvedValue({
      success: true,
      data: { courses: [], total: 0, page: 1, limit: 12 },
    });
  });

  it('loads only public Courses and keeps creator/search filters', async () => {
    const page = await CreatorCourseCatalogPage({
      searchParams: Promise.resolve({ q: ' SQL ', creatorId: 'creator-1', price: 'free', sortBy: 'title' }),
    });
    const html = renderToStaticMarkup(page);

    expect(getPublicCoursesAction).toHaveBeenCalledWith(1, 12, ' SQL ', 'creator-1', 'free', 'title');
    expect(html).toContain('Khóa học');
    expect(html).not.toContain('Lộ trình Creator');
    expect(html).not.toContain('Loại nội dung Creator');
    expect(html).toContain('grid-cols-1 gap-3');
  });

  it('keeps the caller return route on Course detail links', async () => {
    getPublicCoursesAction.mockResolvedValue({
      success: true,
      data: {
        courses: [{ id: 'course-1', slug: 'typescript', title: 'TypeScript', price: 0, level: 'BEGINNER' }],
        total: 1,
        page: 1,
        limit: 12,
      },
    });

    const page = await CreatorCourseCatalogPage({
      searchParams: Promise.resolve({ returnTo: '/roadmaps?kind=ROLE_BASED' }),
    });
    const html = renderToStaticMarkup(page);

    expect(html).toContain('name="returnTo" value="/roadmaps?kind=ROLE_BASED"');
    expect(html).toContain('returnTo=%2Froadmaps%3Fkind%3DROLE_BASED');
  });
});
