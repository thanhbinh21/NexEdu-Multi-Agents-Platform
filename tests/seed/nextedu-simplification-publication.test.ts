import { describe, expect, it } from 'vitest';
import { resolveNextPublication } from '../../scripts/seed/nextedu-simplification-publication.js';

describe('simplification publication recovery', () => {
  it('creates v2 only after the exact v1 publication is present', () => {
    expect(resolveNextPublication([{ id: 'v1', version: 1, status: 'PUBLISHED' }], 2)).toEqual({ kind: 'create' });
  });

  it('resumes only a v2 draft whose predecessor is the published v1', () => {
    expect(resolveNextPublication([
      { id: 'v1', version: 1, status: 'PUBLISHED' },
      { id: 'v2-draft', version: 2, status: 'DRAFT' },
    ], 2)).toEqual({ kind: 'resume', id: 'v2-draft' });
  });

  it('returns a published v2 for exact-content verification instead of creating another version', () => {
    expect(resolveNextPublication([
      { id: 'v1', version: 1, status: 'RETIRED' },
      { id: 'v2', version: 2, status: 'PUBLISHED' },
    ], 2)).toEqual({ kind: 'published', id: 'v2' });
  });

  it('fails closed when v2 is occupied by an unpublished non-draft state', () => {
    expect(() => resolveNextPublication([
      { id: 'v1', version: 1, status: 'PUBLISHED' },
      { id: 'v2', version: 2, status: 'WITHDRAWN' },
    ], 2)).toThrow(/cannot be resumed or rewritten/i);
  });

  it('fails closed when later history already exists', () => {
    expect(() => resolveNextPublication([
      { id: 'v1', version: 1, status: 'RETIRED' },
      { id: 'v2', version: 2, status: 'RETIRED' },
      { id: 'v3', version: 3, status: 'PUBLISHED' },
    ], 2)).toThrow(/later publication history/i);
  });

  it('fails closed on duplicate or missing predecessor versions', () => {
    expect(() => resolveNextPublication([
      { id: 'v1-a', version: 1, status: 'PUBLISHED' },
      { id: 'v1-b', version: 1, status: 'PUBLISHED' },
    ], 2)).toThrow(/duplicate version number/i);
    expect(() => resolveNextPublication([], 2)).toThrow(/missing predecessor v1/i);
  });
});
