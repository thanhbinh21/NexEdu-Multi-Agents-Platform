import type { CreatorLearningPathPublicCardDto, CreatorLearningPathPublicDto } from '@lms/types';
import { getCreatorPathListedPrice } from './creator-path-pricing';

export const CREATOR_PATH_TOPICS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'WEB', label: 'Lập trình Web' },
  { id: 'BACKEND', label: 'Backend' },
  { id: 'FRONTEND', label: 'Frontend' },
  { id: 'DATABASE', label: 'Database' },
  { id: 'DEVOPS', label: 'DevOps' },
  { id: 'AI_DATA', label: 'AI & Dữ liệu' },
] as const;

export type CreatorPathTopic = (typeof CREATOR_PATH_TOPICS)[number]['id'];
export type CreatorPathPriceFilter = 'ALL' | 'FREE' | 'PAID';
export type CreatorPathDurationFilter = 'ALL' | 'UNDER_1_HOUR' | 'ONE_TO_THREE_HOURS' | 'OVER_3_HOURS';
export type CreatorPathSort = 'NEWEST' | 'OLDEST' | 'PRICE_ASC' | 'PRICE_DESC';

export interface CreatorPathDiscoveryFilters {
  topic: CreatorPathTopic;
  price: CreatorPathPriceFilter;
  duration: CreatorPathDurationFilter;
  creatorIds: readonly string[];
  sort: CreatorPathSort;
}

export const DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS: CreatorPathDiscoveryFilters = {
  topic: 'ALL',
  price: 'ALL',
  duration: 'ALL',
  creatorIds: [],
  sort: 'NEWEST',
};

export type CreatorPathEnrollmentTone = 'enrolled' | 'partial' | 'free' | 'locked' | 'neutral';

export interface CreatorPathEnrollmentStatus {
  tone: CreatorPathEnrollmentTone;
  label: string;
  hint?: string;
  enrolledCount: number;
  totalCount: number;
  hasUnavailableOrVersionMismatch?: boolean;
}

export interface LearnerContentEnrollmentRecord {
  id: string;
  accessStatus?: 'ACTIVE' | 'REVOKED' | 'UNAVAILABLE';
  courseVersionId?: string | null;
}

export type LearnerEnrollmentLookupState =
  | { status: 'guest' | 'loading' }
  | { status: 'error' }
  | { status: 'ready'; enrollmentsByContentId: ReadonlyMap<string, LearnerContentEnrollmentRecord> };

const TOPIC_KEYWORDS: Record<Exclude<CreatorPathTopic, 'ALL'>, readonly string[]> = {
  WEB: ['web', 'website', 'trang web', 'fullstack', 'full stack', 'html', 'css', 'react', 'next js', 'vue', 'angular'],
  BACKEND: ['backend', 'back end', 'server', 'api', 'rest', 'graphql', 'node js', 'express', 'nestjs', 'spring', 'django', 'flask', 'fastapi', 'microservice', 'jwt', 'xác thực'],
  FRONTEND: ['frontend', 'front end', 'react', 'next js', 'vue', 'angular', 'html', 'css', 'javascript', 'typescript', 'tailwind', 'giao diện', 'dom'],
  DATABASE: ['database', 'cơ sở dữ liệu', 'sql', 'mysql', 'postgres', 'postgresql', 'mongodb', 'redis', 'truy vấn', 'data modeling'],
  DEVOPS: ['devops', 'docker', 'kubernetes', 'k8s', 'ci cd', 'continuous integration', 'deployment', 'deploy', 'linux', 'cloud', 'aws', 'azure', 'pipeline'],
  AI_DATA: ['ai', 'artificial intelligence', 'machine learning', 'ml', 'deep learning', 'data science', 'khoa học dữ liệu', 'dữ liệu', 'pandas', 'numpy', 'llm'],
};

function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase('vi')
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isAvailableContentEntry(entry: CreatorLearningPathPublicDto['stages'][number]['entries'][number]): boolean {
  return (
    entry.kind === 'CONTENT'
    && entry.availability === 'AVAILABLE'
    && typeof entry.href === 'string'
    && entry.href.trim().length > 0
    && typeof entry.contentId === 'string'
    && entry.contentId.trim().length > 0
  );
}

function hasAvailableContent(path: CreatorLearningPathPublicDto): boolean {
  if (path.schemaVersion !== 2) return false;
  return path.stages.some((stage) => stage.entries.some((entry) => isAvailableContentEntry(entry)));
}

function getPathSearchText(path: CreatorLearningPathPublicDto): string {
  const values = [path.title, path.description, path.goal];
  for (const stage of path.stages) {
    if (stage.entries.some((entry) => isAvailableContentEntry(entry))) {
      values.push(stage.title);
      if (stage.description) values.push(stage.description);
    }
    for (const entry of stage.entries) {
      if (entry.kind === 'CONTENT') {
        if (isAvailableContentEntry(entry)) values.push(entry.title);
      } else if (entry.availability === 'AVAILABLE' && entry.href?.trim()) {
        values.push(entry.title);
      }
    }
  }
  return ' ' + normalizeSearchText(values.join(' ')) + ' ';
}

