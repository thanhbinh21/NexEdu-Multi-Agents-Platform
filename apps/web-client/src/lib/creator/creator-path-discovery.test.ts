import { describe, expect, it } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import {
  DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS,
  filterCreatorPaths,
  getCreatorPathTopicCounts,
  paginateCreatorPaths,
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
  it('counts a path once per topic using case-insensitive path, stage, and Content names', () => {
    const path = createPath({
      title: 'React Foundations',
      description: 'Làm việc với DATABASE và SQL.',
      stages: [{
        id: 'stage', title: 'Backend API', entries: [{
          id: 'entry', kind: 'CONTENT', title: 'Docker căn bản', context: '', href: '/courses/docker',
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
});
