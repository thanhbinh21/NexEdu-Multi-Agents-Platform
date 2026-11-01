import type { CreatorLearningPathPublicDto, CreatorLearningPathPublicEntryView } from '@lms/types';

const CREATOR_PATH_ORIGIN = 'https://creator-path.invalid';

export type CreatorPathReturnContext = {
  slug: string;
  view: 'graph' | 'sections';
  entryId?: string;
  pathId?: string;
  pathRevision?: number;
  contentOrder?: string[];
};

export type CreatorPathReaderNavigationEntry = {
  contentId: string;
  title: string;
  href: string;
};

export type CreatorPathReaderEntitlementCandidate = {
  contentId: string;
  courseVersionId: string;
};

export type CreatorPathReaderNavigation = {
  previous: CreatorPathReaderNavigationEntry | null;
  next: CreatorPathReaderNavigationEntry | null;
};

export function parseCreatorPathReturnContext(returnTo: string | null): CreatorPathReturnContext | null {
  if (!returnTo || returnTo.length > 2_048) return null;

  let url: URL;
  try {
    url = new URL(returnTo, CREATOR_PATH_ORIGIN);
  } catch {
    return null;
  }

  if (url.origin !== CREATOR_PATH_ORIGIN) return null;
  const match = /^\/creator-paths\/([A-Za-z0-9._~-]{1,160})\/?$/.exec(url.pathname);
  if (!match) return null;
  const entryId = url.searchParams.get('entry');
  const pathId = url.searchParams.get('pathId');
  const rawPathRevision = url.searchParams.get('revision');
  const pathRevision = rawPathRevision === null ? Number.NaN : Number(rawPathRevision);

  return {
    slug: match[1],
    view: url.searchParams.get('view') === 'sections' ? 'sections' : 'graph',
    ...(entryId && /^[A-Za-z0-9._~-]{1,160}$/.test(entryId) ? { entryId } : {}),
    ...(pathId && /^[0-9a-f-]{36}$/i.test(pathId) ? { pathId } : {}),
    ...(Number.isSafeInteger(pathRevision) && pathRevision >= 0 ? { pathRevision } : {}),
  };
}

export function withCreatorPathReturnContext(
  href: string,
  context: CreatorPathReturnContext,
): string {
  let url: URL;
  try {
    url = new URL(href, CREATOR_PATH_ORIGIN);
  } catch {
    return href;
  }

  if (url.origin !== CREATOR_PATH_ORIGIN) return href;
  const path = `/creator-paths/${encodeURIComponent(context.slug)}`;
  const returnTo = new URL(path, CREATOR_PATH_ORIGIN);
  if (context.view === 'sections') returnTo.searchParams.set('view', 'sections');
  if (context.entryId && /^[A-Za-z0-9._~-]{1,160}$/.test(context.entryId)) returnTo.searchParams.set('entry', context.entryId);
  if (context.pathId && /^[0-9a-f-]{36}$/i.test(context.pathId)) {
    returnTo.searchParams.set('pathId', context.pathId);
    url.searchParams.set('creatorPathId', context.pathId);
  }
  if (context.pathRevision !== undefined && Number.isSafeInteger(context.pathRevision) && context.pathRevision >= 0) {
    returnTo.searchParams.set('revision', String(context.pathRevision));
    url.searchParams.set('creatorPathRevision', String(context.pathRevision));
  }
  url.searchParams.set('returnTo', `${returnTo.pathname}${returnTo.search}`);
  return `${url.pathname}${url.search}${url.hash}`;
}

function isNavigableContentEntry(
  entry: CreatorLearningPathPublicEntryView,
): entry is CreatorLearningPathPublicEntryView & { contentId: string; href: string } {
  return entry.kind === 'CONTENT'
    && typeof entry.contentId === 'string'
    && entry.availability === 'AVAILABLE'
    && typeof entry.href === 'string';
}

export function getCreatorPathContentLessonHref(
  entry: CreatorLearningPathPublicEntryView,
  learnedCourseVersionId?: string | null,
): string | null {
  const courseVersionId = learnedCourseVersionId ?? entry.courseVersionId ?? null;
  if (entry.kind !== 'CONTENT' || !entry.contentId || !courseVersionId) return null;
  const lessonId = entry.lessonKey?.startsWith('lesson:')
    ? entry.lessonKey.slice('lesson:'.length)
    : entry.lessonKey;
  if (!lessonId) return null;
  return `/learn/${encodeURIComponent(entry.contentId)}/lesson/${encodeURIComponent(lessonId)}?creatorVersionId=${encodeURIComponent(courseVersionId)}`;
}

export function resolveCreatorPathReaderNavigation(
  path: CreatorLearningPathPublicDto,
  currentContentId: string,
  context: CreatorPathReturnContext,
  ownedContentVersions: Readonly<Record<string, string | null>> = {},
): CreatorPathReaderNavigation | null {
  if (path.schemaVersion !== 2) return null;

  const seenContentIds = new Set<string>();
  const entries = path.stages.flatMap((stage) => stage.entries)
    .filter(isNavigableContentEntry)
    .filter((entry) => {
      if (seenContentIds.has(entry.contentId)) return false;
      seenContentIds.add(entry.contentId);
      return true;
    })
    .map((entry) => {
      const lessonId = entry.lessonKey?.startsWith('lesson:')
        ? entry.lessonKey.slice('lesson:'.length)
        : entry.lessonKey;
      const enrolledVersionId = ownedContentVersions[entry.contentId];
      const href = enrolledVersionId
        ? getCreatorPathContentLessonHref(entry, enrolledVersionId) ?? entry.href
        : entry.href;
      return {
        contentId: entry.contentId,
        title: entry.title,
        href: withCreatorPathReturnContext(href, { ...context, entryId: entry.id }),
      };
    });
  const order = context.contentOrder;
  if (order?.length) {
    const rank = new Map(order.map((contentId, index) => [contentId, index]));
    entries.sort((left, right) => (rank.get(left.contentId) ?? Number.MAX_SAFE_INTEGER)
      - (rank.get(right.contentId) ?? Number.MAX_SAFE_INTEGER));
  }

  const currentIndex = entries.findIndex((entry) => entry.contentId === currentContentId);
  if (currentIndex < 0) return null;

  return {
    previous: entries[currentIndex - 1] ?? null,
    next: entries[currentIndex + 1] ?? null,
  };
}

export function getCreatorPathReaderEntitlementCandidates(
  path: CreatorLearningPathPublicDto,
  currentContentId: string,
): CreatorPathReaderEntitlementCandidate[] {
  if (path.schemaVersion !== 2) return [];

  const seenContentIds = new Set<string>();
  const entries = path.stages.flatMap((stage) => stage.entries)
    .filter(isNavigableContentEntry)
    .filter((entry) => {
      if (seenContentIds.has(entry.contentId)) return false;
      seenContentIds.add(entry.contentId);
      return true;
    });
  const currentIndex = entries.findIndex((entry) => entry.contentId === currentContentId);
  if (currentIndex < 0) return [];

  return [entries[currentIndex - 1], entries[currentIndex + 1]]
    .filter((entry): entry is CreatorLearningPathPublicEntryView & { contentId: string; href: string; courseVersionId: string } => Boolean(
      entry && typeof entry.courseVersionId === 'string',
    ))
    .map((entry) => ({ contentId: entry.contentId, courseVersionId: entry.courseVersionId }));
}
