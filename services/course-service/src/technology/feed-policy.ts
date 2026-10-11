import type { TechnologyItemType } from './types/technology.types.js';

export const TECHNOLOGY_FEED_POLICY_VERSION = 'bounded-feed.v1';
export const TECHNOLOGY_ADMISSION_DAYS = 30;
export const TECHNOLOGY_PUBLIC_WINDOW_DAYS = 7;
export const TECHNOLOGY_REPOSITORY_RECENCY_DAYS = 14;
export const TECHNOLOGY_PUBLIC_LIMIT = 10;
export const TECHNOLOGY_VENDOR_LIMIT = 3;
export const TECHNOLOGY_TOPIC_LIMIT = 3;
export const TECHNOLOGY_TOPIC_QUERY_LIMIT = 10;
export const TECHNOLOGY_GLOBAL_INGESTED_LIMIT = 300;
export const TECHNOLOGY_SOURCE_INGESTED_LIMIT = 50;

const DAY_MS = 86_400_000;
const REPOSITORY_TYPES = new Set<TechnologyItemType>(['REPOSITORY', 'TOOL']);

export type AdmissionRejection = 'INVALID_DATE' | 'FUTURE_DATE' | 'TOO_OLD';

export function admitCandidate(
  candidate: { itemType: TechnologyItemType; publishedAt: Date },
  now: Date,
): { admitted: true } | { admitted: false; reason: AdmissionRejection } {
  const publishedAt = candidate.publishedAt;
  if (!(publishedAt instanceof Date) || Number.isNaN(publishedAt.getTime())) {
    return { admitted: false, reason: 'INVALID_DATE' };
  }
  if (publishedAt.getTime() > now.getTime()) return { admitted: false, reason: 'FUTURE_DATE' };
  // Repositories and tools are resources. Their creation date is not a news
  // event date; a current source observation admits them, while lastSeenAt
  // bounds their public visibility separately.
  if (REPOSITORY_TYPES.has(candidate.itemType)) return { admitted: true };
  if (now.getTime() - publishedAt.getTime() > TECHNOLOGY_ADMISSION_DAYS * DAY_MS) {
    return { admitted: false, reason: 'TOO_OLD' };
  }
  return { admitted: true };
}

export interface PublicTechnologyItem {
  id: string;
  itemType?: string | null;
  vendor?: string | null;
  technologyKeys?: unknown;
  goalKeys?: unknown;
  conceptKeys?: unknown;
  publishedAt: Date | string;
  lastSeenAt?: Date | string | null;
  significance?: string | null;
  [key: string]: unknown;
}

export interface PublicFeedOptions {
  now: Date;
  tab: 'latest' | 'notable';
  topic?: string;
  goalKey?: string;
  conceptKey?: string;
  type?: string;
  window?: '24h' | '72h' | '7d';
  limit?: number;
}

