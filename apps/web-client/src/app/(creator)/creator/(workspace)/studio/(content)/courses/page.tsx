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
import { scheduleTask } from '@/lib/schedule-task';
import { formatDateVi, formatVnd } from '@/lib/format';

interface InstructorCourseView {
  id: string;
  title: string;
  status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
  reviewStatus?: 'SUBMITTED' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | null;
  reviewReason?: string | null;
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
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED' | 'CHANGES_REQUESTED' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED'>('ALL');

  const fetchCourses = async () => {
    setLoading(true);
    const result = await getInstructorCoursesAction();
    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không thể tải danh sách khóa học.');
      setLoading(false);
      return;
    }

    const mapped = result.data.filter((course: CourseDto) => course.creatorResourceKind === 'COURSE').map((course: CourseDto) => ({
      id: course.id,
      title: course.title,
      status: (course.status || 'DRAFT') as InstructorCourseView['status'],
      reviewStatus: course.reviewStatus ?? (course.latestSubmission?.status as InstructorCourseView['reviewStatus']) ?? null,
      reviewReason: course.latestSubmission?.reason ?? null,
      price: Number(course.price),
      enrollments: course.enrollmentCount ?? 0,
      lessons: Number(course.totalLessons || 0),
      hasThumbnail: Boolean(course.thumbnail),
      updatedAt: formatDateVi(course.updatedAt),
    }));

    setCourses(mapped);
    setErrorMessage(null);
    setLoading(false);
  };

  useEffect(() => {
    return scheduleTask(() => void fetchCourses());
  }, []);

  const stats = useMemo(() => {
    const published = courses.filter((course) => course.status === 'PUBLISHED').length;
    const submitted = courses.filter((course) => course.reviewStatus === 'SUBMITTED').length;
    const changesRequested = courses.filter((course) => course.reviewStatus === 'CHANGES_REQUESTED').length;
    const draft = courses.filter((course) => course.status === 'DRAFT').length;
    const totalEnrollments = courses.reduce((sum, course) => sum + course.enrollments, 0);
    return { published, submitted, changesRequested, draft, totalEnrollments };
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesSearch = course.title.toLowerCase().includes(search.trim().toLowerCase());
      let matchesStatus = true;
      if (statusFilter === 'ALL') {
        matchesStatus = true;
      } else if (statusFilter === 'SUBMITTED') {
        matchesStatus = course.reviewStatus === 'SUBMITTED';
      } else if (statusFilter === 'CHANGES_REQUESTED') {
        matchesStatus = course.reviewStatus === 'CHANGES_REQUESTED';
      } else if (statusFilter === 'APPROVED') {
        matchesStatus = course.reviewStatus === 'APPROVED';
      } else if (statusFilter === 'DRAFT') {
        matchesStatus = course.status === 'DRAFT' && !course.reviewStatus;
      } else {
        matchesStatus = course.status === statusFilter;
      }
      return matchesSearch && matchesStatus;
    });
  }, [courses, search, statusFilter]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Khóa học cũ"
        description="Mở và duy trì Course Creator đã tạo trước đây. Nội dung Creator mới được tạo trong mục Content."
        variant="workspace"
        actions={
          <Button onClick={() => router.push('/creator/studio/contents/create')} className="rounded-xl font-bold shadow-xs">
            <PlusCircle className="mr-2 size-4" />
            Tạo Content
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <MetricCard
          label="Đã xuất bản"
          value={loading ? '...' : stats.published.toLocaleString('vi-VN')}
          hint="Đang hiển thị công khai"
          tone="success"
        />
        <MetricCard
          label="Đang kiểm duyệt"
          value={loading ? '...' : stats.submitted.toLocaleString('vi-VN')}
          hint="Chờ Admin xét duyệt"
          tone="primary"
        />
        <MetricCard
          label="Cần chỉnh sửa"
          value={loading ? '...' : stats.changesRequested.toLocaleString('vi-VN')}
          hint="Yêu cầu sửa đổi từ Admin"
          tone={stats.changesRequested > 0 ? 'danger' : 'default'}
        />
        <MetricCard
          label="Bản nháp"
          value={loading ? '...' : stats.draft.toLocaleString('vi-VN')}
          hint="Đang biên tập"
          tone="default"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-white/50 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Course đã tạo</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Nội dung cũ tiếp tục mở đúng phiên bản và luồng chỉnh sửa.</CardDescription>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_200px] md:w-[560px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm Course cũ..."
                className="rounded-xl pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              aria-label="Lọc trạng thái khóa học"
              options={[
                { label: 'Tất cả trạng thái', value: 'ALL' },
                { label: 'Đang chờ duyệt', value: 'SUBMITTED' },
                { label: 'Cần chỉnh sửa', value: 'CHANGES_REQUESTED' },
                { label: 'Đã duyệt', value: 'APPROVED' },
                { label: 'Bản nháp', value: 'DRAFT' },
                { label: 'Đã xuất bản', value: 'PUBLISHED' },
                { label: 'Đã ẩn', value: 'ARCHIVED' },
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
              actionLabel="Tạo Content mới"
              onAction={() => router.push('/creator/studio/contents/create')}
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
                    {course.reviewStatus === 'SUBMITTED' && (
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-800">
                        Đang chờ duyệt
                      </span>
                    )}
                    {course.reviewStatus === 'CHANGES_REQUESTED' && (
                      <span
                        className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[10px] font-bold text-orange-800"
                        title={course.reviewReason || undefined}
                      >
                        Yêu cầu sửa đổi
                      </span>
                    )}
                    {course.reviewStatus === 'APPROVED' && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        Đã duyệt (chờ xuất bản)
                      </span>
                    )}
                    {!course.hasThumbnail && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Thiếu thumbnail</span>
                    )}
                    {course.lessons === 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">Chưa có bài học</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted-foreground">
                    <span>Giá: {formatVnd(course.price, { freeLabel: 'Miễn phí' })}</span>
                    <span>Lượt ghi danh: {course.enrollments}</span>
                    <span>Bài học: {course.lessons}</span>
                    <span>Cập nhật: {course.updatedAt}</span>
                  </div>
                  {course.reviewStatus === 'CHANGES_REQUESTED' && course.reviewReason && (
                    <p className="text-xs text-orange-700 bg-orange-50/80 rounded-lg p-2 border border-orange-200/80">
                      <strong>Lý do từ Admin:</strong> {course.reviewReason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {course.reviewStatus === 'CHANGES_REQUESTED' && (
                    <Button size="sm" className="h-8 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}`)}>
                      <FileEdit className="mr-1.5 size-3.5" /> Chỉnh sửa theo góp ý
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}/learners`)}>
                    <BookOpen className="mr-1.5 size-3.5" /> Học viên & Điểm
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}/detail`)}>
                    <Eye className="mr-1.5 size-3.5" /> Preview
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}?step=1`)}>
                    <FileEdit className="mr-1.5 size-3.5" /> Thông tin
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold bg-white/70 shadow-xs" onClick={() => router.push(`/creator/studio/courses/${course.id}?step=3`)}>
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
