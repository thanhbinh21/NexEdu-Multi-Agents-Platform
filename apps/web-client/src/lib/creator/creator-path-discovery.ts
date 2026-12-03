import type { CreatorLearningPathPublicDto } from '@lms/types';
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

function getPathSearchText(path: CreatorLearningPathPublicDto): string {
  const values = [path.title, path.description, path.goal];
  for (const stage of path.stages) {
    values.push(stage.title);
    if (stage.description) values.push(stage.description);
    for (const entry of stage.entries) values.push(entry.title);
  }
  return ' ' + normalizeSearchText(values.join(' ')) + ' ';
}

function matchesTopic(path: CreatorLearningPathPublicDto, topic: CreatorPathTopic): boolean {
  if (topic === 'ALL') return true;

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
