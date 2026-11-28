import { describe, expect, it } from 'vitest';
import { creatorDirectoryFilterSql, publicCreatorProfileSearchWhere } from './instructor.controller.js';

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