function timestamp(value: Date | string | null | undefined): number {
  if (!value) return Number.NaN;
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function normalizedTopic(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const TOPIC_ALIASES: Record<string, string[]> = {
  ai: ['ai', 'artificial intelligence', 'machine learning', 'models', 'model'],
  agents: ['agent', 'agents'],
  frontend: ['frontend', 'front end', 'react', 'next js', 'javascript', 'typescript'],
  backend: ['backend', 'back end', 'java', 'node js', 'spring'],
  devops: ['devops', 'cloud', 'docker', 'kubernetes', 'operations'],
  database: ['database', 'sql', 'postgresql', 'mysql', 'data'],
  security: ['security', 'owasp', 'vulnerability'],
  'open source': ['open source', 'github', 'repository'],
};

function topicMatches(value: string, requested: string): boolean {
  const normalizedValue = normalizedTopic(value);
  const normalizedRequested = normalizedTopic(requested);
  const requestedAliases = TOPIC_ALIASES[normalizedRequested] ?? [normalizedRequested];
  const valueAliases = TOPIC_ALIASES[normalizedValue] ?? [normalizedValue];
  return requestedAliases.some((alias) => valueAliases.includes(alias));
}

function topicsOf(item: PublicTechnologyItem): string[] {
  if (!Array.isArray(item.technologyKeys)) return [];
  return item.technologyKeys.filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
}

function includesKey(value: unknown, requested: string): boolean {
  if (!Array.isArray(value)) return false;
  const requestedKey = normalizedTopic(requested);
  return value.some((entry) => typeof entry === 'string' && normalizedTopic(entry) === requestedKey);
}

function isRecentForPublicFeed(item: PublicTechnologyItem, nowMs: number, window: PublicFeedOptions['window']): boolean {
  const publishedAt = timestamp(item.publishedAt);
  if (!Number.isFinite(publishedAt) || publishedAt > nowMs) return false;
  const windowDays = window === '24h' ? 1 : window === '72h' ? 3 : TECHNOLOGY_PUBLIC_WINDOW_DAYS;
  if (REPOSITORY_TYPES.has(item.itemType as TechnologyItemType)) {
    const lastSeenAt = timestamp(item.lastSeenAt);
    const lastSeenWindowDays = window ? windowDays : TECHNOLOGY_REPOSITORY_RECENCY_DAYS;
    return Number.isFinite(lastSeenAt)
      && lastSeenAt <= nowMs
      && nowMs - lastSeenAt <= lastSeenWindowDays * DAY_MS;
  }
  return nowMs - publishedAt <= windowDays * DAY_MS;
}

function significanceOrder(value: string | null | undefined): number {
  switch (value?.toUpperCase()) {
    case 'HIGH': return 0;
    case 'MEDIUM': return 1;
    case 'LOW': return 2;
    default: return 1;
  }
}

/**
 * Produce the finite public projection. It deliberately ignores total stars and
 * rank scores so this feed never labels source size as popularity.
 */
export function selectPublicFeed<T extends PublicTechnologyItem>(rows: T[], options: PublicFeedOptions): T[] {
  const nowMs = options.now.getTime();
  const topic = options.topic?.trim();
  const filtered = rows.filter((item) => {
    if (!isRecentForPublicFeed(item, nowMs, options.window)) return false;
    if (options.type && item.itemType !== options.type) return false;
    if (topic && !topicsOf(item).some((value) => topicMatches(value, topic))) return false;
    if (options.goalKey && !includesKey(item.goalKeys, options.goalKey)) return false;
    if (options.conceptKey && !includesKey(item.conceptKeys, options.conceptKey)) return false;
    return true;
  });

  filtered.sort((left, right) => {
    const timeOf = (item: PublicTechnologyItem) => REPOSITORY_TYPES.has(item.itemType as TechnologyItemType)
      ? timestamp(item.lastSeenAt)
      : timestamp(item.publishedAt);
    const timeOrder = timeOf(right) - timeOf(left);
    if (options.tab === 'notable') {
      const priority = significanceOrder(left.significance) - significanceOrder(right.significance);
      if (priority !== 0) return priority;
    }
    return timeOrder || left.id.localeCompare(right.id);
  });

  const maximum = Math.max(1, Math.min(options.limit ?? TECHNOLOGY_PUBLIC_LIMIT, TECHNOLOGY_PUBLIC_LIMIT));
  const topicLimit = topic ? TECHNOLOGY_TOPIC_QUERY_LIMIT : TECHNOLOGY_TOPIC_LIMIT;
  const vendorCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();
  const selected: T[] = [];

  for (const item of filtered) {
    const vendor = normalizedTopic(item.vendor || 'unknown');
    if ((vendorCounts.get(vendor) ?? 0) >= TECHNOLOGY_VENDOR_LIMIT) continue;

    const itemTopics = Array.from(new Set(topicsOf(item).map(normalizedTopic).filter(Boolean)));
    if (itemTopics.length > 0 && itemTopics.every((key) => (topicCounts.get(key) ?? 0) >= topicLimit)) continue;
    if (selected.length >= maximum) break;

    selected.push(item);
    vendorCounts.set(vendor, (vendorCounts.get(vendor) ?? 0) + 1);
    for (const key of itemTopics) topicCounts.set(key, (topicCounts.get(key) ?? 0) + 1);
  }

  return selected;
}

export function dueSourceAt(input: {
  now: Date;
  lastFetchedAt?: Date | null;
  refreshIntervalMinutes?: number | null;
  consecutiveFailures?: number | null;
}): Date {
  const intervalMinutes = Math.max(1, input.refreshIntervalMinutes ?? 60);
  const failures = Math.max(0, input.consecutiveFailures ?? 0);
  const backoffMultiplier = Math.min(2 ** failures, 16);
  const delayMs = Math.min(intervalMinutes * backoffMultiplier, 24 * 60) * 60_000;
  return new Date((input.lastFetchedAt?.getTime() ?? 0) + delayMs);
}

export function isSourceDue(input: Parameters<typeof dueSourceAt>[0]): boolean {
  return dueSourceAt(input).getTime() <= input.now.getTime();
}
