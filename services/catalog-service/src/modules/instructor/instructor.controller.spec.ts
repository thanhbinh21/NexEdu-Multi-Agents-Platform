import { describe, expect, it } from 'vitest';
import {
  buildCreatorDirectoryFacets,
  creatorDirectoryFilterSql,
  filterCreatorDirectoryIds,
  publicCreatorProfileSearchWhere,
} from './instructor.controller.js';

describe('creatorDirectoryFilterSql', () => {
  it('filters eligible creators and searches profile and approved expertise within SQL', () => {
    const query = creatorDirectoryFilterSql('react', ['creator-1', 'creator-2'], ['creator-2']);
    expect(query.sql).toContain('instructor_id IN');
    expect(query.sql).toContain('display_name ILIKE');
    expect(query.sql).toContain('headline ILIKE');
    expect(query.sql).toContain('instructor_id IN');
    expect(query.values).toContain('%react%');
    expect(query.values).toContain('creator-1');
    expect(query.values).toContain('creator-2');
  });

  it('filters public path results with the same published path visibility rules and handles no eligible IDs', () => {
    const pathQuery = creatorDirectoryFilterSql('', ['creator-1'], [], true);
    expect(pathQuery.sql).toContain('EXISTS');
    expect(pathQuery.sql).toContain('published_at IS NOT NULL');
    expect(pathQuery.sql).toContain("public_snapshot->>'schemaVersion' = '2'");
    expect(creatorDirectoryFilterSql('', [], []).sql).toBe('FALSE');
  });
});

describe('Creator directory credibility filters and facets', () => {
  const creators = [
    { id: 'creator-1', creatorCredibility: { status: 'APPROVED' as const, expertise: 'Web', specialization: 'React' } },
    { id: 'creator-2', creatorCredibility: { status: 'REVIEWED' as const, expertise: ' react ', specialization: 'Data' } },
    { id: 'creator-3', creatorCredibility: null },
    { id: 'creator-4', creatorCredibility: { status: 'APPROVED' as const, expertise: 'React Native', specialization: '' } },
  ];

  it('matches an exact expertise label case-insensitively and limits verified to reviewed credibility', () => {
    expect(filterCreatorDirectoryIds(creators, { expertise: ' REACT ', verified: true }))
      .toEqual(['creator-1', 'creator-2']);
    expect(filterCreatorDirectoryIds(creators, { verified: true }))
      .toEqual(['creator-1', 'creator-2', 'creator-4']);
  });

  it('builds expertise facets across all matched public creators, trimming blanks and counting each creator once', () => {
    expect(buildCreatorDirectoryFacets(creators, ['creator-1', 'creator-2', 'creator-3'], 1)).toEqual({
      expertise: [
        { value: 'Data', count: 1 },
        { value: 'React', count: 2 },
        { value: 'Web', count: 1 },
      ],
      verified: 2,
      hasPaths: 1,
    });
  });
});

describe('publicCreatorProfileSearchWhere', () => {
  it('searches public profile fields and approved expertise matches before paging', () => {
    expect(publicCreatorProfileSearchWhere('react', ['creator-1'])).toEqual({
      OR: [
        { displayName: { contains: 'react', mode: 'insensitive' } },
        { headline: { contains: 'react', mode: 'insensitive' } },
        { bio: { contains: 'react', mode: 'insensitive' } },
        { instructorId: { in: ['creator-1'] } },
      ],
    });
  });

  it('leaves the public profile predicate unchanged when there is no search', () => {
    expect(publicCreatorProfileSearchWhere('', [])).toEqual({});
  });
});
