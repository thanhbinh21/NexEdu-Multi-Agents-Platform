'use client';

import type { CreatorLearningPathPublicDto } from '@lms/types';
import { useRouter } from 'next/navigation';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicPageHeader, PublicState, RetryButton } from '@/components/shared/public-page';
import { SearchBar } from './SearchBar';

interface DiscoveryLayoutProps {
  paths: CreatorLearningPathPublicDto[] | null;
}

export function DiscoveryLayout({ paths }: DiscoveryLayoutProps) {
  const router = useRouter();

  return (
    <div className="space-y-8">
      <PublicPageHeader
        centered
        eyebrow="Khám phá"
        title="Lộ trình Creator"
        description="Khám phá các lộ trình kết hợp Content do Creator biên soạn, học theo thứ tự gợi ý hoặc mở bài học bất kỳ."
        actions={<SearchBar />}
      />

      {paths === null ? (
        <PublicState variant="error" title="Chưa tải được lộ trình Creator" description="Vui lòng thử lại để xem các lộ trình đã xuất bản." action={<RetryButton onClick={() => router.refresh()} label="Thử lại lộ trình" />} />
      ) : paths.length === 0 ? (
        <PublicState title="Chưa có lộ trình phù hợp" description="Thử từ khóa khác để tìm lộ trình đã xuất bản của Creator." />
      ) : (
        <section aria-label="Lộ trình Creator đã xuất bản" className="grid min-w-0 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <CreatorLearningPathCards paths={paths} headingLevel={2} />
        </section>
      )}
    </div>
  );
}
