import type { LearnerActivityEventDto, RoadmapResumeEntry } from '@lms/types';
import type { LearnerCreatorPathManifestDto, MyCourseSummary } from '@/app/actions/learning';

type RoadmapPositionEntry = Pick<RoadmapResumeEntry, 'updatedAt' | 'cursorItemId'>;

function isRecent(value: string, now: number, days: number): boolean {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= now && now - timestamp <= days * 24 * 60 * 60 * 1000;
}

function hasSavedRoadmapPosition(entry: Pick<RoadmapResumeEntry, 'cursorItemId'>): boolean {
  return Boolean(entry.cursorItemId);
}

export function countSavedRoadmapPositions(entries: readonly RoadmapPositionEntry[]): number {
  return entries.filter(hasSavedRoadmapPosition).length;
}

export function countUnlockedCreatorPaths(paths: readonly LearnerCreatorPathManifestDto[] | null): number | null {
  return paths?.filter((path) => (path.entitledContentIds?.length ?? 0) > 0).length ?? null;
}

function hasCourseAccess(course: MyCourseSummary): boolean {
  return course.accessStatus !== 'REVOKED' && course.accessStatus !== 'UNAVAILABLE'
    && course.courseAvailability !== 'UNAVAILABLE' && course.curriculumAvailability !== 'UNAVAILABLE'
    && course.completionOutcome !== 'REVOKED';
}

export function countCompletedDashboardCourses(courses: readonly MyCourseSummary[] | null): number | null {
  return courses?.filter((course) => hasCourseAccess(course) && course.completionOutcome === 'COMPLETED').length ?? null;
}

export function summarizeDashboardActivity(
  activity: { last7Days: number; last30Days: number } | null,
  roadmapEntries: readonly RoadmapPositionEntry[] | null,
  now: number,
): { last7Days: number; last30Days: number } | null {
  if (!activity || !roadmapEntries) return null;
  const countSavedPositions = (days: number) => roadmapEntries.filter((entry) =>
    hasSavedRoadmapPosition(entry) && isRecent(entry.updatedAt, now, days),
  ).length;
  return {
    last7Days: activity.last7Days + countSavedPositions(7),
    last30Days: activity.last30Days + countSavedPositions(30),
  };
}

export function toRoadmapEvent(entry: RoadmapResumeEntry): LearnerActivityEventDto {
  const itemId = entry.cursorItemId ?? entry.nextItemId;
  const hasSavedPosition = hasSavedRoadmapPosition(entry);
  const href = itemId
    ? `/roadmaps/${encodeURIComponent(entry.slug)}/items/${encodeURIComponent(itemId)}`
    : `/roadmaps/${encodeURIComponent(entry.slug)}`;
  return {
    id: `roadmap:${entry.roadmapId}`,
    type: 'ROADMAP_CHECKPOINT',
    category: 'ROADMAP',
    occurredAt: entry.updatedAt,
    label: hasSavedPosition ? 'Vị trí Roadmap đã lưu' : 'Roadmap đã xem gần đây',
    title: entry.title,
    detail: `${entry.summary.requiredCompleted}/${entry.summary.requiredTotal} mục cốt lõi đã tự ghi nhận`,
    href,
  };
}

export function getDashboardRecentEvents(
  activityEvents: readonly LearnerActivityEventDto[] | null,
  roadmapEntries: readonly RoadmapResumeEntry[] | null,
  now: number,
  limit = 5,
): LearnerActivityEventDto[] | null {
  if (!activityEvents && !roadmapEntries) return null;
  const recentActivity = (activityEvents ?? []).filter((event) => event.category !== 'ROADMAP' && isRecent(event.occurredAt, now, 30));
  const recentRoadmaps = (roadmapEntries ?? [])
    .filter((entry) => isRecent(entry.updatedAt, now, 30))
    .map(toRoadmapEvent);
  return [...recentActivity, ...recentRoadmaps]
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))
    .slice(0, Math.max(0, limit));
}

export function getStandaloneDashboardCourses(
  courses: readonly MyCourseSummary[],
  paths: readonly LearnerCreatorPathManifestDto[],
): MyCourseSummary[] {
  const pathContentIds = new Set<string>();
  for (const path of paths) {
    for (const id of path.entitledContentIds ?? []) {
      if (id) pathContentIds.add(id);
    }
    const entries = Array.isArray(path.manifest.entries) ? path.manifest.entries : [];
    for (const item of entries) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const contentId = (item as Record<string, unknown>).contentId;
      if (typeof contentId === 'string' && contentId) pathContentIds.add(contentId);
    }
  }
  return courses.filter((course) => hasCourseAccess(course)
    && (course.creatorResourceKind === undefined || course.creatorResourceKind === 'COURSE')
    && !pathContentIds.has(course.id));
}
