import { describe, expect, it } from 'vitest';
import { parsePersonalRoadmapListState, personalRoadmapListHref } from './personal-roadmap-list-state';

describe('personal roadmap list URL state', () => {
  it('accepts valid status and page values and safely defaults malformed values', () => {
    expect(parsePersonalRoadmapListState({ status: 'ARCHIVED', page: '2' })).toEqual({ status: 'ARCHIVED', page: 2 });
    expect(parsePersonalRoadmapListState({ status: 'other', page: '0' })).toEqual({ status: 'ACTIVE', page: 1 });
    expect(parsePersonalRoadmapListState({ status: ['ARCHIVED', 'ACTIVE'], page: ['3', '4'] })).toEqual({ status: 'ARCHIVED', page: 3 });
  });

  it('builds a bookmarkable URL when a tab or page changes', () => {
    expect(personalRoadmapListHref('ARCHIVED', 2)).toBe('/my-roadmaps?status=ARCHIVED&page=2');
  });
});
