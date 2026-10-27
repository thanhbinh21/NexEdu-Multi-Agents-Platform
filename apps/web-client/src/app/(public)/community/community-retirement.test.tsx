import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { CommunityThread } from '@/app/actions/community';
import NewCommunityThreadPage from './new/page';
import CommunityPage from './page';
import { CommunityThreadView } from '@/components/community/community-thread-view';

vi.mock('@/app/actions/community', () => ({
  getCommunityTopicsAction: vi.fn(async () => ({ success: true, code: 200, message: 'OK', data: { topics: [] }, trace_id: '' })),
  listCommunityThreadsAction: vi.fn(async () => ({ success: true, code: 200, message: 'OK', data: { items: [], pagination: null }, trace_id: '' })),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/community',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/shared/public-page', () => ({
  PublicPageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  PublicPageHeader: ({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) => <header><h1>{title}</h1><p>{description}</p>{actions}</header>,
  PublicState: ({ title, description, action }: { title: string; description: string; action?: ReactNode }) => <section><h2>{title}</h2><p>{description}</p>{action}</section>,
}));

const thread = {
  id: 'legacy-thread',
  title: 'Existing discussion',
  content: 'Historical content',
  kind: 'DISCUSSION',
  topicKey: null,
  tags: [],
  courseId: null,
  contextType: null,
  contextId: null,
  isLocked: false,
  replyCount: 0,
  createdAt: '2026-10-12T00:00:00.000Z',
  updatedAt: '2026-10-12T00:00:00.000Z',
  author: { id: 'creator-1', name: 'Creator', role: 'CREATOR', profilePath: '/instructors/creator' },
  replies: [],
} as CommunityThread;

describe('Community retired authoring surfaces', () => {
  it('keeps the public history listing free of new-post entry points', async () => {
    const element = await CommunityPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('NexEdu không nhận bài viết mới.');
    expect(html).not.toContain('Tạo bài viết');
  });

  it('turns the legacy new-post URL into a truthful history replacement', () => {
    const html = renderToStaticMarkup(<NewCommunityThreadPage />);

    expect(html).toContain('Không nhận bài viết mới');
    expect(html).toContain('href="/roadmaps"');
    expect(html).not.toContain('<textarea');
  });

  it('keeps legacy threads readable without a new-reply editor', () => {
    const html = renderToStaticMarkup(<CommunityThreadView thread={thread} />);

    expect(html).toContain('Existing discussion');
    expect(html).toContain('Phản hồi Community mới đã ngừng.');
    expect(html).toContain('NexEdu đã dừng nhận phản hồi mới trên Community.');
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain('Gửi phản hồi');
    expect(html).not.toContain('Hãy mở lời đầu tiên');
  });
});
