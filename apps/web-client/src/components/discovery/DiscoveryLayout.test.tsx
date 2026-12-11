import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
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

  it('shows the unique listed Content total and links to the one-time purchase detail', () => {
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

    expect(html).toContain('Giá trọn lộ trình');
    expect(html).toContain('3.000đ');
    expect(html).toContain('Xem chi tiết &amp; giá');
  });

  it('shows a path retry when Creator Path discovery fails', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout paths={null} />);

    expect(html).toContain('Chưa tải được lộ trình Creator');
    expect(html).toContain('Thử tải lại');
    expect(html).not.toContain('Khóa học và Skill');
  });

  it('hides empty topics like DevOps when no available Content path matches them', () => {
    const reactPath: CreatorLearningPathPublicDto = {
      ...path,
      schemaVersion: 2,
      title: 'React cho Frontend',
      stages: [{
        id: 'stage',
        title: 'Nền tảng',
        entries: [{
          id: 'e1', kind: 'CONTENT', contentId: 'c1', title: 'React 19', context: '',
          href: '/courses/react-19', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null,
        }],
      }],
    };
    const html = renderToStaticMarkup(<DiscoveryLayout paths={[reactPath]} />);

    expect(html).toContain('Lập trình Web');
    expect(html).toContain('Frontend');
    expect(html).not.toContain('DevOps');
  });

  it('renders optional enrollment badge on CreatorLearningPathCards while keeping default public cards unchanged', () => {
    const v2Path: CreatorLearningPathPublicDto = {
      ...path,
      schemaVersion: 2,
      pricingModel: 'PATH_FIXED',
      priceVnd: 199_000,
      trialContentId: 'c1',
      stages: [{
        id: 's1',
        title: 'Chặng 1',
        entries: [
          { id: 'e1', kind: 'CONTENT', contentId: 'c1', title: 'Bài 1', context: '', href: '/courses/c1', availability: 'AVAILABLE', access: 'PAID', price: 100_000, reason: null },
        ],
      }],
    };

    const publicHtml = renderToStaticMarkup(<CreatorLearningPathCards paths={[v2Path]} />);
    expect(publicHtml).not.toContain('Đã ghi danh');
    expect(publicHtml).not.toContain('Chưa ghi danh');

    const learnerHtml = renderToStaticMarkup(
      <CreatorLearningPathCards
        paths={[v2Path]}
        enrollmentStatuses={new Map([
          [v2Path.id, { tone: 'partial', label: 'Đã ghi danh 1/2 nội dung', enrolledCount: 1, totalCount: 2 }],
        ])}
      />,
    );
    expect(learnerHtml).toContain('Đã ghi danh 1/2 nội dung');
    expect(learnerHtml).toContain('href="/creator-paths/foundation-path"');
  });
});
