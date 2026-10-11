'use server';
import { getPublicCoursesAction, listInstructorsAction } from '@/app/actions/instructor';
import {
  getMyCoursesAction,
  getMyCertificatesAction,
  type MyCourseSummary,
} from '@/app/actions/learning';

export type DashboardSourceStatus = 'available' | 'unavailable' | 'stale';

export interface DashboardData {
  sourceErrors: string[];
  sourceStatus: {
    library: DashboardSourceStatus;
    catalog: DashboardSourceStatus;
    certificates: DashboardSourceStatus;
  };
  stats: {
    totalHours: number | null;
    coursesCompleted: number | null;
    certificates: number | null;
  };
  activeCourses: {
    id: string;
    slug: string | null;
    title: string | null;
    progress: number | null;
    thumbnail: string | null;
    instructor: string | null;
    lastAccessed: string;
  }[] | null;
  recommendedCourses: {
    id: string;
    slug: string;
    title: string;
    category: string;
    price: string;
    lessons: number;
  }[] | null;
  myCourses: MyCourseSummary[] | null;
}

export async function getDashboardData(expectedUserId?: string): Promise<{ success: boolean; data?: DashboardData; seeded: boolean }> {
  const [myCoursesSettled, publicSettled, certificatesSettled, creatorsSettled] = await Promise.allSettled([
    getMyCoursesAction(expectedUserId),
    getPublicCoursesAction(1, 6),
    getMyCertificatesAction(expectedUserId),
    listInstructorsAction(1, 50),
  ]);
  const myCoursesResult = myCoursesSettled.status === 'fulfilled' ? myCoursesSettled.value : null;
  const publicResult = publicSettled.status === 'fulfilled' ? publicSettled.value : null;
  const certificatesResult = certificatesSettled.status === 'fulfilled' ? certificatesSettled.value : null;
  const creatorNames = new Map(creatorsSettled.status === 'fulfilled' && creatorsSettled.value.success
    ? creatorsSettled.value.data?.items.map(profile => [profile.instructorId, profile.displayName] as const) ?? [] : []);

  const sourceStatus = {
    library: myCoursesResult?.success && Array.isArray(myCoursesResult.data) ? 'available' as const : 'unavailable' as const,
    catalog: publicResult?.success && Array.isArray(publicResult.data?.courses) ? 'available' as const : 'unavailable' as const,
    certificates: certificatesResult?.success && Array.isArray(certificatesResult.data) ? 'available' as const : 'unavailable' as const,
  };
  const myCourses = sourceStatus.library === 'available' ? myCoursesResult!.data! : null;
  const publicCourses = sourceStatus.catalog === 'available' ? publicResult!.data!.courses : null;
  const certificates = sourceStatus.certificates === 'available' ? certificatesResult!.data! : null;

  const dashboardData: DashboardData = {
    sourceErrors: [
      sourceStatus.library === 'unavailable' ? 'Thư viện khóa học' : null,
      sourceStatus.catalog === 'unavailable' ? 'Catalog khóa học' : null,
      sourceStatus.certificates === 'unavailable' ? 'Chứng chỉ' : null,
    ].filter((source): source is string => source !== null),
    sourceStatus,
    stats: {
      totalHours: myCourses?.reduce((acc: number, item: MyCourseSummary) => acc + Math.floor((item.totalWatchedSeconds || 0) / 3600), 0) ?? null,
      coursesCompleted: myCourses?.filter((item: MyCourseSummary) => item.completionOutcome === 'COMPLETED').length ?? null,
      certificates: certificates?.filter((certificate) => certificate.status === 'ISSUED').length ?? null,
    },
    activeCourses: myCourses === null ? null : myCourses
      .filter((c: MyCourseSummary) => c.completionOutcome !== 'COMPLETED' && c.accessStatus === 'ACTIVE' && c.progressPercent !== null)
      .sort((a: MyCourseSummary, b: MyCourseSummary) => new Date(b.lastAccessedAt).getTime() - new Date(a.lastAccessedAt).getTime())
      .slice(0, 3)
      .map((item: MyCourseSummary) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        progress: item.progressPercent,
        thumbnail: item.thumbnail,
        instructor: item.instructorId ? creatorNames.get(item.instructorId) ?? null : null,
        lastAccessed: new Date(item.lastAccessedAt || item.enrolledAt).toLocaleDateString('vi-VN'),
      })) ?? null,
    recommendedCourses: publicCourses?.slice(0, 3).map((item) => ({
      id: item.id,
      slug: item.slug,
      title: item.title,
      category: item.level,
      price: `${Number(item.price).toLocaleString('vi-VN')}đ`,
      lessons: item.totalLessons,
    })) ?? null,
    myCourses,
  };

  return {
    success: true,
    data: dashboardData,
    seeded: false,
  };
}
