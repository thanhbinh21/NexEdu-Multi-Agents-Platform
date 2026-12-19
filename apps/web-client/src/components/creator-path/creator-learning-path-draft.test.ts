import { describe, expect, it } from 'vitest';
import { creatorPathDraftKey, parseCreatorPathDraftSnapshot } from './creator-learning-path-draft';

describe('Creator Path local recovery draft', () => {
  it('accepts only a versioned draft with a valid revision and document', () => {
    const snapshot = {
      version: 1,
      baseRevision: 2,
      savedAt: '2026-12-19T00:00:00.000Z',
      document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0, title: 'Draft Path', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    };

    expect(parseCreatorPathDraftSnapshot(snapshot)).toMatchObject({ version: 1, baseRevision: 2 });
    expect(parseCreatorPathDraftSnapshot({ ...snapshot, baseRevision: -1 })).toBeNull();
    expect(parseCreatorPathDraftSnapshot({ ...snapshot, document: { title: 'invalid' } })).toBeNull();
  });

  it('scopes the browser recovery key to both Creator and Path', () => {
    expect(creatorPathDraftKey('creator-1', 'path-1')).not.toBe(creatorPathDraftKey('creator-2', 'path-1'));
    expect(creatorPathDraftKey('creator-1', 'path-1')).not.toBe(creatorPathDraftKey('creator-1', 'path-2'));
  });
});
