import { MyCoursesGridSkeleton } from '@/components/learning/dashboard/dashboard-skeleton';
import { PageHeader } from '@/components/ui/page-header';

export default function MyCoursesLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-label="Đang tải danh sách lộ trình và khóa học của tôi">
      <PageHeader
        title="Khóa học của tôi"
        description="Đang tải danh sách lộ trình học tập bạn sở hữu..."
        variant="workspace"
      />
      <MyCoursesGridSkeleton />
    </div>
  );
}
