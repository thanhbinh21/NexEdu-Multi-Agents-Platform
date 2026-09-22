import { describe, expect, it } from 'vitest';
import { resolveCanonicalDraftVersion } from '../../scripts/seed/canonical-version.js';

describe('resolveCanonicalDraftVersion', () => {
  it('starts at version 1 when the pack has no versions', () => {
    expect(resolveCanonicalDraftVersion([])).toEqual({ kind: 'new', version: 1 });
  });

  it('skips an occupied version even when it is not published', () => {
    expect(resolveCanonicalDraftVersion([
      { id: 'published-v1', version: 1, status: 'PUBLISHED' },
      { id: 'retired-v2', version: 2, status: 'RETIRED' },
    ])).toEqual({ kind: 'new', version: 3 });
  });

  it('reuses the newest existing draft without changing published truth', () => {
    expect(resolveCanonicalDraftVersion([
      { id: 'published-v1', version: 1, status: 'PUBLISHED' },
      { id: 'draft-v2', version: 2, status: 'DRAFT' },
      { id: 'archived-v3', version: 3, status: 'ARCHIVED' },
    ])).toEqual({ kind: 'existing', id: 'draft-v2', version: 2 });
  });
});
