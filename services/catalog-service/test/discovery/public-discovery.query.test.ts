import { describe, expect, it } from 'vitest';
import { normalizeDiscoveryText, rankPublicDiscoveryRecords } from '../../src/modules/discovery/domain/public-discovery.query.js';

describe('public discovery lexical query', () => {
  it('browses deterministically and maps Java intent without promising readiness', () => {
    const records = [
      { kind: 'COURSE' as const, id: 'course', versionId: 'c1', title: 'Java Collections', href: '/courses/java', snippet: 'Java' },
      { kind: 'PATH' as const, id: 'path', versionId: 'p1', title: 'Java Foundations', href: '/learning-packs/java?catalogVersion=1', snippet: 'Java Core' },
    ];
    expect(rankPublicDiscoveryRecords(records, '').map(item => item.record.id)).toEqual(['path', 'course']);
    expect(rankPublicDiscoveryRecords(records, 'tôi muốn phỏng vấn Java').map(item => item.record.id)).toEqual(['path', 'course']);
  });
  it('folds Vietnamese accents, đ, case and whitespace without losing entity punctuation', () => {
    expect(normalizeDiscoveryText('  LẬP   Trình ĐẸP  ')).toBe('lap trinh dep');
    expect(normalizeDiscoveryText('C# / .NET')).toBe('c# / .net');
  });

  it('ranks exact entity names above prefix, substring and curated Vietnamese aliases', () => {
    const ranked = rankPublicDiscoveryRecords([
      { kind: 'COURSE', id: 'course-prefix', versionId: 'v1', title: 'Lập trình React căn bản', href: '/courses/react', snippet: 'React course' },
      { kind: 'UNIT', id: 'unit-exact', versionId: 'v2', title: 'HTTP Recovery', href: '/learn/unit/http', snippet: 'HTTP request recovery' },
      { kind: 'COURSE', id: 'course-alias', versionId: 'v3', title: 'Programming with React', href: '/courses/programming', snippet: 'A course about coding' },
    ], 'http recovery');

    expect(ranked.map(({ record }) => record.id)).toEqual(['unit-exact']);
    expect(rankPublicDiscoveryRecords([
      { kind: 'COURSE', id: 'course-alias', versionId: 'v3', title: 'Programming with React', href: '/courses/programming', snippet: 'A course about coding' },
    ], 'lập trình')[0]?.record.id).toBe('course-alias');
  });

  it('uses type keywords as deterministic kind aliases and breaks equal scores by kind then ID', () => {
    const ranked = rankPublicDiscoveryRecords([
      { kind: 'UNIT', id: 'unit-2', versionId: 'v1', title: 'Web basics', href: '/learn/unit/web-2', snippet: 'web' },
      { kind: 'COURSE', id: 'course-2', versionId: 'v1', title: 'Web basics', href: '/courses/web-2', snippet: 'web' },
      { kind: 'COURSE', id: 'course-1', versionId: 'v1', title: 'Web basics', href: '/courses/web-1', snippet: 'web' },
    ], 'khóa học');

    expect(ranked.map(({ record }) => record.id)).toEqual(['course-1', 'course-2']);
  });

  it('allows one bounded edit per long title token below exact matches', () => {
    const ranked = rankPublicDiscoveryRecords([
      { kind: 'COURSE', id: 'fuzzy', versionId: 'v1', title: 'Programming React patterns', href: '/courses/fuzzy', snippet: '' },
      { kind: 'COURSE', id: 'exact', versionId: 'v2', title: 'Programing React', href: '/courses/exact', snippet: '' },
    ], 'programing react');

    expect(ranked.map(({ record }) => record.id)).toEqual(['exact', 'fuzzy']);
    expect(ranked[0]?.score).toBeGreaterThan(ranked[1]?.score ?? 0);
  });

  it('does not fuzzy match short tokens or compare beyond the bounded candidate window', () => {
    const short = rankPublicDiscoveryRecords([
      { kind: 'COURSE', id: 'short', versionId: 'v1', title: 'Java basics', href: '/courses/short', snippet: '' },
    ], 'jaba');
    const candidates = Array.from({ length: 1_501 }, (_, index) => ({
      kind: 'COURSE' as const,
      id: `candidate-${index}`,
      versionId: 'v1',
      title: index >= 1_499 ? 'Programming React patterns' : `Unrelated record ${index}`,
      href: `/courses/${index}`,
      snippet: '',
    }));
    const tokenOverflow = rankPublicDiscoveryRecords([{
      kind: 'COURSE',
      id: 'token-overflow',
      versionId: 'v1',
      title: `${Array.from({ length: 64 }, () => 'unrelated').join(' ')} programming`,
      href: '/courses/token-overflow',
      snippet: '',
    }], 'programing');

    expect(short).toEqual([]);
    expect(tokenOverflow).toEqual([]);
    const ranked = rankPublicDiscoveryRecords(candidates, 'programing react');
    expect(ranked.some(({ record }) => record.id === 'candidate-1499')).toBe(true);
    expect(ranked.some(({ record }) => record.id === 'candidate-1500')).toBe(false);
  });
});
