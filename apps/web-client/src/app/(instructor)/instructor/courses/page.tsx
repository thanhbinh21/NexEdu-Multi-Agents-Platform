'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Eye, FileEdit, PlusCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';

interface InstructorCourseView {
  id: string;
  title: string;
  status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
  price: number;
  enrollments: number;
  lessons: number;
  updatedAt: string;
  hasThumbnail: boolean;
}

export default function InstructorCoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<InstructorCourseView[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | InstructorCourseView['status']>('ALL');

  useEffect(() => {
    const fetchCourses = async () => {
      setLoading(true);
      const result = await getInstructorCoursesAction();
      if (!result.success || !result.data) {
        setErrorMessage(result.message || 'Không thể tải danh sách khóa học.');
        setCourses([]);
        setLoading(false);
        return;
      }

      const mapped = result.data.map((course: CourseDto) => ({
        id: course.id,
        title: course.title,
        status: (course.status || 'DRAFT') as InstructorCourseView['status'],
        price: Number(course.price),
        enrollments: course.enrollmentCount ?? 0,
        lessons: Number(course.totalLessons || 0),
        hasThumbnail: Boolean(course.thumbnail),
        updatedAt: course.updatedAt ? new Date(course.updatedAt).toLocaleDateString('vi-VN') : '-',
      }));

      setCourses(mapped);
      setErrorMessage(null);
      setLoading(false);
    };

    void fetchCourses();
  }, []);

  const stats = useMemo(() => {
    const published = courses.filter((course) => course.status === 'PUBLISHED').length;
    const draft = courses.filter((course) => course.status === 'DRAFT').length;
    const totalEnrollments = courses.reduce((sum, course) => sum + course.enrollments, 0);
    return { published, draft, totalEnrollments };
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesSearch = course.title.toLowerCase().includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === 'ALL' || course.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [courses, search, statusFilter]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Nội dung khóa học"
        title="Khóa học của tôi"
        description="Tạo khóa học, quản lý chương trình học, xem trước và xuất bản nội dung cho học viên."
        variant="workspace"
        actions={
          <Button onClick={() => router.push('/instructor/courses/create')} className="rounded-xl font-bold shadow-xs">
            <PlusCircle className="mr-2 size-4" />
            Tạo khóa học mới
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Đã xuất bản"
          value={loading ? '...' : stats.published.toLocaleString('vi-VN')}
          hint="Đang hiển thị công khai"
          tone="success"
        />
        <MetricCard
          label="Bản nháp"
          value={loading ? '...' : stats.draft.toLocaleString('vi-VN')}
          hint="Cần hoàn thiện trước khi xuất bản"
          tone="primary"
        />
        <MetricCard
          label="Lượt ghi danh"
          value={loading ? '...' : stats.totalEnrollments.toLocaleString('vi-VN')}
          hint="Tổng lượt ghi danh"
          tone="default"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-white/50 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Danh sách khóa học</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Lọc nhanh theo tên hoặc trạng thái để tiếp tục chỉnh sửa.</CardDescription>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_180px] md:w-[520px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm khóa học..."
                className="rounded-xl pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              aria-label="Lọc trạng thái khóa học"
              options={[
                { label: 'Tất cả trạng thái', value: 'ALL' },
                { label: 'Bản nháp', value: 'DRAFT' },
                { label: 'Đã xuất bản', value: 'PUBLISHED' },
                { label: 'Đã ẩn', value: 'ARCHIVED' },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {errorMessage && (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm font-semibold text-amber-800">
              {errorMessage}
            </div>
          )}
          {loading && (
            <LoadingState title="Đang tải danh sách khóa học..." />
          )}

          {!loading && courses.length === 0 && (
            <EmptyState
              icon={BookOpen}
              title="Chưa có khóa học nào"
              description="Bắt đầu bằng bản nháp đầu tiên, sau đó thêm chương mục, bài học và xem trước trước khi xuất bản."
              actionLabel="Tạo khóa học mới"
              onAction={() => router.push('/instructor/courses/create')}
            />
          )}

          {!loading && courses.length > 0 && filteredCourses.length === 0 && (
            <EmptyState
              icon={BookOpen}
              compact
              title="Không tìm thấy khóa học phù hợp"
              description="Thử đổi từ khóa tìm kiếm hoặc trạng thái lọc."
            />
          )}

          {!loading && filteredCourses.map((course) => (
            <div
              key={course.id}
              className="glass-panel rounded-2xl border-white/70 p-5 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass"
            >
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-foreground">{course.title}</h3>
                    <StatusBadge status={course.status} size="sm" />
                    {!course.hasThumbnail && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Thiếu thumbnail</span>
                    )}
                    {course.lessons === 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">Chưa có bài học</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted-foreground">
                    <span>Giá: {course.price.toLocaleString('vi-VN')} đ</span>
                    <span>Lượt ghi danh: {course.enrollments}</span>
                    <span>Bài học: {course.lessons}</span>
                    <span>Cập nhật: {course.updatedAt}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/instructor/courses/${course.id}/learners`)}>
                    <BookOpen className="mr-1.5 size-3.5" /> Học viên & Điểm
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/instructor/courses/${course.id}/detail`)}>
                    <Eye className="mr-1.5 size-3.5" /> Preview
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/instructor/courses/${course.id}?step=1`)}>
                    <FileEdit className="mr-1.5 size-3.5" /> Thông tin
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/instructor/courses/${course.id}?step=3`)}>
                    Chương trình
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
