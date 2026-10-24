'use client';

import type { CategoryDto, DiscoveryData } from '@/app/actions/discovery';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { useRouter } from 'next/navigation';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicPageHeader, PublicState, RetryButton } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { CourseGrid } from './CourseGrid';
import { HorizontalFilterBar } from './HorizontalFilterBar';
import { Pagination } from '@/components/ui/pagination';
import { SearchBar } from './SearchBar';

interface DiscoveryLayoutProps {
  data: DiscoveryData | null;
  categories: CategoryDto[];
  paths: CreatorLearningPathPublicDto[] | null;
}

export function DiscoveryLayout({ data, categories, paths }: DiscoveryLayoutProps) {
  const router = useRouter();
  const courses = data?.courses ?? [];
  const total = data?.total ?? 0;
  const page = data?.page ?? 1;
  const limit = data?.limit ?? 12;
  const levels = data?.filters?.levels?.length ? data.filters.levels : ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
  const filterCategories = data?.filters?.categories?.length ? data.filters.categories : categories;

  return (
    <div className="space-y-8">
      <PublicPageHeader
        centered
        eyebrow="Khám phá"
        title={<><span className="text-primary">Nội dung Creator</span> theo nhu cầu của bạn</>}
        description="Tìm khóa học, Skill và lộ trình do Creator biên soạn để chọn nội dung phù hợp với mục tiêu học tập của bạn."
        actions={<SearchBar />}
      />

      <section aria-labelledby="creator-paths-heading" className="min-w-0 space-y-4">
        <div className="space-y-2">
          <h2 id="creator-paths-heading" className="text-2xl font-bold tracking-tight">Lộ trình Creator</h2>
          <p className="max-w-3xl text-sm text-muted-foreground">Các chặng học gợi ý kết hợp nhiều nội dung. Mỗi khóa học trong lộ trình giữ điều kiện mua hoặc đăng ký riêng.</p>
        </div>
        {paths === null ? (
          <PublicState variant="error" title="Chưa tải được lộ trình Creator" description="Vui lòng thử lại để xem các lộ trình đã xuất bản." action={<RetryButton onClick={() => router.refresh()} label="Thử lại lộ trình" />} />
        ) : paths.length === 0 ? (
          <PublicState title="Chưa có lộ trình phù hợp" description="Thử từ khóa khác để tìm lộ trình đã xuất bản của Creator." />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"><CreatorLearningPathCards paths={paths} headingLevel={3} /></div>
        )}
      </section>

      <section aria-labelledby="creator-courses-heading" className="min-w-0 space-y-6">
        <div className="space-y-2">
          <h2 id="creator-courses-heading" className="text-2xl font-bold tracking-tight">Khóa học và Skill</h2>
          <p className="text-sm text-muted-foreground">Chọn từng nội dung riêng lẻ hoặc lọc theo danh mục, mức giá và trình độ.</p>
        </div>
        {!data ? (
          <PublicState variant="error" title="Không tải được khóa học và Skill" description="Vui lòng thử lại để tải danh sách nội dung." action={<RetryButton onClick={() => router.refresh()} />} />
        ) : <>
          <HorizontalFilterBar categories={filterCategories} levels={levels} totalCount={total} currentCount={courses.length} />
          <div
            className={cn(
              'grid gap-6',
              courses.length === 1 && 'grid-cols-1 max-w-md mx-auto',
              courses.length === 2 && 'grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto',
              courses.length >= 3 && 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            )}
          >
            <CourseGrid courses={courses} />
          </div>
          <Pagination total={total} page={page} limit={limit} />
        </>}
      </section>
    </div>
  );
}
