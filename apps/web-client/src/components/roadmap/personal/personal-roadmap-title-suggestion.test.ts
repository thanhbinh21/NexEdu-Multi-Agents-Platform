import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@lms/types';

vi.mock('./personal-client', () => ({ personalApi: vi.fn() }));

import { personalApi } from './personal-client';
import { personalRoadmapConflictSuggestion, personalRoadmapCreateErrorMessage, suggestOwnerPersonalRoadmapTitle } from './personal-roadmap-title-suggestion';

describe('owner-wide personal roadmap title suggestions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads every matching owner page before picking an unused title', async () => {
    const entries = Array.from({ length: 50 }, (_, index) => ({
      id: `plan-${index}`, title: `My Plan (${index + 1})`, status: 'ACTIVE' as const,
      sourceRoadmapId: index === 49 ? 'another-source' : 'current-source', revision: 1,
      createdAt: '', updatedAt: '', archivedAt: null,
    }));
    vi.mocked(personalApi).mockResolvedValueOnce({
      success: true, code: 200, message: 'OK', data: { entries, total: 51, page: 1, pageSize: 50 }, trace_id: '',
    }).mockResolvedValueOnce({
      success: true, code: 200, message: 'OK', data: { entries: [{ ...entries[0], id: 'plan-50', title: 'My Plan' }], total: 51, page: 2, pageSize: 50 }, trace_id: '',
    });

    await expect(suggestOwnerPersonalRoadmapTitle('My Plan', 'learner-a')).resolves.toBe('My Plan (51)');
    expect(vi.mocked(personalApi).mock.calls.map(([path]) => path)).toEqual([
      '/api/my-roadmaps?status=ACTIVE&search=My+Plan&page=1&pageSize=50',
      '/api/my-roadmaps?status=ACTIVE&search=My+Plan&page=2&pageSize=50',
    ]);
  });

  it('offers only a server-provided suggestion for an actual title conflict', () => {
    const conflict: ApiResponse<{ suggestedTitle: string }> = { success: false, code: 409, message: 'TITLE_CONFLICT: duplicate', data: { suggestedTitle: 'My Plan (1)' }, trace_id: '' };
    expect(personalRoadmapConflictSuggestion(conflict)).toBe('My Plan (1)');
    expect(personalRoadmapConflictSuggestion({ ...conflict, message: 'REVISION_CONFLICT: stale' })).toBeNull();
    expect(personalRoadmapConflictSuggestion({ ...conflict, data: null })).toBeNull();
  });

  it('maps a stale preview to Vietnamese recovery without exposing unknown server messages', () => {
    expect(personalRoadmapCreateErrorMessage({ success: false, code: 409, message: 'PROPOSAL_STALE: internal details', data: null, trace_id: '' }))
      .toBe('Bản xem trước đã hết hiệu lực. Hãy nhấn “Xem nội dung” để chuẩn bị bản mới rồi xác nhận lại.');
    expect(personalRoadmapCreateErrorMessage({ success: false, code: 503, message: 'provider-secret: unavailable', data: null, trace_id: '' }))
      .not.toContain('provider-secret');
  });

  it('searches a bounded prefix for titles longer than the list API search limit', async () => {
    const baseTitle = 'A'.repeat(150);
    vi.mocked(personalApi).mockResolvedValueOnce({
      success: true, code: 200, message: 'OK', data: { entries: [{
        id: 'long-title', title: baseTitle, status: 'ACTIVE', sourceRoadmapId: null, revision: 1,
        createdAt: '', updatedAt: '', archivedAt: null,
      }], total: 1, page: 1, pageSize: 50 }, trace_id: '',
    });

    await expect(suggestOwnerPersonalRoadmapTitle(baseTitle, 'learner-a')).resolves.toBe(`${baseTitle} (1)`);
    expect(vi.mocked(personalApi).mock.calls[0]?.[0]).toBe(`/api/my-roadmaps?status=ACTIVE&search=${'A'.repeat(100)}&page=1&pageSize=50`);
  });

  it('keeps a bounded title search prefix valid UTF-16 when the limit crosses an emoji', async () => {
    const baseTitle = `${'A'.repeat(99)}😀${'B'.repeat(50)}`;
    vi.mocked(personalApi).mockResolvedValueOnce({
      success: true, code: 200, message: 'OK', data: { entries: [{
        id: 'emoji-title', title: baseTitle, status: 'ACTIVE', sourceRoadmapId: null, revision: 1,
        createdAt: '', updatedAt: '', archivedAt: null,
      }], total: 1, page: 1, pageSize: 50 }, trace_id: '',
    });

    await expect(suggestOwnerPersonalRoadmapTitle(baseTitle, 'learner-a')).resolves.toBe(`${baseTitle} (1)`);
    const path = vi.mocked(personalApi).mock.calls[0]?.[0];
    const search = new URL(`http://localhost${path}`).searchParams.get('search');
    expect(search).toBe('A'.repeat(99));
    expect(search?.length).toBeLessThanOrEqual(100);
    expect(search).not.toContain('\uD83D');
  });
});
