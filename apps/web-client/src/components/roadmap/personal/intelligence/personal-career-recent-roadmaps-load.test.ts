import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse, PersonalRoadmapListResult } from '@lms/types';

vi.mock('../personal-client', () => ({ personalApi: vi.fn(), newPersonalCommandId: vi.fn() }));

import { personalApi } from '../personal-client';
import { loadPersonalCareerRecentRoadmaps } from './personal-roadmap-intelligence';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('CV/JD recent roadmap request', () => {
  beforeEach(() => vi.mocked(personalApi).mockReset());

  it('passes actor identity and abort signal, and discards an old actor response', async () => {
    const oldResult = deferred<ApiResponse<PersonalRoadmapListResult>>();
    const currentResult = deferred<ApiResponse<PersonalRoadmapListResult>>();
    vi.mocked(personalApi)
      .mockReturnValueOnce(oldResult.promise as never)
      .mockReturnValueOnce(currentResult.promise as never);
    const oldController = new AbortController();
    const currentController = new AbortController();

    const oldLoad = loadPersonalCareerRecentRoadmaps('actor-a', oldController.signal);
    const currentLoad = loadPersonalCareerRecentRoadmaps('actor-b', currentController.signal);

    expect(vi.mocked(personalApi).mock.calls[0]).toEqual([
      '/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5', { signal: oldController.signal }, 'actor-a',
    ]);
    expect(vi.mocked(personalApi).mock.calls[1]?.[2]).toBe('actor-b');

    oldController.abort();
    const response: ApiResponse<PersonalRoadmapListResult> = {
      success: true, code: 200, message: 'ok', trace_id: 'trace', data: { entries: [], total: 0, page: 1, pageSize: 5 },
    };
    currentResult.resolve(response);
    oldResult.resolve(response);

    await expect(currentLoad).resolves.toEqual({ entries: [], failed: false });
    await expect(oldLoad).resolves.toBeNull();
  });
});
