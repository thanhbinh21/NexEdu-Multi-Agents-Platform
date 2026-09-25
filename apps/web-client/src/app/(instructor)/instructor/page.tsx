'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  PlusCircle,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { getCoursePublishGuardAction, getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';

function formatDate(value?: string) {
  if (!value) return 'Chưa cập nhật';
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function InstructorStudioHomePage() {
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [publishGuardStats, setPublishGuardStats] = useState({ ready: 0, incomplete: 0, unknown: 0 });

  useEffect(() => {
    const fetchCourses = async () => {
      setLoading(true);
      const result = await getInstructorCoursesAction();
      if (!result.success || !result.data) {
        setErrorMessage(result.message || 'Không tải được dữ liệu tổng quan từ API.');
        setCourses([]);
        setLoading(false);
        return;
      }

      setCourses(result.data);
      let ready = 0;
      let incomplete = 0;
      let unknown = 0;
      for (const course of result.data) {
        const guardResult = await getCoursePublishGuardAction(course.id);
        if (!guardResult.success || !guardResult.data) {
          unknown += 1;
          continue;
        }
        const guard = guardResult.data;
        if (guard.hasAtLeastOneLesson && guard.hasThumbnail && guard.priceValidForPaidCourse) ready += 1;
        else incomplete += 1;
      }
      setPublishGuardStats({ ready, incomplete, unknown });
      setErrorMessage('');
      setLoading(false);
    };

    void fetchCourses();
  }, []);

  const overviewStats = useMemo(() => {
    const total = courses.length;
    const published = courses.filter((course) => course.status === 'PUBLISHED').length;
    const draft = courses.filter((course) => (course.status || 'DRAFT') === 'DRAFT').length;
    const totalEnrollments = courses.reduce((acc, course) => acc + (course._count?.enrollments || 0), 0);
    return { total, published, draft, totalEnrollments };
  }, [courses]);

  const recentCourses = useMemo(
    () =>
      [...courses]
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
        .slice(0, 4),
    [courses],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Tổng quan Creator"
        description="Theo dõi nội dung, học viên và các việc cần xử lý để kênh của bạn vận hành trơn tru."
        variant="workspace"
        actions={
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link href="/instructor/courses/create">
              <PlusCircle className="mr-2 size-4" />
              Tạo khóa học mới
            </Link>
          </Button>
        }
      />

      {errorMessage && (
        <StatusMessage type="error" message={errorMessage} />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Tổng khóa học"
          value={loading ? '...' : overviewStats.total.toLocaleString('vi-VN')}
          hint={`${overviewStats.published} đã xuất bản · ${overviewStats.draft} bản nháp`}
          icon={<BookOpen className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Học viên"
          value={loading ? '...' : overviewStats.totalEnrollments.toLocaleString('vi-VN')}
          hint="Tổng lượt ghi danh"
          icon={<Users className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Sẵn sàng xuất bản"
          value={loading ? '...' : publishGuardStats.ready.toLocaleString('vi-VN')}
          hint={loading ? 'Đang kiểm tra...' : `${publishGuardStats.ready}/${overviewStats.total} đủ điều kiện`}
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Cần hoàn thiện"
          value={loading ? '...' : (publishGuardStats.incomplete + publishGuardStats.unknown).toLocaleString('vi-VN')}
          hint={publishGuardStats.unknown > 0 ? `${publishGuardStats.unknown} chưa kiểm tra được` : 'Thiếu bài học hoặc ảnh'}
          icon={<CircleAlert className="size-5" />}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="glass-panel rounded-2xl border-white/70 lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-white/50 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Nội dung cập nhật gần đây</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Mở trình biên tập để hoàn thiện, xem trước và xuất bản.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="rounded-xl text-xs font-bold hover:bg-white/60">
              <Link href="/instructor/courses">
                Xem tất cả <ArrowRight className="ml-1 size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loading ? (
              <LoadingState title="Đang tải danh sách khóa học..." />
            ) : recentCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Chưa có khóa học nào"
                description="Tạo khóa học đầu tiên để bắt đầu xây dựng nội dung bài giảng."
                actionLabel="Tạo khóa học"
                actionHref="/instructor/courses/create"
              />
            ) : (
              recentCourses.map((course) => (
                <Link key={course.id} href={`/instructor/courses/${course.id}?step=1`} className="block">
                  <div className="glass-panel rounded-xl border-white/70 p-4 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-bold text-foreground">{course.title}</p>
                      <StatusBadge status={course.status || 'DRAFT'} size="sm" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      Cập nhật: {formatDate(course.updatedAt || course.createdAt)} · {course._count?.enrollments || 0} học viên · {course.totalLessons || 0} bài học
                    </p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Checklist xuất bản</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">Hoàn thành các bước cần thiết trước khi chia sẻ nội dung.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5 pt-5 text-sm">
            {[
              'Thông tin cơ bản: tiêu đề, mô tả, danh mục, cấp độ, giá.',
              'Ảnh đại diện khóa học và chương trình đào tạo.',
              'Chương, bài học và nội dung video/text cho từng phần.',
              'Xem trước (preview) trước khi bấm xuất bản.',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <p className="text-xs leading-relaxed font-medium text-foreground">{item}</p>
              </div>
            ))}
            <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <CircleAlert className="size-3.5" /> Lưu ý trạng thái
              </div>
              <p className="mt-1 text-xs text-amber-700 leading-relaxed">Khóa ở bản nháp hoặc đã ẩn sẽ không hiển thị công khai với học viên.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[
          { href: '/instructor/analytics', title: 'Xem doanh thu', description: 'Theo dõi đơn hàng và doanh thu thực tế.', icon: TrendingUp },
          { href: '/instructor/qa', title: 'Hỏi đáp learner', description: 'Xem câu hỏi chưa trả lời và mở đúng bài học.', icon: CircleAlert },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="block">
            <Card className="h-full glass-panel rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
              <CardContent className="flex items-start gap-3.5 p-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <item.icon className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
