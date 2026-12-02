import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { DiscoveryLayout } from './DiscoveryLayout';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/courses',
}));
vi.mock('@/lib/redux/hooks', () => ({
  useAppSelector: (selector: (state: { auth: { isAuthenticated: boolean } }) => unknown) => selector({ auth: { isAuthenticated: false } }),
}));
vi.mock('@/app/actions/learning', () => ({ getMyCoursesAction: vi.fn() }));
vi.mock('@/app/actions/payment', () => ({ createOrderAction: vi.fn() }));

const path: CreatorLearningPathPublicDto = {
  id: 'path', slug: 'foundation-path', revision: 1, creatorId: 'creator', creatorName: 'Creator thử nghiệm', learningMode: 'FREE',
  title: 'Lộ trình nền tảng', description: 'Kết nối các nội dung học.', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: 2, publishedAt: '2026-10-23T00:00:00.000Z', fingerprint: 'snapshot',
  stages: [{ id: 'stage', title: 'Nền tảng', entries: [] }],
};
describe('Creator Path discovery', () => {
  it('shows published paths without rendering the legacy Course and Skill catalog', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout paths={[path]} />);

    expect(html).toContain('Lộ trình dành cho mục tiêu của bạn');
    expect(html).toContain('Lộ trình nền tảng');
    expect(html).toContain('href="/creator-paths/foundation-path"');
    expect(html).toContain('Tìm kiếm lộ trình Creator');
    expect(html).not.toContain('Tổng giá niêm yết');
    expect(html).not.toContain('Khóa học và Skill');
    expect(html).not.toContain('Khóa học API độc lập');
  });

  it('shows the unique listed Content total and one-time purchase entry point', () => {
    const paidPath: CreatorLearningPathPublicDto = {
      ...path,
      schemaVersion: 2,
      stages: [{
        id: 'stage',
        title: 'Nền tảng',
        entries: [
          { id: 'entry-one', kind: 'CONTENT', contentId: 'content-one', title: 'Content 1', context: '', href: '/courses/content-one', availability: 'AVAILABLE', access: 'PAID', price: 1_000, reason: null },
          { id: 'entry-two', kind: 'CONTENT', contentId: 'content-two', title: 'Content 2', context: '', href: '/courses/content-two', availability: 'AVAILABLE', access: 'PAID', price: 2_000, reason: null },
          { id: 'entry-two-again', kind: 'CONTENT', contentId: 'content-two', title: 'Content 2 lặp', context: '', href: '/courses/content-two', availability: 'AVAILABLE', access: 'PAID', price: 2_000, reason: null },
        ],
      }],
    };
    const html = renderToStaticMarkup(<DiscoveryLayout paths={[paidPath]} />);

    expect(html).toContain('Tổng giá niêm yết');
    expect(html).toContain('3.000đ');
    expect(html).toContain('Content đã sở hữu sẽ được trừ khỏi báo giá cuối cùng.');
    expect(html).toContain('Xem chi tiết &amp; giá');
  });

  it('shows a path retry when Creator Path discovery fails', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout paths={null} />);

    expect(html).toContain('Chưa tải được lộ trình Creator');
    expect(html).toContain('Thử tải lại');
    expect(html).not.toContain('Khóa học và Skill');
  });
});