function matchesTopic(path: CreatorLearningPathPublicDto, topic: CreatorPathTopic): boolean {
  if (topic === 'ALL') return true;
  if (!hasAvailableContent(path)) return false;

  const searchText = getPathSearchText(path);
  return TOPIC_KEYWORDS[topic].some((keyword) => {
    const normalizedKeyword = normalizeSearchText(keyword);
    return searchText.includes(' ' + normalizedKeyword + ' ');
  });
}

function matchesDuration(path: CreatorLearningPathPublicDto, duration: CreatorPathDurationFilter): boolean {
  if (duration === 'ALL') return true;
  const hours = path.estimatedHours;
  if (hours === null || !Number.isFinite(hours) || hours < 0) return false;

  if (duration === 'UNDER_1_HOUR') return hours < 1;
  if (duration === 'ONE_TO_THREE_HOURS') return hours >= 1 && hours <= 3;
  return hours > 3;
}

function compareByPrice(
  left: CreatorLearningPathPublicDto,
  right: CreatorLearningPathPublicDto,
  direction: 1 | -1,
): number {
  const leftPrice = getCreatorPathListedPrice(left);
  const rightPrice = getCreatorPathListedPrice(right);
  if (leftPrice === null && rightPrice === null) return 0;
  if (leftPrice === null) return 1;
  if (rightPrice === null) return -1;
  return (leftPrice - rightPrice) * direction;
}

function compareByPublishedAt(
  left: CreatorLearningPathPublicDto,
  right: CreatorLearningPathPublicDto,
  direction: 1 | -1,
): number {
  const leftDate = Date.parse(left.publishedAt);
  const rightDate = Date.parse(right.publishedAt);
  const leftValid = Number.isFinite(leftDate);
  const rightValid = Number.isFinite(rightDate);
  if (!leftValid && !rightValid) return 0;
  if (!leftValid) return 1;
  if (!rightValid) return -1;
  return (leftDate - rightDate) * direction;
}

export function getCreatorPathTopicCounts(
  paths: CreatorLearningPathPublicDto[],
): Record<CreatorPathTopic, number> {
  const counts: Record<CreatorPathTopic, number> = {
    ALL: paths.length,
    WEB: 0,
    BACKEND: 0,
    FRONTEND: 0,
    DATABASE: 0,
    DEVOPS: 0,
    AI_DATA: 0,
  };

  for (const path of paths) {
    for (const topic of CREATOR_PATH_TOPICS) {
      if (topic.id !== 'ALL' && matchesTopic(path, topic.id)) counts[topic.id] += 1;
    }
  }
  return counts;
}

export function getVisibleCreatorPathTopics(
  topicCounts: Record<CreatorPathTopic, number>,
  selectedTopic: CreatorPathTopic = 'ALL',
) {
  return CREATOR_PATH_TOPICS.filter(
    (topic) => topic.id === 'ALL' || topicCounts[topic.id] > 0 || topic.id === selectedTopic,
  );
}

export function resolveLearnerEnrollmentLookupState(params: {
  hydrated: boolean;
  authLoading: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  authGeneration: number;
  cache: {
    userId: string;
    authGeneration: number;
    state: LearnerEnrollmentLookupState;
  } | null;
}): LearnerEnrollmentLookupState {
  if (!params.hydrated || params.authLoading) return { status: 'loading' };
  if (!params.isAuthenticated || !params.userId) return { status: 'guest' };
  if (
    params.cache
    && params.cache.userId === params.userId
    && params.cache.authGeneration === params.authGeneration
  ) {
    return params.cache.state;
  }
  return { status: 'loading' };
}

