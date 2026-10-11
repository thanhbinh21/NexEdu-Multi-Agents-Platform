import { describe, expect, it } from 'vitest';
import { findJavaFoundationDraft, mergePublishedVersionCheckpoints, DRY_RUN_FOUNDATION_VERSION_ID } from '../../src/scripts/data/pre-m6-learning-path-population.js';

describe('Pre-M6 Learning Path population checkpoints', () => {
  it('allows the Java Foundation to be created when no pack exists', () => {
    expect(findJavaFoundationDraft(undefined)).toEqual({ draft: undefined, canCreate: true, canResumeDraft: false });
  });

  it('allows creation only when an existing pack has no version history', () => {
    expect(findJavaFoundationDraft({ versions: [] })).toEqual({ draft: undefined, canCreate: true, canResumeDraft: false });
    expect(findJavaFoundationDraft({ versions: [{ version: 1, status: 'PUBLISHED' }] })).toEqual({ draft: undefined, canCreate: false, canResumeDraft: false });
  });

  it('resumes the exact v1 draft without replacing its history', () => {
    const draft = { id: 'draft-1', version: 1, status: 'DRAFT' };
    expect(findJavaFoundationDraft({ versions: [draft] })).toEqual({ draft, canCreate: false, canResumeDraft: true });
  });

  it('uses a syntactically valid UUID for dry-run Foundation references', () => {
    expect(DRY_RUN_FOUNDATION_VERSION_ID).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('retains older immutable publication IDs while rejecting a conflicting checkpoint', () => {
    const v1 = { key: 'java-foundations', id: 'path-v1', version: 1, contentSha256: 'a' };
    const v2 = { key: 'java-foundations', id: 'path-v2', version: 2, contentSha256: 'b' };
    expect(mergePublishedVersionCheckpoints([v1], [v2])).toEqual([v1, v2]);
    expect(() => mergePublishedVersionCheckpoints([v1], [{ ...v1, id: 'other-id' }])).toThrow(/Conflicting immutable publication checkpoint/);
  });
});
