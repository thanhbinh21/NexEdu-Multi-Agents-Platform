import { describe, expect, it } from 'vitest';
import type { CreatorContentDocument, CreatorContentSnapshot } from '@lms/types';
import { resolveCreatorCourseEntry } from './creator-course-entry';

const creatorContent = {
  schemaVersion: 1,
  format: 'SINGLE_VIDEO',
  primaryLessonKey: 'lesson:lesson-1',
  tips: [],
  resources: [{ key: 'worksheet', title: 'Worksheet', kind: 'FILE' }],
  sources: [],
  support: { mode: 'NONE' },
} satisfies CreatorContentSnapshot;

const creatorArticle = {
  title: 'Creator article',
  description: 'A useful article for testing pinned Creator Content access.',
  priceVnd: 0,
  attachments: [],
  lesson: {
    stableLessonKey: 'lesson:lesson-1',
    title: 'Article lesson',
    format: 'ARTICLE',
    source: { kind: 'TEXT', body: 'A paragraph of learning content.' },
  },
  practice: [],
} satisfies CreatorContentDocument;

describe('Creator Course entry', () => {
  it('checks the pinned version for retained Course items without a resource key', () => {
    expect(resolveCreatorCourseEntry({
      courseVersionId: 'version-2',
      requestedCreatorVersionId: 'version-1',
      requestedCreatorResourceKey: null,
      creatorContent,
    })).toEqual({ status: 'invalid' });

    expect(resolveCreatorCourseEntry({
      courseVersionId: 'version-2',
      requestedCreatorVersionId: 'version-2',
      requestedCreatorResourceKey: null,
      creatorContent,
    })).toEqual({ status: 'continue' });
  });

  it('requires a matching version and resource before redirecting to a lesson', () => {
    expect(resolveCreatorCourseEntry({
      courseVersionId: 'version-2',
      requestedCreatorVersionId: 'version-2',
      requestedCreatorResourceKey: 'worksheet',
      creatorContent,
    })).toEqual({ status: 'redirect', lessonId: 'lesson-1' });

    expect(resolveCreatorCourseEntry({
      courseVersionId: 'version-2',
      requestedCreatorVersionId: null,
      requestedCreatorResourceKey: 'worksheet',
      creatorContent,
    })).toEqual({ status: 'invalid' });
  });

  it('opens a pinned Creator Content article at its stable primary lesson', () => {
    expect(resolveCreatorCourseEntry({
      courseVersionId: 'version-2',
      requestedCreatorVersionId: 'version-2',
      requestedCreatorResourceKey: null,
      creatorContentDocument: creatorArticle,
    })).toEqual({ status: 'redirect', lessonId: 'lesson-1' });
  });

});
