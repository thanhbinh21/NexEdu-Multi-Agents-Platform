import type { CreatorLearningPathOwnerDto } from '@lms/types';
import type { CourseDto } from '@/app/actions/instructor/types';

export type ContentStatusFilter = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
export type ContentTypeFilter = 'ALL' | 'VIDEO' | 'ARTICLE' | 'PDF' | 'UNKNOWN';
export type ContentSort = 'updated-desc' | 'updated-asc' | 'title-asc';

// Library labels describe persisted Content, independently of public Path access.
export const CONTENT_STATUS_LABELS: Record<Exclude<ContentStatusFilter, 'ALL'>, string> = {
  DRAFT: 'Đã lưu',
  PUBLISHED: 'Đã tạo phiên bản',
  ARCHIVED: 'Đã lưu trữ',
};

export interface ContentPathRef {
  id: string;
  title: string;
}

const VIETNAMESE_TITLE_COLLATOR = new Intl.Collator('vi-VN', { numeric: true });

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('vi-VN')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function compareById(left: CourseDto, right: CourseDto): number {
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function compareByTitle(left: CourseDto, right: CourseDto): number {
  return VIETNAMESE_TITLE_COLLATOR.compare(left.title, right.title) || compareById(left, right);
}

function contentStatus(content: CourseDto): Exclude<ContentStatusFilter, 'ALL'> {
  if (content.status === 'PUBLISHED' || content.status === 'ARCHIVED') return content.status;
  return 'DRAFT';
}

function sortableDate(content: CourseDto): number | null {
  const updatedAt = content.updatedAt ? Date.parse(content.updatedAt) : Number.NaN;
  if (Number.isFinite(updatedAt)) return updatedAt;

  const createdAt = Date.parse(content.createdAt);
  return Number.isFinite(createdAt) ? createdAt : null;
}

function compareByUpdatedAt(left: CourseDto, right: CourseDto, sort: 'updated-desc' | 'updated-asc'): number {
  const leftDate = sortableDate(left);
  const rightDate = sortableDate(right);

  if (leftDate !== null && rightDate !== null && leftDate !== rightDate) {
    return sort === 'updated-desc' ? rightDate - leftDate : leftDate - rightDate;
  }
  if ((leftDate === null) !== (rightDate === null)) return leftDate === null ? 1 : -1;
  return compareById(left, right);
}

export function buildContentPathMap(paths: CreatorLearningPathOwnerDto[]): Map<string, ContentPathRef[]> {
  const contentPaths = new Map<string, ContentPathRef[]>();

  for (const path of paths) {
    if (path.status === 'DELETED') continue;
    const linkedContentIds = new Set<string>();

    for (const stage of path.document.stages) {
      for (const entry of stage.entries) {
        if (entry.kind !== 'CONTENT' || linkedContentIds.has(entry.contentId)) continue;
        linkedContentIds.add(entry.contentId);

        const references = contentPaths.get(entry.contentId) ?? [];
        references.push({ id: path.id, title: path.document.title });
        contentPaths.set(entry.contentId, references);
      }
    }
  }

  return contentPaths;
}

export function getContentType(content: CourseDto): Exclude<ContentTypeFilter, 'ALL'> {
  if (content.contentFormat === 'VIDEO') return 'VIDEO';
  if (content.contentFormat === 'ARTICLE') return content.contentHasPdf ? 'PDF' : 'ARTICLE';
  return 'UNKNOWN';
}

export function summarizeCreatorContents(contents: CourseDto[]): {
  total: number;
  published: number;
  draft: number;
  archived: number;
} {
  return contents.reduce((summary, content) => {
    if (content.creatorResourceKind !== 'CONTENT') return summary;

    summary.total += 1;
    const status = contentStatus(content);
    if (status === 'PUBLISHED') summary.published += 1;
    else if (status === 'ARCHIVED') summary.archived += 1;
    else summary.draft += 1;
    return summary;
  }, { total: 0, published: 0, draft: 0, archived: 0 });
}

export function filterAndSortCreatorContents(
  contents: CourseDto[],
  options: {
    query: string;
    status: ContentStatusFilter;
    type: ContentTypeFilter;
    pathId: string;
    sort: ContentSort;
  },
  pathMap: Map<string, ContentPathRef[]>,
): CourseDto[] {
  const query = normalizeSearchText(options.query);
  const filtered = contents.filter((content) => {
    if (content.creatorResourceKind !== 'CONTENT') return false;
    if (options.status !== 'ALL' && contentStatus(content) !== options.status) return false;
    if (options.type !== 'ALL' && getContentType(content) !== options.type) return false;

    const paths = pathMap.get(content.id) ?? [];
    if (options.pathId === 'UNASSIGNED' && paths.length > 0) return false;
    if (options.pathId !== 'ALL' && options.pathId !== 'UNASSIGNED' && !paths.some((path) => path.id === options.pathId)) return false;

    if (!query) return true;
    return [content.title, content.description ?? ''].some((value) => normalizeSearchText(value).includes(query));
  });

  return filtered.sort((left, right) => {
    if (options.sort === 'title-asc') return compareByTitle(left, right);
    return compareByUpdatedAt(left, right, options.sort);
  });
}
