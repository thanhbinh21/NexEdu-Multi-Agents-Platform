import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { callApi } = vi.hoisted(() => ({ callApi: vi.fn() }));

vi.mock('@/lib/server/api-client', () => ({ callApi }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  PublicPageHeader: ({ title, description }: { title: string; description: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PublicState: () => <p role="alert">Unavailable</p>,
}));

import FreeCreatorResourcePage from './page';

describe('free exact-version creator resource page', () => {
  it('plays the exact free video with its approved language tracks and no progress player', async () => {
    callApi.mockResolvedValue({
      success: true,
      code: 200,
      data: {
        courseVersionId: 'version-v2',
        course: { id: 'course-1', title: 'Course', slug: 'course' },
        lesson: {
          id: 'lesson-v2', title: 'Free lesson', type: 'VIDEO', content: null,
          captions: [{
            language: 'vi', label: 'VI',
            src: '/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2/captions/vi',
          }],
        },
        media: { href: '/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2' },
      },
    });

    const element = await FreeCreatorResourcePage({
      params: Promise.resolve({ slug: 'course', versionId: 'version-v2' }),
      searchParams: Promise.resolve({ lessonId: 'lesson-v2' }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('<video');
    expect(html).toContain('aria-label="Video: Free lesson"');
    expect(html).toContain('crossorigin="anonymous"');
    expect(html).toContain('kind="captions"');
    expect(html).toContain('srcLang="vi"');
    expect(html).toContain('/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2/captions/vi');
    expect(html).not.toContain('progress');
  });
});
