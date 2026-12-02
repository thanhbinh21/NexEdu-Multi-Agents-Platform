import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getMyCoursesAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';

export default async function MyCoursesPage() {
  const result = await getMyCoursesAction();
  if (result.code === 401) redirect('/login?returnTo=%2Fdashboard%2Fcourses');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Khóa học của tôi"
        variant="workspace"
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/dashboard/creator-paths">Lộ trình đã mở khóa</Link></Button>
            <Button asChild><Link href="/creator-paths">Khám phá lộ trình Creator</Link></Button>
          </div>
        )}
      />
      {!result.success || !result.data ? (
        <div className="glass-panel space-y-3 rounded-2xl p-5" role="alert">
          <p>Chưa tải được danh sách khóa học.</p>
          <Button asChild variant="outline"><Link href="/dashboard/courses">Thử lại</Link></Button>
        </div>
      ) : result.data.length === 0 ? (
        <p className="glass-panel rounded-2xl p-5 text-sm text-muted-foreground">Bạn chưa ghi danh khóa học nào.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {result.data.map((course) => {
            const available = course.accessStatus !== 'REVOKED' && course.accessStatus !== 'UNAVAILABLE'
              && course.courseAvailability !== 'UNAVAILABLE' && course.curriculumAvailability !== 'UNAVAILABLE';
            const legacy = course.creatorResourceKind === 'CONTENT' || course.creatorResourceKind === 'SKILL';
            return (
              <li key={course.id} className="glass-panel flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
                <div className="min-w-0">
                  <h2 className="break-words font-semibold">{course.title || 'Khóa học'}</h2>
                  {legacy && <p className="text-sm text-muted-foreground">Nội dung đã ghi danh</p>}
                  {course.progressPercent != null && (
                    <p className="text-sm text-muted-foreground">Tiến độ {course.progressPercent}%</p>
                  )}
                </div>
                {available ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/learn/${encodeURIComponent(course.id)}?returnTo=%2Fdashboard%2Fcourses`}>Vào học</Link>
                  </Button>
                ) : (
                  <span className="text-sm text-muted-foreground">Hiện không thể truy cập</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
