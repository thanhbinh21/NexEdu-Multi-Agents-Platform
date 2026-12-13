import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  getMyCoursesAction,
  getMyLearnerCreatorPathManifestsAction,
} from '@/app/actions/learning';
import { MyCoursesView } from '@/components/learning/dashboard/my-courses-view';
import { CourseTabs } from '@/components/learning/dashboard/course-tabs';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';

export default async function MyCoursesPage(props?: {
  searchParams?: Promise<{ pathId?: string | string[] }>;
}) {
  const [pathsResult, coursesResult, resolvedSearchParams] = await Promise.all([
    getMyLearnerCreatorPathManifestsAction(),
    getMyCoursesAction(),
    props?.searchParams ?? Promise.resolve(undefined),
  ]);

  if (pathsResult.code === 401 || coursesResult.code === 401) {
    redirect('/login?returnTo=%2Fdashboard%2Fcourses');
  }

  const rawPathId = resolvedSearchParams?.pathId;
  const initialSelectedPathId = typeof rawPathId === 'string' && rawPathId.trim().length > 0
    ? rawPathId.trim()
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Khóa học của tôi"
        description="Quản lý các lộ trình học tập bạn sở hữu và tiếp tục đúng bài học đang dở."
        variant="workspace"
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard/creator-paths">Lộ trình đã mở khóa</Link>
            </Button>
            <Button asChild>
              <Link href="/creator-paths">Khám phá lộ trình Creator</Link>
            </Button>
          </div>
        )}
      />
      <CourseTabs active="courses" />
      <MyCoursesView
        initialPathsResult={pathsResult}
        initialCoursesResult={coursesResult}
        initialSelectedPathId={initialSelectedPathId}
      />
    </div>
  );
}
