import { describe, expect, it } from 'vitest';
import { buildSingleVideoAuthoringSave } from '../../scripts/seed/nextedu-simplification-course.js';

describe('simplification Course authoring checkpoints', () => {
  it('preserves Course authoring fields and changes only the version-bound resource', () => {
    const existing = {
      draftRevision: 4,
      authoringDraft: {
        promise: { outcomes: [], targetLearners: ['Backend developers'], prerequisites: [], workload: '', guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: '' },
        completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: ['Check the operation before retrying.'], resources: [], sources: [], support: { mode: 'NONE' } },
      },
    };

    const result = buildSingleVideoAuthoringSave(existing, {
      lessonId: 'lesson-1',
      resource: { key: 'http-retry-decision-v1', title: 'Retry decision checklist v1', mediaAssetId: 'asset-v1' },
    });

    expect(result).toEqual({
      expectedRevision: 4,
      authoringDraft: {
        ...existing.authoringDraft,
        creatorContent: {
          ...existing.authoringDraft.creatorContent,
          tips: ['Check the operation before retrying.'],
          sources: [
            {
              title: 'MDN Web Docs: 429 Too Many Requests',
              uri: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429',
              owner: 'MDN Web Docs', version: 'checked 2026-10-07', locator: 'Retry-After response header',
            },
            {
              title: 'RFC 6585, section 4: 429 Too Many Requests',
              uri: 'https://www.rfc-editor.org/rfc/rfc6585#section-4',
              owner: 'IETF', version: 'RFC 6585', locator: 'Section 4',
            },
          ],
          resources: [{ key: 'http-retry-decision-v1', title: 'Retry decision checklist v1', kind: 'FILE', mediaAssetId: 'asset-v1' }],
        },
      },
    });
    expect(existing.authoringDraft.creatorContent.resources).toEqual([]);
  });

  it('rejects a checkpoint without an exact single-video lesson identity or revision', () => {
    expect(() => buildSingleVideoAuthoringSave({ draftRevision: 1, authoringDraft: null }, {
      lessonId: 'lesson-1', resource: { key: 'r', title: 'Resource', mediaAssetId: 'asset-1' },
    })).toThrow(/single-video authoring checkpoint/i);

    expect(() => buildSingleVideoAuthoringSave({ draftRevision: null, authoringDraft: {
      promise: {}, completionPolicy: {}, creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [], sources: [], support: { mode: 'NONE' } },
    } }, {
      lessonId: 'lesson-1', resource: { key: 'r', title: 'Resource', mediaAssetId: 'asset-1' },
    })).toThrow(/single-video authoring checkpoint/i);
  });

  it('rejects a resource update for a different primary lesson', () => {
    expect(() => buildSingleVideoAuthoringSave({ draftRevision: 2, authoringDraft: {
      promise: {}, completionPolicy: {}, creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:other-lesson', tips: [], resources: [], sources: [], support: { mode: 'NONE' } },
    } }, {
      lessonId: 'lesson-1', resource: { key: 'r', title: 'Resource', mediaAssetId: 'asset-1' },
    })).toThrow(/does not match the checkpoint lesson/i);
  });
});
