import { BookOpen, Users } from 'lucide-react';
import { MetricCard } from '@/components/ui/metric-card';
import { summarizeCreatorCourses } from '@/lib/creator/creator-studio-metrics';

export function CreatorOverviewMetrics({ courses, loading, asOf }: { courses: Array<{ status?: string | null; enrollmentCount?: number | null }> | null; loading: boolean; asOf: string }) {
  const stats = courses === null ? null : summarizeCreatorCourses(courses);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <MetricCard
        label="Tổng khóa học"
        value={loading ? '...' : stats === null ? '—' : stats.total.toLocaleString('vi-VN')}
        hint={stats === null ? 'Số liệu chưa tải được từ dữ liệu khóa học của bạn.' : `${stats.published} đã xuất bản · ${stats.draft} bản nháp · cập nhật ${asOf}`}
        icon={<BookOpen className="size-5" />}
        tone="default"
      />
      <MetricCard
        label="Lượt ghi danh"
        value={loading ? '...' : stats === null ? '—' : `${stats.enrollments.state === 'partial' ? '≥ ' : ''}${stats.enrollments.value.toLocaleString('vi-VN')}`}
        hint={stats === null ? 'Số liệu chưa tải được từ dữ liệu khóa học của bạn.' : stats.enrollments.state === 'partial' ? `Ít nhất; thiếu lượt ghi danh của một số khóa học · cập nhật ${asOf}` : `Toàn bộ khóa học của bạn · cập nhật ${asOf}`}
        icon={<Users className="size-5" />}
        tone="primary"
      />
    </div>
  );
}
