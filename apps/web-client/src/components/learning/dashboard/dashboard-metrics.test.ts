import { describe, expect, it } from 'vitest';
import type { LearnerActivityEventDto, RoadmapResumeEntry } from '@lms/types';
import type { LearnerCreatorPathManifestDto, MyCourseSummary } from '@/app/actions/learning';
import { getDashboardRecentEvents, getStandaloneDashboardCourses, summarizeDashboardActivity, toRoadmapEvent } from './dashboard-metrics';

const roadmap = (id: string, updatedAt: string): RoadmapResumeEntry => ({
  roadmapId: id,
  slug: id,
  title: `Roadmap ${id}`,
  updatedAt,
  cursorItemId: null,
  nextItemId: null,
  choices: {},
  summary: {
    requiredTotal: 5,
    requiredCompleted: 2,
    recommendedTotal: 0,
    recommendedCompleted: 0,
    optionalTotal: 0,
    optionalCompleted: 0,
    unresolvedRequiredChoices: [],
    percent: 40,
  },
});

const activity = (id: string, occurredAt: string): LearnerActivityEventDto => ({
  id,
  type: 'LESSON_COMPLETED',
  category: 'LEARNING',
  occurredAt,
  label: 'Hoàn thành bài học',
  title: id,
  detail: null,
  href: '/dashboard/activity',
});

const path = (pathId: string, contentId: string): LearnerCreatorPathManifestDto => ({
  id: pathId,
  pathId,
  pathRevision: 1,
  pathFingerprint: 'fingerprint',
  sourceOrderId: null,
  accessType: 'FULL_PATH',
  manifest: { entries: [{ contentId }] },
  learningMode: 'FREE',
  contentOrder: [contentId],
  completedContentIds: [],
  unlockedContentIds: [contentId],
  entitledContentIds: [contentId],
  createdAt: '2026-01-01T00:00:00.000Z',
});

const course = (id: string): MyCourseSummary => ({
  id,
  title: id,
  slug: id,
  thumbnail: null,
  totalLessons: 1,
  totalDuration: 1,
  level: null,
  instructorId: null,
  enrolledAt: '2026-01-01T00:00:00.000Z',
  enrollmentType: 'FREE',
  progressPercent: 0,
  completedLessons: 0,
  totalWatchedSeconds: 0,
  lastLessonId: null,
  lastAccessedAt: '2026-01-01T00:00:00.000Z',
});

describe('learner dashboard metrics', () => {
  it('counts saved roadmap positions instead of summing topic totals across roadmaps', () => {
    const now = Date.parse('2026-12-16T12:00:00.000Z');
    const summary = summarizeDashboardActivity({ last7Days: 3, last30Days: 8 }, [
      roadmap('role-a', '2026-12-15T12:00:00.000Z'),
      roadmap('role-b', '2026-12-08T12:00:00.000Z'),
      roadmap('old', '2026-11-01T12:00:00.000Z'),
    ], now);

    expect(summary).toEqual({ last7Days: 4, last30Days: 10 });
  });

  it('merges recent saved Roadmap positions with learning events in date order', () => {
    const now = Date.parse('2026-12-16T12:00:00.000Z');
    const events = getDashboardRecentEvents([
      activity('lesson', '2026-12-15T12:00:00.000Z'),
      { ...activity('roadmap-event', '2026-12-15T11:00:00.000Z'), category: 'ROADMAP' },
    ], [
      roadmap('role', '2026-12-16T10:00:00.000Z'),
      roadmap('old', '2026-11-01T12:00:00.000Z'),
    ], now);

    expect(events?.map(({ id }) => id)).toEqual(['roadmap:role', 'lesson']);
  });

  it('links a saved Roadmap position to its item without carrying stale branch choices', () => {
    const event = toRoadmapEvent({
      ...roadmap('role / name', '2026-12-16T10:00:00.000Z'),
      cursorItemId: 'item/core',
      choices: { branch: 'old-choice' },
    });

    expect(event.href).toBe('/roadmaps/role%20%2F%20name/items/item%2Fcore');
    expect(event.href).not.toContain('choice.');
    expect(event.detail).not.toContain('Chưa chọn đủ nhánh');
  });

  it('does not count Creator Path content twice as standalone courses', () => {
    const courses = [
      course('path-content'),
      course('standalone'),
      { ...course('skill'), creatorResourceKind: 'SKILL' as const },
    ];
    const paths = [path('path-a', 'path-content'), path('path-b', 'path-content')];

    expect(getStandaloneDashboardCourses(courses, paths).map(({ id }) => id)).toEqual(['standalone']);
  });

  it('keeps activity metrics unavailable if either source failed', () => {
    expect(summarizeDashboardActivity(null, [roadmap('role', '2026-12-16T10:00:00.000Z')], Date.parse('2026-12-16T12:00:00.000Z'))).toBeNull();
    expect(getDashboardRecentEvents(null, null, Date.parse('2026-12-16T12:00:00.000Z'))).toBeNull();
  });
});