export function getCreatorPathEnrollmentStatus(
  path: CreatorLearningPathPublicDto | CreatorLearningPathPublicCardDto,
  learnerState: LearnerEnrollmentLookupState,
): CreatorPathEnrollmentStatus | undefined {
  if (path.schemaVersion !== 2 || !('stages' in path)) return undefined;
  if (learnerState.status === 'guest' || learnerState.status === 'loading') return undefined;

  const uniqueContentIds = new Set<string>();
  const expectedVersionsByContentId = new Map<string, string>();
  let hasUnavailableEntry = false;

  for (const stage of path.stages) {
    for (const entry of stage.entries) {
      if (entry.kind !== 'CONTENT') continue;
      const contentId = entry.contentId?.trim();
      if (contentId) {
        uniqueContentIds.add(contentId);
        if (entry.courseVersionId?.trim() && !expectedVersionsByContentId.has(contentId)) {
          expectedVersionsByContentId.set(contentId, entry.courseVersionId.trim());
        }
      }
      if (entry.availability !== 'AVAILABLE' || !entry.href?.trim()) {
        hasUnavailableEntry = true;
      }
    }
  }

  const totalCount = uniqueContentIds.size;

  if (learnerState.status !== 'ready') {
    return {
      tone: 'neutral',
      label: 'Xem chi tiết để kiểm tra quyền học',
      enrolledCount: 0,
      totalCount,
    };
  }

  if (totalCount === 0) {
    return {
      tone: 'neutral',
      label: 'Xem chi tiết để kiểm tra quyền học',
      enrolledCount: 0,
      totalCount: 0,
    };
  }

  let enrolledCount = 0;
  let hasVersionMismatch = false;

  for (const contentId of uniqueContentIds) {
    const enrollment = learnerState.enrollmentsByContentId.get(contentId);
    if (enrollment?.accessStatus === 'ACTIVE') {
      enrolledCount += 1;
      const publicVersion = expectedVersionsByContentId.get(contentId);
      const enrolledVersion = enrollment.courseVersionId?.trim();
      if (publicVersion && enrolledVersion && publicVersion !== enrolledVersion) {
        hasVersionMismatch = true;
      }
    }
  }

  const hasUnavailableOrVersionMismatch = hasUnavailableEntry || hasVersionMismatch;

  if (enrolledCount === totalCount) {
    return {
      tone: 'enrolled',
      label: `Đã ghi danh ${enrolledCount}/${totalCount} nội dung`,
      ...(hasUnavailableOrVersionMismatch
        ? { hint: 'Mở chi tiết để kiểm tra phiên bản và quyền học.' }
        : {}),
      enrolledCount,
      totalCount,
      hasUnavailableOrVersionMismatch,
    };
  }

  if (enrolledCount > 0) {
    return {
      tone: 'partial',
      label: `Đã ghi danh ${enrolledCount}/${totalCount} nội dung`,
      ...(hasUnavailableOrVersionMismatch
        ? { hint: 'Mở chi tiết để kiểm tra phiên bản và quyền học.' }
        : {}),
      enrolledCount,
      totalCount,
      hasUnavailableOrVersionMismatch,
    };
  }

  const listedPrice = getCreatorPathListedPrice(path);
  if (listedPrice === null) {
    return {
      tone: 'neutral',
      label: 'Xem chi tiết để kiểm tra quyền học',
      enrolledCount: 0,
      totalCount,
    };
  }

  if (listedPrice === 0) {
    return {
      tone: 'free',
      label: 'Miễn phí · chưa ghi danh',
      enrolledCount: 0,
      totalCount,
    };
  }

  const trialId = path.trialContentId?.trim();
  const hasValidTrial = Boolean(trialId && path.stages.some((stage) => stage.entries.some((entry) => (
    isAvailableContentEntry(entry) && entry.contentId?.trim() === trialId
  ))));

  return {
    tone: 'locked',
    label: 'Chưa ghi danh',
    ...(hasValidTrial ? { hint: 'Có nội dung học thử' } : {}),
    enrolledCount: 0,
    totalCount,
  };
}

export function filterCreatorPaths(
  paths: CreatorLearningPathPublicDto[],
  filters: CreatorPathDiscoveryFilters,
): CreatorLearningPathPublicDto[] {
  const filtered = paths.filter((path) => {
    if (!matchesTopic(path, filters.topic)) return false;

    const price = getCreatorPathListedPrice(path);
    if (filters.price === 'FREE' && price !== 0) return false;
    if (filters.price === 'PAID' && (price === null || price <= 0)) return false;
    if (!matchesDuration(path, filters.duration)) return false;
    if (filters.creatorIds.length > 0 && !filters.creatorIds.includes(path.creatorId)) return false;
    return true;
  });

  return filtered
    .map((path, index) => ({ path, index }))
    .sort((left, right) => {
      let comparison = 0;
      if (filters.sort === 'PRICE_ASC') comparison = compareByPrice(left.path, right.path, 1);
      else if (filters.sort === 'PRICE_DESC') comparison = compareByPrice(left.path, right.path, -1);
      else if (filters.sort === 'OLDEST') comparison = compareByPublishedAt(left.path, right.path, 1);
      else comparison = compareByPublishedAt(left.path, right.path, -1);
      return comparison || left.index - right.index;
    })
    .map(({ path }) => path);
}

export function paginateCreatorPaths(
  paths: CreatorLearningPathPublicDto[],
  requestedPage: number,
  pageSize = 6,
) {
  const total = paths.length;
  const totalPages = Math.ceil(total / pageSize);
  const page = Math.min(Math.max(1, requestedPage), Math.max(1, totalPages));
  const start = (page - 1) * pageSize;

  return {
    items: paths.slice(start, start + pageSize),
    page,
    totalPages,
    total,
  };
}
