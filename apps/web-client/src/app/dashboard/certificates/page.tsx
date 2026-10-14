'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, CheckCircle2, Clock, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader, SectionHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { getMyCertificatesAction, type MyCertificateSummary, type MyCourseSummary } from '@/app/actions/learning';
import { getMyEnrollmentsAction } from '@/app/actions/student';
import { useAppSelector } from '@/lib/redux/hooks';

export default function CertificatesPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);
  const [certificates, setCertificates] = useState<MyCertificateSummary[] | null>(null);
  const [enrollments, setEnrollments] = useState<MyCourseSummary[] | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    async function loadData() {
      const [certRes, enrollRes] = await Promise.all([
        getMyCertificatesAction(),
        getMyEnrollmentsAction(),
      ]);
      if (!certRes.success) {
        const message = certRes.message || 'Không thể tải chứng chỉ.';
        setErrorMessage(message);
        toast('error', 'Tải chứng chỉ thất bại', message);
      }
      setCertificates(certRes.success && certRes.data ? certRes.data : []);
      setEnrollments((enrollRes.success && enrollRes.data ? enrollRes.data : []) as MyCourseSummary[]);
    }
    void loadData();
  }, [isAuthenticated, isLoading, router]);

  const isFetching = certificates === null || enrollments === null;
  const receivedCerts = (certificates ?? []).filter((certificate) => certificate.status === 'ISSUED');
  const nearCompletion = useMemo(
    () => (enrollments ?? [])
      .filter((item): item is MyCourseSummary & { progressPercent: number; totalLessons: number; completedLessons: number } =>
        item.accessStatus !== 'REVOKED'
        && item.accessStatus !== 'UNAVAILABLE'
        && item.completionOutcome !== 'REVOKED'
        && typeof item.progressPercent === 'number'
        && typeof item.totalLessons === 'number'
        && typeof item.completedLessons === 'number',
      )
      .filter((item) => item.progressPercent >= 70 && item.progressPercent < 100)
      .sort((a, b) => b.progressPercent - a.progressPercent),
    [enrollments],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Thành tích"
        title="Chứng chỉ của tôi"
        description="Quản lý và tải các chứng chỉ bạn đã nhận được sau khi hoàn thành toàn bộ bài học và bài kiểm tra bắt buộc của khóa học."
        variant="workspace"
        actions={
          <Button asChild variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs">
            <Link href="/dashboard/courses">Xem khóa học của tôi</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Đã nhận"
          value={isFetching ? '...' : receivedCerts.length.toString()}
          hint="Chứng chỉ đã cấp"
          icon={<Award className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Sắp đủ điều kiện"
          value={isFetching ? '...' : nearCompletion.length.toString()}
          hint="Tiến độ từ 70% trở lên"
          icon={<Clock className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Người nhận"
          value={user?.name || '-'}
          hint="Tên hiển thị trên chứng chỉ"
          icon={<Trophy className="size-5" />}
          tone="default"
        />
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50/50 p-4 text-sm font-semibold text-amber-800">
          {errorMessage}
        </div>
      )}

      {isFetching ? (
        <LoadingState title="Đang kiểm tra chứng chỉ..." />
      ) : receivedCerts.length === 0 && nearCompletion.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Chưa có chứng chỉ nào"
          description="Bạn chưa hoàn thành khóa học nào. Hãy hoàn thành các bài học và bài kiểm tra bắt buộc để tự động nhận chứng chỉ!"
          actionLabel="Khám phá khóa học"
          actionHref="/courses"
        />
      ) : (
        <div className="space-y-8">
          {receivedCerts.length > 0 && (
            <section className="space-y-4">
              <SectionHeader
                title="Chứng chỉ đã nhận"
                badge={`${receivedCerts.length}`}
              />
              <div className="grid gap-5 md:grid-cols-2">
                {receivedCerts.map((item) => {
                  const courseTitle = item.course?.title || item.courseTitle || 'Khóa học hoàn thành';
                  const courseHref = item.course?.slug
                    ? `/courses/${item.course.slug}`
                    : (item.courseId || item.course?.id)
                    ? `/learn/${item.courseId || item.course.id}`
                    : '/dashboard/courses';
                  const recipient = item.recipientName || user?.name || 'Học viên';

                  return (
                    <Card key={item.id} className="glass-panel rounded-2xl border-white/70 p-6 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                      <CardContent className="space-y-4 p-0">
                        <div className="flex items-start gap-4">
                          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 shadow-inner">
                            <Award className="size-6" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">Chứng chỉ hoàn thành</p>
                            <h3 className="mt-1 line-clamp-2 font-bold leading-tight text-foreground">{courseTitle}</h3>
                            <p className="mt-1 text-xs font-medium text-muted-foreground">Cấp cho: <span className="font-bold text-foreground">{recipient}</span></p>
                            <p className="mt-0.5 text-xs font-medium text-muted-foreground">Hoàn thành: {new Date(item.completedAt).toLocaleDateString('vi-VN')}</p>
                            <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Mã: {item.certificateNumber}</p>
                          </div>
                        </div>
                        <div className="flex gap-2 border-t border-white/60 pt-3">
                          <Button asChild variant="outline" className="flex-1 gap-2 rounded-xl font-bold bg-white/70">
                            <Link href={`/certificates/${encodeURIComponent(item.certificateNumber)}`}>
                              <Award className="size-4" /> Xem chứng chỉ
                            </Link>
                          </Button>
                          <Button asChild variant="ghost" className="flex-1 rounded-xl font-bold">
                            <Link href={courseHref}>Xem khóa học</Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

          {nearCompletion.length > 0 && (
            <section className="space-y-4">
              <SectionHeader
                title="Sắp đủ điều kiện"
                description="Các khóa học có tiến độ từ 70% trở lên"
              />
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {nearCompletion.map((item) => {
                  const remaining = Math.max(item.totalLessons - item.completedLessons, 0);
                  return (
                    <Card key={item.id} className="glass-panel rounded-2xl border-white/70 p-5 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                      <CardContent className="space-y-3 p-0">
                        <h3 className="line-clamp-2 font-bold leading-tight text-foreground">{item.title}</h3>
                        <p className="text-xs text-muted-foreground">{remaining} bài còn lại để nhận chứng chỉ</p>
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs font-semibold text-muted-foreground">
                            <span>Tiến độ</span>
                            <span className="text-primary font-bold">{item.progressPercent}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${item.progressPercent}%` }} />
                          </div>
                        </div>
                        <Button asChild className="w-full gap-2 rounded-xl font-bold shadow-xs">
                          <Link href={`/learn/${item.id}`}>
                            <Award className="size-4" /> Tiếp tục học
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
