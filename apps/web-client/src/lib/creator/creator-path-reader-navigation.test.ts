import { describe, expect, it } from 'vitest';
import type { CreatorLearningPathPublicDto, CreatorLearningPathPublicEntryView } from '@lms/types';
import {
  getCreatorPathReaderEntitlementCandidates,
  parseCreatorPathReturnContext,
  resolveCreatorPathReaderNavigation,
  withCreatorPathReturnContext,
} from './creator-path-reader-navigation';

function contentEntry(contentId: string, title: string, href: string, availability: 'AVAILABLE' | 'UNAVAILABLE' = 'AVAILABLE'): CreatorLearningPathPublicEntryView {
  return { id: `entry-${contentId}`, kind: 'CONTENT' as const, contentId, title, context: '', href, availability, access: 'FREE' as const, price: 0, reason: null };
}

function pathWithEntries(entries: CreatorLearningPathPublicEntryView[]): CreatorLearningPathPublicDto {
  return {
    id: 'path-1', slug: 'creator-path-one', revision: 1, creatorId: 'creator-1', creatorName: 'Creator', schemaVersion: 2, learningMode: 'FREE',
    title: 'Path', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
    stages: [{ id: 'stage-1', title: 'Stage 1', entries }], publishedAt: '', fingerprint: '',
  };
}

