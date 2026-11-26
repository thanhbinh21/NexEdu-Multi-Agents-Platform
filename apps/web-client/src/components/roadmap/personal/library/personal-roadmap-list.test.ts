import { describe, expect, it, vi } from 'vitest';
import type { PersonalRoadmapListEntry, PersonalRoadmapView } from '@lms/types';

vi.mock('../personal-client', () => ({ personalApi: vi.fn() }));

import { personalApi } from '../personal-client';
import { filterPersonalRoadmapEntries, hasPersonalRoadmapTitleConflict, loadPersonalSummaries, resolveEntryOrigin } from './personal-roadmap-list';
import * as personalRoadmapList from './personal-roadmap-list';

const entries = Array.from({ length: 13 }, (_, index) => ({
  id: `plan-${index}`,
  title: `Plan ${index}`,
  status: 'ACTIVE' as const,
  sourceRoadmapId: null,
  revision: 1,
  createdAt: '',
  updatedAt: '',
  archivedAt: null,
})) satisfies PersonalRoadmapListEntry[];

describe('loadPersonalSummaries', () => {
  it('bounds detail requests and returns successful summaries alongside failed IDs', async () => {
    let active = 0;
    let maximumActive = 0;
    vi.mocked(personalApi).mockImplementation(async <T>(path: string) => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      const id = path.split('/').at(-1)!;
      if (id === 'plan-4') return { success: false, code: 503, message: 'Unavailable', data: null, trace_id: '' };
      return { success: true, code: 200, message: 'OK', data: { id } as T, trace_id: '' };
    });

    const result = await loadPersonalSummaries(entries, 'actor-1');

    expect(maximumActive).toBeLessThanOrEqual(5);
    expect(Object.keys(result.summaries)).toHaveLength(entries.length - 1);
    expect(result.summaries['plan-0'] as PersonalRoadmapView).toMatchObject({ id: 'plan-0' });
    expect(result.failures).toEqual(['plan-4']);
  });
});

describe('personal roadmap list progress', () => {
  it('keeps required percentage separate and preserves an unknown value', () => {
    expect(personalRoadmapList).toHaveProperty('personalRoadmapListProgress');
    const summary = {
      requiredCompleted: 2, requiredTotal: 2, recommendedCompleted: 0, recommendedTotal: 1,
      optionalCompleted: 0, optionalTotal: 1, percent: 100,
    } as PersonalRoadmapView['summary'];
    const progress = personalRoadmapList.personalRoadmapListProgress(summary);
    expect(progress).toEqual({ completed: 2, total: 2, percent: 100 });
    expect(personalRoadmapList.personalRoadmapListProgress({ ...summary, percent: null }).percent).toBeNull();
  });
});

describe('filterPersonalRoadmapEntries', () => {
  const sampleEntries: PersonalRoadmapListEntry[] = [
    { id: '1', title: 'Backend Developer — Java', status: 'ACTIVE', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
    { id: '2', title: 'Frontend Developer — React', status: 'ACTIVE', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
    { id: '3', title: 'DevOps Engineer', status: 'ARCHIVED', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
  ];

  it('returns all entries when query is empty', () => {
    expect(filterPersonalRoadmapEntries(sampleEntries, '')).toEqual(sampleEntries);
    expect(filterPersonalRoadmapEntries(sampleEntries, '   ')).toEqual(sampleEntries);
  });

  it('filters entries case-insensitively with NFKC normalization', () => {
    const results = filterPersonalRoadmapEntries(sampleEntries, '  backend  ');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('1');

    const reactResults = filterPersonalRoadmapEntries(sampleEntries, 'REACT');
    expect(reactResults).toHaveLength(1);
    expect(reactResults[0].id).toBe('2');
  });

  it('returns empty array when no matches found', () => {
    expect(filterPersonalRoadmapEntries(sampleEntries, 'Machine Learning')).toEqual([]);
  });
});

describe('hasPersonalRoadmapTitleConflict', () => {
  const existingEntries: PersonalRoadmapListEntry[] = [
    { id: '1', title: 'Backend Developer', status: 'ACTIVE', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
    { id: '2', title: 'Frontend Developer', status: 'ACTIVE', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
    { id: '3', title: 'DevOps Engineer', status: 'ARCHIVED', sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null },
  ];

  it('detects duplicate active titles after normalization', () => {
    expect(hasPersonalRoadmapTitleConflict('  backend   developer  ', existingEntries)).toBe(true);
    expect(hasPersonalRoadmapTitleConflict('BACKEND DEVELOPER', existingEntries)).toBe(true);
    expect(hasPersonalRoadmapTitleConflict('Fullstack Developer', existingEntries)).toBe(false);
  });

  it('ignores title conflict with self when excludeId is provided', () => {
    expect(hasPersonalRoadmapTitleConflict('Backend Developer', existingEntries, '1')).toBe(false);
    expect(hasPersonalRoadmapTitleConflict('Frontend Developer', existingEntries, '1')).toBe(true);
  });

  it('ignores archived titles when checking active conflict', () => {
    expect(hasPersonalRoadmapTitleConflict('DevOps Engineer', existingEntries)).toBe(false);
  });
});

describe('resolveEntryOrigin', () => {
  it('classifies entries accurately by backend origin or fallback signals', () => {
    const base = { id: 'p-1', title: 'Test', status: 'ACTIVE' as const, sourceRoadmapId: null, revision: 1, createdAt: '', updatedAt: '', archivedAt: null };
    expect(resolveEntryOrigin({ ...base, origin: 'AI_ASSISTANT', sourceRoadmapId: 'roadmap.backend' })).toBe('AI_ASSISTANT');
    expect(resolveEntryOrigin({ ...base, sourceRoadmapId: 'roadmap.backend' })).toBe('LIBRARY');
    expect(resolveEntryOrigin(base, {
      document: { planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [], skillSources: [{ id: 's1', label: 'SQL', support: 'FULL_ROADMAP', itemIds: [] }] },
    } as unknown as PersonalRoadmapView)).toBe('CV_JD');
    expect(resolveEntryOrigin(base)).toBe('MANUAL');
  });
});
