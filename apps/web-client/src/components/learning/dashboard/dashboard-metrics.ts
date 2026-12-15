import type { LearnerActivityEventDto, RoadmapResumeEntry } from '@lms/types';
import type { LearnerCreatorPathManifestDto, MyCourseSummary } from '@/app/actions/learning';

function isRecent(value: string, now: number, days: number): boolean {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= now && now - timestamp <= days * 24 * 60 * 60 * 1000;
}

export function summarizeDashboardActivity(
  activity: { last7Days: number; last30Days: number } | null,
  roadmapEntries: readonly Pick<RoadmapResumeEntry, 'updatedAt'>[] | null,
  now: number,
): { last7Days: number; last30Days: number } | null {
  if (!activity || !roadmapEntries) return null;
  const countSavedPositions = (days: number) => roadmapEntries.filter((entry) => isRecent(entry.updatedAt, now, days)).length;
  return {
    last7Days: activity.last7Days + countSavedPositions(7),
    last30Days: activity.last30Days + countSavedPositions(30),
  };
}

export function toRoadmapEvent(entry: RoadmapResumeEntry): LearnerActivityEventDto {
  const itemId = entry.cursorItemId ?? entry.nextItemId;
  const href = itemId
    ? `/roadmaps/${encodeURIComponent(entry.slug)}/items/${encodeURIComponent(itemId)}`
    : `/roadmaps/${encodeURIComponent(entry.slug)}`;
  return {
    id: `roadmap:${entry.roadmapId}`,
    type: 'ROADMAP_CHECKPOINT',
    category: 'ROADMAP',
    occurredAt: entry.updatedAt,
    label: 'Vị trí học đã lưu',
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
  return courses.filter((course) => (course.creatorResourceKind === undefined || course.creatorResourceKind === 'COURSE')
    && !pathContentIds.has(course.id));
}
