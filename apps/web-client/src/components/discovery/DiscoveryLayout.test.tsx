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
  id: 'path', slug: 'foundation-path', creatorId: 'creator', creatorName: 'Creator thử nghiệm',
  title: 'Lộ trình nền tảng', description: 'Kết nối các nội dung học.', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: 2, publishedAt: '2026-10-23T00:00:00.000Z', fingerprint: 'snapshot',
  stages: [{ id: 'stage', title: 'Nền tảng', entries: [] }],
};
describe('Creator Path discovery', () => {
  it('shows published paths without rendering the legacy Course and Skill catalog', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout paths={[path]} />);

    expect(html).toContain('Lộ trình Creator');
    expect(html).toContain('Lộ trình nền tảng');
    expect(html).toContain('href="/creator-paths/foundation-path"');
    expect(html).toContain('Tìm kiếm lộ trình Creator');
    expect(html).not.toContain('Khóa học và Skill');
    expect(html).not.toContain('Khóa học API độc lập');
  });

  it('shows a path retry when Creator Path discovery fails', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout paths={null} />);

    expect(html).toContain('Chưa tải được lộ trình Creator');
    expect(html).toContain('Thử lại lộ trình');
    expect(html).not.toContain('Khóa học và Skill');
  });
});
