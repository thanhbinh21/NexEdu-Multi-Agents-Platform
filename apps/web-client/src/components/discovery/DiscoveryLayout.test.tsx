import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import type { DiscoveryData } from '@/app/actions/discovery';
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
const data: DiscoveryData = {
  courses: [{
    id: 'course', slug: 'independent-course', title: 'Khóa học API độc lập', description: null,
    thumbnail: null, price: 0, level: 'BEGINNER', instructorId: 'creator', totalLessons: 1,
    totalDuration: 10, createdAt: '2026-10-23T00:00:00.000Z', averageRating: 0,
    ratingCount: 0, enrollmentCount: 0, category: null,
  }],
  total: 1, page: 1, limit: 12, filters: { categories: [], levels: [], priceRange: { min: 0, max: 0 } },
};

describe('Creator content discovery failure isolation', () => {
  it('keeps published paths and search available when Course discovery fails', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout data={null} categories={[]} paths={[path]} />);

    expect(html).toContain('Lộ trình nền tảng');
    expect(html).toContain('href="/creator-paths/foundation-path"');
    expect(html).toContain('Không tải được khóa học và Skill');
    expect(html).toContain('Tìm kiếm nội dung Creator');
  });

  it('keeps Courses available and offers a path retry when path discovery fails', () => {
    const html = renderToStaticMarkup(<DiscoveryLayout data={data} categories={[]} paths={null} />);

    expect(html).toContain('Khóa học API độc lập');
    expect(html).toContain('href="/courses/independent-course"');
    expect(html).toContain('Chưa tải được lộ trình Creator');
    expect(html).toContain('Thử lại lộ trình');
    expect(html).not.toContain('Không tải được khóa học và Skill');
  });
});
