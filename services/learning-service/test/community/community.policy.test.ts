import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_POST_TYPES,
  normalizeCommunityTags,
  parseCommunityListQuery,
} from '../../src/modules/community/community.policy.js';

describe('community policy', () => {
  it('normalizes tags to unique, bounded, trimmed values', () => {
    expect(normalizeCommunityTags([' TypeScript ', 'typescript', '', 'web', 'a', 'b', 'c'])).toEqual([
      'typescript',
      'web',
      'a',
      'b',
      'c',
    ]);
  });

  it('accepts only the supported public post types', () => {
    expect(COMMUNITY_POST_TYPES).toEqual(['QUESTION', 'DISCUSSION']);
    expect(parseCommunityListQuery({ type: 'QUESTION', page: '2', limit: '20' })).toEqual({
      type: 'QUESTION',
      page: 2,
      limit: 20,
      sort: 'latest',
      search: undefined,
      topic: undefined,
      contextType: undefined,
      contextId: undefined,
    });
  });

  it('rejects unsafe or oversized list query values', () => {
    expect(parseCommunityListQuery({ type: 'ANNOUNCEMENT' })).toBeNull();
    expect(parseCommunityListQuery({ page: '0' })).toBeNull();
    expect(parseCommunityListQuery({ search: 'x'.repeat(121) })).toBeNull();
  });
});
