'use client';

import type { CategoryDto, DiscoveryData } from '@/app/actions/discovery';
import { PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { CourseGrid } from './CourseGrid';
import { HorizontalFilterBar } from './HorizontalFilterBar';
import { Pagination } from './Pagination';
import { SearchBar } from './SearchBar';

interface DiscoveryLayoutProps {
  data: DiscoveryData | null;
  categories: CategoryDto[];
}

export function DiscoveryLayout({ data, categories }: DiscoveryLayoutProps) {
  if (!data) {
    return (
      <div className="space-y-8">
        <PublicPageHeader
          centered
          eyebrow="Khám phá"
          title={<><span className="text-primary">Nội dung Creator</span> của NEXEDU</>}
          description="Chưa tải được danh sách nội dung Creator. Vui lòng thử lại sau."
        />
        <PublicState
          variant="error"
          title="Không tải được nội dung Creator"
          description="Dịch vụ nội dung có thể đang khởi động hoặc mất kết nối tạm thời."
        />
      </div>
    );
  }

  const courses = data.courses ?? [];
  const total = data.total ?? 0;
  const page = data.page ?? 1;
  const limit = data.limit ?? 12;
  const levels = data.filters?.levels?.length ? data.filters.levels : ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
  const filterCategories = data.filters?.categories?.length ? data.filters.categories : categories;

  return (
    <div className="space-y-8">
      <PublicPageHeader
        centered
        eyebrow="Khám phá"
        title={<><span className="text-primary">Nội dung Creator</span> theo nhu cầu của bạn</>}
        description="Nội dung chuyên sâu do các chuyên gia và kỹ sư công nghệ xây dựng. Bổ trợ kiến thức thực chiến và chuyên sâu cho lộ trình học tập."
        actions={<SearchBar />}
      />

      {/* Horizontal Filter Bar: Category, Price, Level, Rating, Sort */}
      <HorizontalFilterBar
        categories={filterCategories}
        levels={levels}
        totalCount={total}
        currentCount={courses.length}
      />

      {/* Balanced Card Grid: Centered for 1-2 courses, 3 cols for 3+ courses */}
      <section className="min-w-0 space-y-8">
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
      </section>
    </div>
  );
}
