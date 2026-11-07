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
vi.mock('@/components/learning/lesson/public-preview-player', () => ({
  PublicPreviewPlayer: ({ playback, title, captions }: { playback: { playbackId: string; watermarkLabel: string }; title: string; captions: Array<{ src: string }> }) => <div data-playback-id={playback.playbackId} data-watermark={playback.watermarkLabel} data-caption-src={captions[0]?.src}>{title}</div>,
}));

import FreeCreatorResourcePage from './page';

describe('free exact-version creator resource page', () => {
  it('plays the exact free video using signed playback, preview watermark and approved captions', async () => {
    callApi.mockResolvedValueOnce({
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
    callApi.mockResolvedValueOnce({
      success: true,
      code: 200,
      data: {
        mediaId: '12345678-1234-1234-1234-123456789012', deliveryPolicy: 'MUX_SIGNED_PLAYBACK',
        playbackId: 'playback_id_12345678', playbackToken: 'header.payload.signature',
        watermarkLabel: 'BẢN XEM THỬ', durationSeconds: 60,
      },
    });

    const element = await FreeCreatorResourcePage({
      params: Promise.resolve({ slug: 'course', versionId: 'version-v2' }),
      searchParams: Promise.resolve({ lessonId: 'lesson-v2' }),
    });
    const html = renderToStaticMarkup(element);

    expect(callApi).toHaveBeenNthCalledWith(2, '/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2', { cache: 'no-store' }, false);
    expect(html).toContain('data-playback-id="playback_id_12345678"');
    expect(html).toContain('data-watermark="BẢN XEM THỬ"');
    expect(html).toContain('http://localhost:8000/media/api/public/preview/course-versions/version-v2/lessons/lesson-v2/captions/vi');
    expect(html).not.toContain('<video');
    expect(html).not.toContain('progress');
  });
});
