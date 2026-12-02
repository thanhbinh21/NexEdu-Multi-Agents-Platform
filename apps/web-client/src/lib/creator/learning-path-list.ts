import type { CreatorLearningPathOwnerDto } from '@lms/types';

export type PathListStatus = 'all' | 'published' | 'draft-archived' | 'hidden';
export type PathListSort = 'updated-desc' | 'updated-asc' | 'title-asc';

type PathGroup = Exclude<PathListStatus, 'all'>;

const VIETNAMESE_TITLE_COLLATOR = new Intl.Collator('vi-VN', { numeric: true });

function getPathGroup(path: CreatorLearningPathOwnerDto): PathGroup | null {
  if (path.status === 'DELETED') return null;
  if (path.moderationStatus === 'HIDDEN') return 'hidden';
  if (path.archivedAt !== null || path.status !== 'PUBLISHED') return 'draft-archived';
  return 'published';
}

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('vi-VN')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function compareByTitle(left: CreatorLearningPathOwnerDto, right: CreatorLearningPathOwnerDto): number {
  return VIETNAMESE_TITLE_COLLATOR.compare(left.document.title, right.document.title)
    || compareById(left, right);
}

function compareById(left: CreatorLearningPathOwnerDto, right: CreatorLearningPathOwnerDto): number {
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function compareByUpdatedAt(
  left: CreatorLearningPathOwnerDto,
  right: CreatorLearningPathOwnerDto,
  sort: 'updated-desc' | 'updated-asc',
): number {
  const leftDate = Date.parse(left.updatedAt);
  const rightDate = Date.parse(right.updatedAt);
  const leftHasDate = Number.isFinite(leftDate);
  const rightHasDate = Number.isFinite(rightDate);

  if (leftHasDate && rightHasDate && leftDate !== rightDate) {
    return sort === 'updated-desc' ? rightDate - leftDate : leftDate - rightDate;
  }
  if (leftHasDate !== rightHasDate) return leftHasDate ? -1 : 1;
  return compareByTitle(left, right);
}

export function summarizeCreatorPaths(paths: CreatorLearningPathOwnerDto[]): {
  total: number;
  published: number;
  draftArchived: number;
  hidden: number;
} {
  return paths.reduce((summary, path) => {
    const group = getPathGroup(path);
    if (group === null) return summary;

    summary.total += 1;
    if (group === 'published') summary.published += 1;
    else if (group === 'draft-archived') summary.draftArchived += 1;
    else summary.hidden += 1;
    return summary;
  }, { total: 0, published: 0, draftArchived: 0, hidden: 0 });
}

export function filterAndSortCreatorPaths(
  paths: CreatorLearningPathOwnerDto[],
  options: { query: string; status: PathListStatus; sort: PathListSort },
): CreatorLearningPathOwnerDto[] {
  const query = normalizeSearchText(options.query);
  const filtered = paths.filter((path) => {
    const group = getPathGroup(path);
    if (group === null) return false;
    if (options.status !== 'all' && group !== options.status) return false;
    if (!query) return true;

    return [path.document.title, path.document.description, path.document.goal]
      .some((value) => normalizeSearchText(value).includes(query));
  });

  return filtered.sort((left, right) => {
    if (options.sort === 'title-asc') return compareByTitle(left, right);
    return compareByUpdatedAt(left, right, options.sort);
  });
}
