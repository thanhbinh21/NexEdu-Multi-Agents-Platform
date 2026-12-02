import type { CreatorLearningPathOwnerDto } from '@lms/types';
import { describe, expect, it } from 'vitest';
import { filterAndSortCreatorPaths, summarizeCreatorPaths } from './learning-path-list';

type PathOverrides = Partial<Pick<CreatorLearningPathOwnerDto, 'status' | 'moderationStatus' | 'archivedAt' | 'updatedAt'>> & {
  title?: string;
  description?: string;
  goal?: string;
};

function path(id: string, overrides: PathOverrides = {}): CreatorLearningPathOwnerDto {
  return {
    id,
    slug: id,
    creatorId: 'creator-1',
    status: overrides.status ?? 'DRAFT',
    moderationStatus: overrides.moderationStatus ?? 'VISIBLE',
    moderationVersion: 1,
    moderationReason: null,
    moderatedBy: null,
    moderatedAt: null,
    draftRevision: 1,
    draftFingerprint: null,
    document: {
      title: overrides.title ?? `Path ${id}`,
      description: overrides.description ?? '',
      goal: overrides.goal ?? '',
      targetAudience: '',
      prerequisites: [],
      estimatedHours: null,
      stages: [],
    },
    publicRevision: null,
    publicFingerprint: null,
    archivedAt: overrides.archivedAt ?? null,
    updatedAt: overrides.updatedAt ?? '2026-01-01T00:00:00.000Z',
  };
}

describe('Creator Path owner list helpers', () => {
  it('counts disjoint groups, excludes deleted paths, and gives hidden moderation precedence', () => {
    const paths = [
      path('published', { status: 'PUBLISHED' }),
      path('draft', { status: 'DRAFT' }),
      path('stale-published', { status: 'PUBLISHED', archivedAt: '2026-02-01T00:00:00.000Z' }),
      path('hidden-archived', { status: 'ARCHIVED', moderationStatus: 'HIDDEN', archivedAt: '2026-02-01T00:00:00.000Z' }),
      path('deleted-hidden', { status: 'DELETED', moderationStatus: 'HIDDEN' }),
    ];

    expect(summarizeCreatorPaths(paths)).toEqual({
      total: 4,
      published: 1,
      draftArchived: 2,
      hidden: 1,
    });
  });

  it('filters by the same disjoint status groups and always omits deleted paths', () => {
    const paths = [
      path('published', { status: 'PUBLISHED' }),
      path('draft', { status: 'DRAFT' }),
      path('stale-published', { status: 'PUBLISHED', archivedAt: '2026-02-01T00:00:00.000Z' }),
      path('hidden', { status: 'PUBLISHED', moderationStatus: 'HIDDEN' }),
      path('deleted', { status: 'DELETED' }),
    ];
    const list = (status: 'all' | 'published' | 'draft-archived' | 'hidden') =>
      filterAndSortCreatorPaths(paths, { query: '', status, sort: 'title-asc' }).map(({ id }) => id);

    expect(list('all')).toHaveLength(4);
    expect(list('published')).toEqual(['published']);
    expect(list('draft-archived')).toEqual(['draft', 'stale-published']);
    expect(list('hidden')).toEqual(['hidden']);
  });

  it('searches title, description, and goal case-insensitively without Vietnamese diacritics', () => {
    const paths = [
      path('title', { title: 'Lập trình JavaScript' }),
      path('description', { description: 'Quản lý dữ liệu lớn' }),
      path('goal', { goal: 'Điện toán đám mây' }),
    ];
    const search = (query: string) =>
      filterAndSortCreatorPaths(paths, { query, status: 'all', sort: 'title-asc' }).map(({ id }) => id);

    expect(search('  LAP TRINH javascript  ')).toEqual(['title']);
    expect(search('quan ly du lieu')).toEqual(['description']);
    expect(search('dien toan dam may')).toEqual(['goal']);
  });

  it('applies the query and status filter together before sorting', () => {
    const paths = [
      path('java', { status: 'PUBLISHED', title: 'Lập trình Java' }),
      path('c', { status: 'PUBLISHED', title: 'Lập trình C' }),
      path('draft', { status: 'DRAFT', title: 'Lập trình Draft' }),
      path('hidden', { status: 'PUBLISHED', moderationStatus: 'HIDDEN', title: 'Lập trình Hidden' }),
      path('deleted', { status: 'DELETED', title: 'Lập trình Deleted' }),
    ];

    expect(filterAndSortCreatorPaths(paths, {
      query: ' lap trinh ',
      status: 'published',
      sort: 'title-asc',
    }).map(({ id }) => id)).toEqual(['c', 'java']);
  });

  it('sorts valid update dates in both directions and places invalid dates last deterministically without mutating input', () => {
    const paths = [
      path('invalid-z', { title: 'Zulu invalid', updatedAt: 'not-a-date' }),
      path('newer', { title: 'Newer', updatedAt: '2026-03-01T00:00:00.000Z' }),
      path('invalid-a', { title: 'Alpha invalid', updatedAt: 'also-not-a-date' }),
      path('older', { title: 'Older', updatedAt: '2024-03-01T00:00:00.000Z' }),
    ];
    const originalOrder = paths.map(({ id }) => id);

    expect(filterAndSortCreatorPaths(paths, { query: '', status: 'all', sort: 'updated-desc' }).map(({ id }) => id))
      .toEqual(['newer', 'older', 'invalid-a', 'invalid-z']);
    expect(filterAndSortCreatorPaths(paths, { query: '', status: 'all', sort: 'updated-asc' }).map(({ id }) => id))
      .toEqual(['older', 'newer', 'invalid-a', 'invalid-z']);
    expect(paths.map(({ id }) => id)).toEqual(originalOrder);
  });

  it('sorts titles using Vietnamese collation', () => {
    const paths = [
      path('e-circumflex', { title: 'Ê học' }),
      path('d-stroke', { title: 'Đường dẫn' }),
      path('a-acute', { title: 'Áo' }),
      path('a-breve', { title: 'Ăn' }),
      path('a-circumflex', { title: 'Âm' }),
      path('a', { title: 'A' }),
    ];

    expect(filterAndSortCreatorPaths(paths, { query: '', status: 'all', sort: 'title-asc' }).map(({ id }) => id))
      .toEqual(['a', 'a-acute', 'a-breve', 'a-circumflex', 'd-stroke', 'e-circumflex']);
  });
});
