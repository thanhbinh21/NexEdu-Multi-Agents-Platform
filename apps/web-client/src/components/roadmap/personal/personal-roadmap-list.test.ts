import { describe, expect, it, vi } from 'vitest';
import type { PersonalRoadmapListEntry, PersonalRoadmapView } from '@lms/types';

vi.mock('./personal-client', () => ({ personalApi: vi.fn() }));

import { personalApi } from './personal-client';
import { loadPersonalSummaries } from './personal-roadmap-list';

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