describe('Creator Path reader navigation', () => {
  it('parses only local Creator Path return routes and keeps the selected view', () => {
    expect(parseCreatorPathReturnContext('/creator-paths/path-one?view=sections')).toEqual({ slug: 'path-one', view: 'sections' });
    expect(parseCreatorPathReturnContext('/creator-paths/path-one?view=sections&entry=entry-1')).toEqual({ slug: 'path-one', view: 'sections', entryId: 'entry-1' });
    expect(parseCreatorPathReturnContext('//evil.example/creator-paths/path-one')).toBeNull();
    expect(parseCreatorPathReturnContext('/courses/a-course')).toBeNull();
  });

  it('retains the path view in links that return to the Path page', () => {
    const href = withCreatorPathReturnContext('/learn/content-2/lesson/lesson-2?creatorVersionId=version-2', {
      slug: 'path-one', view: 'sections',
    });
    const url = new URL(href, 'https://nexedu.invalid');
    expect(url.searchParams.get('creatorVersionId')).toBe('version-2');
    expect(url.searchParams.get('returnTo')).toBe('/creator-paths/path-one?view=sections');

    const entryHref = withCreatorPathReturnContext('/courses/content-2', { slug: 'path-one', view: 'graph', entryId: 'entry-2' });
    expect(new URL(entryHref, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe('/creator-paths/path-one?entry=entry-2');
  });

  it('resolves previous and next Content in flattened stage order, skipping unavailable and repeated Content', () => {
    const path = pathWithEntries([
      contentEntry('content-1', 'First', '/learn/content-1/lesson/lesson-1'),
      contentEntry('content-hidden', 'Unavailable', '/learn/content-hidden/lesson/lesson-h', 'UNAVAILABLE'),
      contentEntry('content-2', 'Current', '/learn/content-2/lesson/lesson-2'),
      contentEntry('content-2', 'Repeated current', '/learn/content-2/lesson/lesson-2'),
      contentEntry('content-3', 'Next', '/learn/content-3/lesson/lesson-3'),
    ]);

    const navigation = resolveCreatorPathReaderNavigation(path, 'content-2', { slug: path.slug, view: 'graph' });
    expect(navigation).toEqual({
      previous: { contentId: 'content-1', title: 'First', href: expect.stringContaining('returnTo=%2Fcreator-paths%2Fcreator-path-one') },
      next: { contentId: 'content-3', title: 'Next', href: expect.stringContaining('returnTo=%2Fcreator-paths%2Fcreator-path-one') },
    });
    expect(new URL(navigation!.previous!.href, 'https://nexedu.invalid').searchParams.get('returnTo')).toBe('/creator-paths/creator-path-one?entry=entry-content-1');
  });

  it('uses the learner-owned version for paid Content and keeps unowned Content on its checkout route', () => {
    const path = pathWithEntries([
      {
        ...contentEntry('content-1', 'First', '/courses/content-1'),
        access: 'PAID', price: 20_000, courseVersionId: 'version-1', lessonKey: 'lesson:first',
      },
      contentEntry('content-2', 'Current', '/learn/content-2/lesson/lesson-current'),
      {
        ...contentEntry('content-3', 'Next', '/courses/content-3?creatorContentVersionId=version-3'),
        access: 'PAID', price: 30_000, courseVersionId: 'version-3', lessonKey: 'lesson:next',
      },
    ]);
    const context = { slug: path.slug, view: 'sections' as const };

    const candidates = getCreatorPathReaderEntitlementCandidates(path, 'content-2');
    expect(candidates).toEqual([
      { contentId: 'content-1', courseVersionId: 'version-1' },
      { contentId: 'content-3', courseVersionId: 'version-3' },
    ]);

    const navigation = resolveCreatorPathReaderNavigation(path, 'content-2', context, {
      'content-1': 'version-1',
      'content-3': 'older-version-3',
    });
    const previous = new URL(navigation!.previous!.href, 'https://nexedu.invalid');
    const next = new URL(navigation!.next!.href, 'https://nexedu.invalid');
    expect(previous.pathname).toBe('/learn/content-1/lesson/first');
    expect(previous.searchParams.get('creatorVersionId')).toBe('version-1');
    expect(next.pathname).toBe('/learn/content-3/lesson/next');
    expect(next.searchParams.get('creatorVersionId')).toBe('older-version-3');
    expect(next.searchParams.get('creatorContentVersionId')).toBeNull();
    expect(new URL(previous.searchParams.get('returnTo')!, 'https://nexedu.invalid').searchParams.get('view')).toBe('sections');

    const checkoutNavigation = resolveCreatorPathReaderNavigation(path, 'content-2', context, { 'content-1': 'version-1' });
    const checkoutNext = new URL(checkoutNavigation!.next!.href, 'https://nexedu.invalid');
    expect(checkoutNext.pathname).toBe('/courses/content-3');
    expect(checkoutNext.searchParams.get('creatorContentVersionId')).toBe('version-3');
  });

  it('checks enrollment for free adjacent Content and opens the learner-pinned version', () => {
    const path = pathWithEntries([
      {
        ...contentEntry('content-1', 'Previous', '/courses/content-1'),
        courseVersionId: 'published-version-1', lessonKey: 'lesson:previous',
      },
      contentEntry('content-2', 'Current', '/learn/content-2/lesson/lesson-current'),
      {
        ...contentEntry('content-3', 'Next', '/courses/content-3'),
        courseVersionId: 'published-version-3', lessonKey: 'lesson:next',
      },
    ]);

    expect(getCreatorPathReaderEntitlementCandidates(path, 'content-2')).toEqual([
      { contentId: 'content-1', courseVersionId: 'published-version-1' },
      { contentId: 'content-3', courseVersionId: 'published-version-3' },
    ]);

    const navigation = resolveCreatorPathReaderNavigation(path, 'content-2', { slug: path.slug, view: 'graph' }, {
      'content-1': 'enrolled-version-1',
      'content-3': 'enrolled-version-3',
    });
    expect(new URL(navigation!.previous!.href, 'https://nexedu.invalid').pathname).toBe('/learn/content-1/lesson/previous');
    expect(new URL(navigation!.previous!.href, 'https://nexedu.invalid').searchParams.get('creatorVersionId')).toBe('enrolled-version-1');
    expect(new URL(navigation!.next!.href, 'https://nexedu.invalid').searchParams.get('creatorVersionId')).toBe('enrolled-version-3');
  });

  it('returns empty edges at the path boundaries and rejects legacy/mismatched Paths', () => {
    const path = pathWithEntries([contentEntry('content-1', 'Only', '/learn/content-1/lesson/lesson-1')]);
    expect(resolveCreatorPathReaderNavigation(path, 'content-1', { slug: path.slug, view: 'graph' })).toEqual({ previous: null, next: null });
    expect(resolveCreatorPathReaderNavigation({ ...path, schemaVersion: undefined }, 'content-1', { slug: path.slug, view: 'graph' })).toBeNull();
    expect(resolveCreatorPathReaderNavigation(path, 'content-missing', { slug: path.slug, view: 'graph' })).toBeNull();
  });
});
