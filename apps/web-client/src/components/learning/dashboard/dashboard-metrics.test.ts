import { describe, expect, it } from 'vitest';
import type { LearnerActivityEventDto, RoadmapResumeEntry } from '@lms/types';
import type { LearnerCreatorPathManifestDto, MyCourseSummary } from '@/app/actions/learning';
import { countCompletedDashboardCourses, countSavedRoadmapPositions, countUnlockedCreatorPaths, getDashboardRecentEvents, getStandaloneDashboardCourses, summarizeDashboardActivity, toRoadmapEvent } from './dashboard-metrics';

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
  it('counts only real saved Roadmap positions in the KPI and activity windows', () => {
    const now = Date.parse('2026-12-16T12:00:00.000Z');
    const entries = [
      { ...roadmap('role-a', '2026-12-15T12:00:00.000Z'), cursorItemId: 'item-a' },
      { ...roadmap('role-b', '2026-12-08T12:00:00.000Z'), nextItemId: 'item-b' },
      { ...roadmap('role-c', '2026-12-08T12:00:00.000Z'), cursorItemId: 'saved-c' },
      roadmap('view-only', '2026-12-15T12:00:00.000Z'),
      roadmap('old', '2026-11-01T12:00:00.000Z'),
    ];

    expect(countSavedRoadmapPositions(entries)).toBe(2);
    expect(summarizeDashboardActivity({ last7Days: 3, last30Days: 8 }, entries, now)).toEqual({ last7Days: 4, last30Days: 10 });
  });

  it('uses a viewed label when a standard Roadmap has no saved position', () => {
    expect(toRoadmapEvent({ ...roadmap('view-only', '2026-12-16T10:00:00.000Z'), nextItemId: 'candidate-item' }).label).toBe('Roadmap đã xem gần đây');
  });

  it('counts only Creator paths with unlocked learning content', () => {
    expect(countUnlockedCreatorPaths([
      path('unlocked', 'course-a'),
      { ...path('locked', 'course-b'), entitledContentIds: [] },
    ])).toBe(1);
    expect(countUnlockedCreatorPaths(null)).toBeNull();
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

  it('excludes Creator Path content and inaccessible courses from independent courses', () => {
    const courses = [
      course('path-content'),
      course('standalone'),
      { ...course('skill'), creatorResourceKind: 'SKILL' as const },
      { ...course('revoked'), accessStatus: 'REVOKED' as const },
      { ...course('unavailable'), courseAvailability: 'UNAVAILABLE' as const },
      { ...course('curriculum-unavailable'), curriculumAvailability: 'UNAVAILABLE' as const },
    ];
    const paths = [path('path-a', 'path-content'), path('path-b', 'path-content')];

    expect(getStandaloneDashboardCourses(courses, paths).map(({ id }) => id)).toEqual(['standalone']);
  });

  it('counts completion only after the completion outcome is confirmed', () => {
    expect(countCompletedDashboardCourses([
      { ...course('pending'), progressPercent: 100, completionOutcome: 'IN_PROGRESS' },
      { ...course('no-decision'), progressPercent: 100 },
      { ...course('completed'), completionOutcome: 'COMPLETED' },
      { ...course('revoked'), completionOutcome: 'REVOKED' },
    ])).toBe(1);
    expect(countCompletedDashboardCourses(null)).toBeNull();
  });

  it('keeps activity metrics unavailable if either source failed', () => {
    expect(summarizeDashboardActivity(null, [roadmap('role', '2026-12-16T10:00:00.000Z')], Date.parse('2026-12-16T12:00:00.000Z'))).toBeNull();
    expect(getDashboardRecentEvents(null, null, Date.parse('2026-12-16T12:00:00.000Z'))).toBeNull();
  });
});
