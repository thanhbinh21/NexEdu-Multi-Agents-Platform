'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, Eye, FileEdit, PlusCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';
import { formatDateVi, formatVnd } from '@/lib/format';

interface InstructorCourseView {
  id: string;
  title: string;
  status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
  price: number;
  enrollments: number | null;
  lessons: number;
  updatedAt: string;
  hasThumbnail: boolean;
}

export function CreatorCourseList({ learners = false }: { learners?: boolean }) {
  const router = useRouter();
  const [courses, setCourses] = useState<InstructorCourseView[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('ALL');

  const fetchCourses = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const result = await getInstructorCoursesAction();
      if (!result.success || !result.data) throw new Error();

    const mapped = result.data.filter((course: CourseDto) => course.creatorResourceKind === 'COURSE').map((course: CourseDto) => ({
      id: course.id,
      title: course.title,
      status: (course.status || 'DRAFT') as InstructorCourseView['status'],
      price: Number(course.price),
      enrollments: course.enrollmentCount ?? null,
      lessons: Number(course.totalLessons || 0),
      hasThumbnail: Boolean(course.thumbnail),
      updatedAt: formatDateVi(course.updatedAt),
    }));

      setCourses(mapped);
      setPage(1);
    } catch {
      setErrorMessage('Không thể tải danh sách khóa học.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return scheduleTask(() => void fetchCourses());
  }, []);

  const stats = useMemo(() => {
    const published = courses.filter((course) => course.status === 'PUBLISHED').length;
    const draft = courses.filter((course) => course.status === 'DRAFT').length;
    return { published, draft };
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesSearch = course.title.toLowerCase().includes(search.trim().toLowerCase());
      return matchesSearch && (statusFilter === 'ALL' || course.status === statusFilter);
    });
  }, [courses, search, statusFilter]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title={learners ? "Học viên" : "Khóa học"}
        description={learners ? "Chọn khóa học để xem học viên và tiến độ." : "Soạn chương trình, quản lý xuất bản và theo dõi học viên."}
        variant="workspace"
        actions={learners ? (
          <Button asChild variant="outline"><Link href="/creator/studio/learning-analytics">Xem thống kê lộ trình cũ</Link></Button>
        ) : (
          <Button onClick={() => router.push('/creator/studio/courses/create')} className="rounded-xl font-bold shadow-xs">
            <PlusCircle className="mr-2 size-4" />
            Tạo khóa học
          </Button>
        )}
      />

      {!learners && <div className="grid gap-4 sm:grid-cols-2">
        <MetricCard
          label="Đã xuất bản"
          value={loading ? '...' : stats.published.toLocaleString('vi-VN')}
          hint="Đã có nội dung xuất bản"
          tone="success"
        />
        <MetricCard
          label="Bản nháp"
          value={loading ? '...' : stats.draft.toLocaleString('vi-VN')}
          hint="Đang biên tập"
          tone="default"
        />
      </div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-white/50 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Danh sách khóa học</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">{learners ? "Xem danh sách theo từng khóa học." : "Mở bản nháp hoặc xem trước nội dung."}</CardDescription>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_200px] md:w-[560px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Tìm khóa học"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Tìm theo tên khóa học"
                className="rounded-xl pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(event) => { setStatusFilter(event.target.value as typeof statusFilter); setPage(1); }}
              aria-label="Lọc trạng thái khóa học"
              options={[
                { label: 'Tất cả trạng thái', value: 'ALL' },
                { label: 'Bản nháp', value: 'DRAFT' },
                { label: 'Đã xuất bản', value: 'PUBLISHED' },
                { label: 'Đã lưu trữ', value: 'ARCHIVED' },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {errorMessage && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm font-semibold text-amber-800">
              <span>{errorMessage}</span>
              <Button size="sm" variant="outline" className="h-8 rounded-xl font-bold bg-white/80 shadow-xs" onClick={() => void fetchCourses()}>
                Thử lại
              </Button>
            </div>
          )}
          {loading && (
            <LoadingState title="Đang tải danh sách khóa học..." />
          )}

          {!loading && !errorMessage && courses.length === 0 && (
            <EmptyState
              icon={BookOpen}
              title="Chưa có khóa học nào"
              description="Bắt đầu bằng bản nháp đầu tiên, sau đó thêm chương mục, bài học và xem trước trước khi xuất bản."
              actionLabel="Tạo khóa học"
              onAction={() => router.push('/creator/studio/courses/create')}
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

          {!loading && !errorMessage && filteredCourses.slice((page - 1) * 10, page * 10).map((course) => (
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
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Thiếu ảnh bìa</span>
                    )}
                    {course.lessons === 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">Chưa có bài học</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted-foreground">
                    <span>Giá: {formatVnd(course.price, { freeLabel: 'Miễn phí' })}</span>
                    <span>Lượt ghi danh: {course.enrollments ?? '—'}</span>
                    <span>Bài học: {course.lessons}</span>
                    <span>Cập nhật: {course.updatedAt}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}/learners`)}>
                    <BookOpen className="mr-1.5 size-3.5" /> Học viên
                  </Button>
                  {!learners && <><Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}/detail`)}>
                    <Eye className="mr-1.5 size-3.5" /> Xem trước
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}?step=1`)}>
                    <FileEdit className="mr-1.5 size-3.5" /> Thông tin
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}?step=3`)}>
                    Chương trình
                  </Button></>}
                </div>
              </div>
            </div>
          ))}
          {!loading && !errorMessage && <Pagination page={page} totalPages={Math.ceil(filteredCourses.length / 10)} onPageChange={setPage} />}
        </CardContent>
      </Card>
    </div>
  );
}
