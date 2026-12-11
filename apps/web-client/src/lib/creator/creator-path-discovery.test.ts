import { describe, expect, it } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import {
  DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS,
  filterCreatorPaths,
  getCreatorPathEnrollmentStatus,
  getCreatorPathTopicCounts,
  getVisibleCreatorPathTopics,
  paginateCreatorPaths,
  resolveLearnerEnrollmentLookupState,
} from './creator-path-discovery';

function createPath(overrides: Partial<CreatorLearningPathPublicDto> = {}): CreatorLearningPathPublicDto {
  return {
    id: 'path', slug: 'path', revision: 1, creatorId: 'creator-a', creatorName: 'Creator A',
    schemaVersion: 2, learningMode: 'FREE', title: 'Lộ trình nền tảng', description: 'Kiến thức cơ bản.', goal: '', targetAudience: '',
    prerequisites: [], estimatedHours: 2, publishedAt: '2026-10-23T00:00:00.000Z', fingerprint: 'snapshot',
    stages: [{ id: 'stage', title: 'Nền tảng', entries: [] }],
    ...overrides,
  };
}

describe('Creator Path discovery helpers', () => {
  it('counts a path once per topic using case-insensitive path, stage, and available Content names', () => {
    const path = createPath({
      title: 'React Foundations',
      description: 'Làm việc với DATABASE và SQL.',
      stages: [{
        id: 'stage', title: 'Backend API', entries: [{
          id: 'entry', kind: 'CONTENT', contentId: 'docker-1', title: 'Docker căn bản', context: '', href: '/courses/docker',
          availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null,
        }],
      }],
    });
    const counts = getCreatorPathTopicCounts([path]);

    expect(counts.ALL).toBe(1);
    expect(counts.WEB).toBe(1);
    expect(counts.FRONTEND).toBe(1);
    expect(counts.BACKEND).toBe(1);
    expect(counts.DATABASE).toBe(1);
    expect(counts.DEVOPS).toBe(1);
  });

  it('excludes unavailable entries and hides zero-count topics while keeping selected topic visible', () => {
    const unavailableOnly = createPath({
      id: 'unavailable-devops',
      slug: 'unavailable-devops',
      title: 'Lộ trình tổng hợp',
      stages: [{
        id: 'stage',
        title: 'Chặng 1',
        entries: [{
          id: 'entry-u', kind: 'CONTENT', contentId: 'c-u', title: 'Docker & Kubernetes nâng cao', context: '',
          href: '/courses/docker', availability: 'UNAVAILABLE', access: 'UNKNOWN', price: null, reason: null,
        }],
      }],
    });
    const partialAvailable = createPath({
      id: 'partial-frontend',
      slug: 'partial-frontend',
      title: 'Hành trình Frontend',
      stages: [{
        id: 'stage',
        title: 'Chặng 1',
        entries: [
          {
            id: 'entry-ok', kind: 'CONTENT', contentId: 'c-react', title: 'React thực chiến', context: '',
            href: '/courses/react', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null,
          },
          {
            id: 'entry-bad', kind: 'CONTENT', contentId: 'c-k8s', title: 'Kubernetes bị ẩn', context: '',
            href: '/courses/k8s', availability: 'UNAVAILABLE', access: 'UNKNOWN', price: null, reason: null,
          },
        ],
      }],
    });

    const counts = getCreatorPathTopicCounts([unavailableOnly, partialAvailable]);
    expect(counts.ALL).toBe(2);
    expect(counts.DEVOPS).toBe(0);
    expect(counts.FRONTEND).toBe(1);
    expect(counts.WEB).toBe(1);

    const visibleDefault = getVisibleCreatorPathTopics(counts).map((topic) => topic.id);
    expect(visibleDefault).toContain('ALL');
    expect(visibleDefault).toContain('FRONTEND');
    expect(visibleDefault).not.toContain('DEVOPS');
    expect(visibleDefault).not.toContain('AI_DATA');

    const visibleSelected = getVisibleCreatorPathTopics(counts, 'DEVOPS').map((topic) => topic.id);
    expect(visibleSelected).toContain('DEVOPS');
  });

  it('does not count stage metadata when that stage has no available Content', () => {
    const mixedAvailabilityPath = createPath({
      id: 'mixed-availability',
      slug: 'mixed-availability',
      title: 'Lộ trình công nghệ',
      description: 'Kiến thức nền tảng.',
      goal: 'Tạo ứng dụng.',
      stages: [
        {
          id: 'available-stage',
          title: 'Nền tảng',
          entries: [{
            id: 'available-react', kind: 'CONTENT', contentId: 'react-content', title: 'React cơ bản', context: '',
            href: '/courses/react', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null,
          }],
        },
        {
          id: 'unavailable-stage',
          title: 'DevOps triển khai',
          description: 'Docker và Kubernetes.',
          entries: [{
            id: 'unavailable-devops', kind: 'CONTENT', contentId: 'devops-content', title: 'Docker nâng cao', context: '',
            href: null, availability: 'UNAVAILABLE', access: 'UNKNOWN', price: null, reason: null,
          }],
        },
      ],
    });

    const counts = getCreatorPathTopicCounts([mixedAvailabilityPath]);

    expect(counts.WEB).toBe(1);
    expect(counts.DEVOPS).toBe(0);
  });

  it('keeps unknown duration and price only in all filters and at the end of either price sort', () => {
    const free = createPath({ id: 'free', slug: 'free', estimatedHours: 0.5, publishedAt: '2026-10-21T00:00:00.000Z' });
    const paid = createPath({
      id: 'paid', slug: 'paid', learningMode: 'SEQUENTIAL', estimatedHours: 2,
      stages: [{ id: 'stage', title: 'Stage', entries: [{
        id: 'paid-entry', kind: 'CONTENT', contentId: 'paid-content', title: 'Content', context: '',
        href: '/courses/paid-content', availability: 'AVAILABLE', access: 'PAID', price: 1200, reason: null,
      }] }],
    });
    const unknown = createPath({
      id: 'unknown', slug: 'unknown', estimatedHours: null,
      stages: [{ id: 'stage', title: 'Stage', entries: [{
        id: 'unavailable-entry', kind: 'CONTENT', contentId: 'unknown-content', title: 'Content', context: '',
        href: '/courses/unknown-content', availability: 'UNAVAILABLE', access: 'UNKNOWN', price: null, reason: null,
      }] }],
    });
    const paths = [free, paid, unknown];

    expect(filterCreatorPaths(paths, DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS).map(({ id }) => id)).toEqual(['paid', 'unknown', 'free']);
    expect(filterCreatorPaths(paths, { ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS, duration: 'UNDER_1_HOUR' }).map(({ id }) => id)).toEqual(['free']);
    expect(filterCreatorPaths(paths, { ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS, price: 'FREE' }).map(({ id }) => id)).toEqual(['free']);
    expect(filterCreatorPaths(paths, { ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS, price: 'PAID' }).map(({ id }) => id)).toEqual(['paid']);
    expect(filterCreatorPaths(paths, { ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS, sort: 'PRICE_ASC' }).map(({ id }) => id)).toEqual(['free', 'paid', 'unknown']);
    expect(filterCreatorPaths(paths, { ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS, sort: 'PRICE_DESC' }).map(({ id }) => id)).toEqual(['paid', 'free', 'unknown']);
  });

  it('intersects selected filters and restores the full set from default filters', () => {
    const matching = createPath({
      id: 'matching', slug: 'matching', title: 'Backend API', creatorId: 'creator-a',
      learningMode: 'SEQUENTIAL', estimatedHours: 2,
      stages: [{ id: 'stage', title: 'Server', entries: [{
        id: 'paid-entry', kind: 'CONTENT', contentId: 'content', title: 'REST API', context: '',
        href: '/courses/content', availability: 'AVAILABLE', access: 'PAID', price: 1200, reason: null,
      }] }],
    });
    const otherCreator = createPath({ ...matching, id: 'creator-b', slug: 'creator-b', creatorId: 'creator-b' });
    const otherTopic = createPath({
      ...matching, id: 'frontend', slug: 'frontend', title: 'React UI', goal: 'Giao diện cho web', creatorId: 'creator-a',
      stages: [{ id: 'stage-ui', title: 'Giao diện', entries: [] }],
    });
    const paths = [matching, otherCreator, otherTopic];
    const filters = {
      ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS,
      topic: 'BACKEND' as const,
      price: 'PAID' as const,
      duration: 'ONE_TO_THREE_HOURS' as const,
      creatorIds: ['creator-a'],
    };

    expect(filterCreatorPaths(paths, filters).map(({ id }) => id)).toEqual(['matching']);
    expect(filterCreatorPaths(paths, DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS)).toEqual(paths);
  });

  it('paginates six results per page and clamps out-of-range requests to the final page', () => {
    const paths = Array.from({ length: 10 }, (_, index) => createPath({ id: 'path-' + index, slug: 'path-' + index }));
    const first = paginateCreatorPaths(paths, 1);
    const second = paginateCreatorPaths(paths, 2);
    const beyond = paginateCreatorPaths(paths, 9);

    expect(first).toMatchObject({ page: 1, totalPages: 2, total: 10 });
    expect(first.items).toHaveLength(6);
    expect(second).toMatchObject({ page: 2, totalPages: 2, total: 10 });
    expect(second.items).toHaveLength(4);
    expect(beyond.page).toBe(2);
  });

  it('projects learner content enrollment accurately without claiming full-path ownership or misclassifying errors', () => {
    const paidFixedPath = createPath({
      id: 'paid-fixed',
      pricingModel: 'PATH_FIXED',
      priceVnd: 199_000,
      trialContentId: 'c1',
      stages: [{
        id: 's1',
        title: 'Chặng 1',
        entries: [
          { id: 'e1', kind: 'CONTENT', contentId: 'c1', courseVersionId: 'v2', title: 'Bài 1', context: '', href: '/courses/c1', availability: 'AVAILABLE', access: 'PAID', price: 100_000, reason: null },
          { id: 'e1-dup', kind: 'CONTENT', contentId: 'c1', courseVersionId: 'v2', title: 'Bài 1 lặp', context: '', href: '/courses/c1', availability: 'AVAILABLE', access: 'PAID', price: 100_000, reason: null },
          { id: 'e2', kind: 'CONTENT', contentId: 'c2', courseVersionId: 'v1', title: 'Bài 2', context: '', href: '/courses/c2', availability: 'AVAILABLE', access: 'PAID', price: 150_000, reason: null },
          { id: 'e3', kind: 'EXTERNAL_FREE', title: 'Doc ngoài', context: '', href: 'https://mdn.dev', availability: 'AVAILABLE', access: 'EXTERNAL', price: null, reason: null },
        ],
      }],
    });
    const freePath = createPath({
      id: 'free-path',
      pricingModel: 'PATH_FIXED',
      priceVnd: 0,
      stages: [{
        id: 's1',
        title: 'Chặng 1',
        entries: [
          { id: 'e1', kind: 'CONTENT', contentId: 'c1', title: 'Bài miễn phí', context: '', href: '/courses/c1', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null },
        ],
      }],
    });
    const zeroContentPath = createPath({ id: 'zero-content', pricingModel: 'PATH_FIXED', priceVnd: 0, stages: [{ id: 's1', title: 'Trống', entries: [] }] });

    expect(getCreatorPathEnrollmentStatus(paidFixedPath, { status: 'guest' })).toBeUndefined();
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, { status: 'loading' })).toBeUndefined();
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, { status: 'error' })).toMatchObject({
      tone: 'neutral',
      label: 'Xem chi tiết để kiểm tra quyền học',
    });

    // Unenrolled paid with valid trial
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, { status: 'ready', enrollmentsByContentId: new Map() })).toMatchObject({
      tone: 'locked',
      label: 'Chưa ghi danh',
      hint: 'Có nội dung học thử',
      enrolledCount: 0,
      totalCount: 2,
    });

    // Free unenrolled is never treated as enrolled
    expect(getCreatorPathEnrollmentStatus(freePath, { status: 'ready', enrollmentsByContentId: new Map() })).toMatchObject({
      tone: 'free',
      label: 'Miễn phí · chưa ghi danh',
      enrolledCount: 0,
      totalCount: 1,
    });

    // Revoked/unavailable enrollments do not count as active
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, {
      status: 'ready',
      enrollmentsByContentId: new Map([
        ['c1', { id: 'c1', accessStatus: 'REVOKED' }],
        ['c2', { id: 'c2', accessStatus: 'UNAVAILABLE' }],
      ]),
    })).toMatchObject({
      tone: 'locked',
      enrolledCount: 0,
      totalCount: 2,
    });

    // Partial enrollment (1/2)
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, {
      status: 'ready',
      enrollmentsByContentId: new Map([
        ['c1', { id: 'c1', accessStatus: 'ACTIVE', courseVersionId: 'v2' }],
      ]),
    })).toMatchObject({
      tone: 'partial',
      label: 'Đã ghi danh 1/2 nội dung',
      enrolledCount: 1,
      totalCount: 2,
    });

    // All Content enrolled (2/2) with pinned version mismatch
    expect(getCreatorPathEnrollmentStatus(paidFixedPath, {
      status: 'ready',
      enrollmentsByContentId: new Map([
        ['c1', { id: 'c1', accessStatus: 'ACTIVE', courseVersionId: 'v1' }],
        ['c2', { id: 'c2', accessStatus: 'ACTIVE', courseVersionId: 'v1' }],
      ]),
    })).toMatchObject({
      tone: 'enrolled',
      label: 'Đã ghi danh 2/2 nội dung',
      enrolledCount: 2,
      totalCount: 2,
      hasUnavailableOrVersionMismatch: true,
    });

    // Zero content path never divides by zero or renders 0/0
    expect(getCreatorPathEnrollmentStatus(zeroContentPath, {
      status: 'ready',
      enrollmentsByContentId: new Map(),
    })).toMatchObject({
      tone: 'neutral',
      label: 'Xem chi tiết để kiểm tra quyền học',
      enrolledCount: 0,
      totalCount: 0,
    });

    // Account switch / logout / stale generation isolation
    const staleCache = {
      userId: 'user-a',
      authGeneration: 1,
      state: { status: 'ready' as const, enrollmentsByContentId: new Map([['c1', { id: 'c1', accessStatus: 'ACTIVE' as const }]]) },
    };
    expect(resolveLearnerEnrollmentLookupState({
      hydrated: true,
      authLoading: false,
      isAuthenticated: true,
      userId: 'user-b',
      authGeneration: 2,
      cache: staleCache,
    })).toEqual({ status: 'loading' });
    expect(resolveLearnerEnrollmentLookupState({
      hydrated: true,
      authLoading: false,
      isAuthenticated: false,
      userId: null,
      authGeneration: 3,
      cache: staleCache,
    })).toEqual({ status: 'guest' });
    expect(resolveLearnerEnrollmentLookupState({
      hydrated: true,
      authLoading: false,
      isAuthenticated: true,
      userId: 'user-a',
      authGeneration: 1,
      cache: staleCache,
    })).toEqual(staleCache.state);
  });

  it('does not advertise a trial whose Content is unavailable', () => {
    const path = createPath({
      id: 'unavailable-trial',
      slug: 'unavailable-trial',
      pricingModel: 'PATH_FIXED',
      priceVnd: 199_000,
      trialContentId: 'trial-content',
      stages: [{
        id: 'stage',
        title: 'Chặng 1',
        entries: [{
          id: 'trial-entry', kind: 'CONTENT', contentId: 'trial-content', title: 'Bài học thử', context: '',
          href: null, availability: 'UNAVAILABLE', access: 'UNKNOWN', price: null, reason: null,
        }],
      }],
    });

    const status = getCreatorPathEnrollmentStatus(path, {
      status: 'ready',
      enrollmentsByContentId: new Map(),
    });

    expect(status).toMatchObject({ tone: 'locked', label: 'Chưa ghi danh' });
    expect(status?.hint).toBeUndefined();
  });
});
