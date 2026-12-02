import type { CreatorLearningPathOwnerDto } from '@lms/types';
import type { CourseDto } from '@/app/actions/instructor/types';
import { describe, expect, it } from 'vitest';
import {
  buildContentPathMap,
  filterAndSortCreatorContents,
  getContentType,
  summarizeCreatorContents,
} from './content-list';

function content(id: string, overrides: Partial<CourseDto> = {}): CourseDto {
  return {
    id,
    title: `Content ${id}`,
    slug: id,
    price: 0,
    level: 'BEGINNER',
    instructorId: 'creator-1',
    totalLessons: 1,
    totalDuration: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    enrollmentCount: 0,
    creatorResourceKind: 'CONTENT',
    ...overrides,
  };
}

type PathEntries = CreatorLearningPathOwnerDto['document']['stages'][number]['entries'];

function creatorPath(
  id: string,
  title: string,
  entries: PathEntries,
  status: CreatorLearningPathOwnerDto['status'] = 'DRAFT',
): CreatorLearningPathOwnerDto {
  return {
    id,
    slug: id,
    creatorId: 'creator-1',
    status,
    moderationStatus: 'VISIBLE',
    moderationVersion: 1,
    moderationReason: null,
    moderatedBy: null,
    moderatedAt: null,
    draftRevision: 1,
    draftFingerprint: null,
    document: {
      title,
      description: '',
      goal: '',
      targetAudience: '',
      prerequisites: [],
      estimatedHours: null,
      stages: [{ id: 'stage-1', title: 'Stage', entries }],
    },
    publicRevision: null,
    publicFingerprint: null,
    archivedAt: null,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const contentEntry = (id: string, contentId: string): PathEntries[number] => ({ id, kind: 'CONTENT', contentId, context: 'Learn this' });

describe('Creator Content owner list helpers', () => {
  it('maps only direct Content entries, deduplicates paths, and excludes deleted Paths', () => {
    const paths = [
      creatorPath('path-1', 'Article Path', [
        contentEntry('entry-1', 'content-1'),
        contentEntry('entry-2', 'content-1'),
        { id: 'legacy-course', kind: 'COURSE', courseId: 'content-2', context: 'Legacy reference' },
      ]),
      creatorPath('path-2', 'Second Path', [contentEntry('entry-3', 'content-1')]),
      creatorPath('deleted-path', 'Deleted Path', [contentEntry('entry-4', 'content-1')], 'DELETED'),
    ];

    expect(buildContentPathMap(paths)).toEqual(new Map([
      ['content-1', [
        { id: 'path-1', title: 'Article Path' },
        { id: 'path-2', title: 'Second Path' },
      ]],
    ]));
  });

  it('resolves Video before PDF and distinguishes Article, PDF, and unknown metadata', () => {
    expect(getContentType(content('video', { contentFormat: 'VIDEO', contentHasPdf: true }))).toBe('VIDEO');
    expect(getContentType(content('pdf', { contentFormat: 'ARTICLE', contentHasPdf: true }))).toBe('PDF');
    expect(getContentType(content('article', { contentFormat: 'ARTICLE', contentHasPdf: false }))).toBe('ARTICLE');
    expect(getContentType(content('legacy'))).toBe('UNKNOWN');
  });

  it('counts only Content resources and treats an omitted status as Draft', () => {
    expect(summarizeCreatorContents([
      content('published', { status: 'PUBLISHED' }),
      content('draft', { status: 'DRAFT' }),
      content('legacy-draft', { status: undefined }),
      content('archived', { status: 'ARCHIVED' }),
      content('course', { creatorResourceKind: 'COURSE', status: 'PUBLISHED' }),
      content('skill', { creatorResourceKind: 'SKILL', status: 'ARCHIVED' }),
    ])).toEqual({ total: 4, published: 1, draft: 2, archived: 1 });
  });

  it('combines query, status, type, and Path filters before sorting', () => {
    const contents = [
      content('java', { title: 'Lập trình Java', status: 'PUBLISHED', contentFormat: 'ARTICLE', contentHasPdf: true }),
      content('c', { title: 'Lập trình C', status: 'PUBLISHED', contentFormat: 'ARTICLE', contentHasPdf: true }),
      content('draft', { title: 'Lập trình Draft', status: 'DRAFT', contentFormat: 'ARTICLE', contentHasPdf: true }),
      content('article', { title: 'Lập trình Article', status: 'PUBLISHED', contentFormat: 'ARTICLE' }),
      content('other-path', { title: 'Lập trình Other Path', status: 'PUBLISHED', contentFormat: 'ARTICLE', contentHasPdf: true }),
      content('course', { title: 'Lập trình Course', creatorResourceKind: 'COURSE', status: 'PUBLISHED' }),
    ];
    const pathMap = new Map([
      ['java', [{ id: 'path-1', title: 'Path 1' }]],
      ['c', [{ id: 'path-1', title: 'Path 1' }]],
      ['draft', [{ id: 'path-1', title: 'Path 1' }]],
      ['article', [{ id: 'path-1', title: 'Path 1' }]],
      ['other-path', [{ id: 'path-2', title: 'Path 2' }]],
    ]);

    expect(filterAndSortCreatorContents(contents, {
      query: ' lap trinh ',
      status: 'PUBLISHED',
      type: 'PDF',
      pathId: 'path-1',
      sort: 'title-asc',
    }, pathMap).map(({ id }) => id)).toEqual(['c', 'java']);
  });

  it('searches title and description case-insensitively without Vietnamese diacritics', () => {
    const contents = [
      content('title', { title: 'Đào tạo lập trình', description: '' }),
      content('description', { title: 'Tài liệu', description: 'Dữ liệu lớn cho quản lý' }),
    ];
    const search = (query: string) =>
      filterAndSortCreatorContents(contents, {
        query,
        status: 'ALL',
        type: 'ALL',
        pathId: 'ALL',
        sort: 'title-asc',
      }, new Map()).map(({ id }) => id);

    expect(search('dao tao lap trinh')).toEqual(['title']);
    expect(search('DU LIEU LON')).toEqual(['description']);
  });

  it('filters assigned, unassigned, and all Contents by Path', () => {
    const contents = [content('assigned'), content('unassigned')];
    const pathMap = new Map([['assigned', [{ id: 'path-1', title: 'Path 1' }]]]);
    const list = (pathId: string) => filterAndSortCreatorContents(contents, {
      query: '', status: 'ALL', type: 'ALL', pathId, sort: 'title-asc',
    }, pathMap).map(({ id }) => id);

    expect(list('ALL')).toEqual(['assigned', 'unassigned']);
    expect(list('UNASSIGNED')).toEqual(['unassigned']);
    expect(list('path-1')).toEqual(['assigned']);
  });

  it('sorts by updated date with created date fallback, invalid dates last, ID ties, and no input mutation', () => {
    const contents = [
      content('invalid-b', { updatedAt: 'invalid', createdAt: 'also-invalid' }),
      content('fallback-new', { updatedAt: 'invalid', createdAt: '2025-01-01T00:00:00.000Z' }),
      content('newer', { updatedAt: '2026-01-01T00:00:00.000Z' }),
      content('invalid-a', { updatedAt: 'not-a-date', createdAt: 'also-invalid' }),
      content('older', { updatedAt: '2024-01-01T00:00:00.000Z' }),
      content('fallback-old', { updatedAt: undefined, createdAt: '2023-01-01T00:00:00.000Z' }),
    ];
    const originalOrder = contents.map(({ id }) => id);
    const sort = (order: 'updated-desc' | 'updated-asc') =>
      filterAndSortCreatorContents(contents, {
        query: '', status: 'ALL', type: 'ALL', pathId: 'ALL', sort: order,
      }, new Map()).map(({ id }) => id);

    expect(sort('updated-desc')).toEqual(['newer', 'fallback-new', 'older', 'fallback-old', 'invalid-a', 'invalid-b']);
    expect(sort('updated-asc')).toEqual(['fallback-old', 'older', 'fallback-new', 'newer', 'invalid-a', 'invalid-b']);
    expect(contents.map(({ id }) => id)).toEqual(originalOrder);
  });

  it('sorts titles using Vietnamese collation', () => {
    const contents = [
      content('e-circumflex', { title: 'Ê học' }),
      content('d-stroke', { title: 'Đường dẫn' }),
      content('a-acute', { title: 'Áo' }),
      content('a-breve', { title: 'Ăn' }),
      content('a-circumflex', { title: 'Âm' }),
      content('a', { title: 'A' }),
    ];

    expect(filterAndSortCreatorContents(contents, {
      query: '', status: 'ALL', type: 'ALL', pathId: 'ALL', sort: 'title-asc',
    }, new Map()).map(({ id }) => id)).toEqual([
      'a', 'a-acute', 'a-breve', 'a-circumflex', 'd-stroke', 'e-circumflex',
    ]);
  });
});
