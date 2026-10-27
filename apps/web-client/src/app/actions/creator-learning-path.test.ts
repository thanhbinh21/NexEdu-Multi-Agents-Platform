import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { callApi } from '@/lib/server/api-client';
import {
  createCreatorLearningPathAction,
  reviewAdminCreatorLearningPathAction,
  saveCreatorLearningPathAction,
} from './creator-learning-path';

describe('Creator learning path actions', () => {
  beforeEach(() => vi.mocked(callApi).mockReset());

  it('keeps the same create command ID so an uncertain response can be retried safely', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = {
      commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0 as const,
      document: { title: 'Lộ trình mới', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    };

    await createCreatorLearningPathAction(input);
    await createCreatorLearningPathAction(input);

    expect(vi.mocked(callApi).mock.calls.map((call) => JSON.parse(call[1]!.body as string).commandId)).toEqual([input.commandId, input.commandId]);
  });

  it('preserves expected revision and draft body when saving', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 409, message: 'stale', data: null, trace_id: '' });
    const input = {
      commandId: '22222222-2222-4222-8222-222222222222', expectedRevision: 7,
      document: { title: 'Lộ trình', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    };

    await saveCreatorLearningPathAction('path/id', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/draft-save', expect.objectContaining({
      method: 'POST', body: JSON.stringify(input),
    }), true);
  });

  it('binds an Admin decision to the exact submission fingerprint and revision', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = {
      commandId: '33333333-3333-4333-8333-333333333333', submissionId: 'submission-1',
      expectedRevision: 4, expectedFingerprint: 'a'.repeat(64), decision: 'REQUEST_CHANGES' as const, reason: 'Add clearer learning outcomes',
    };

    await reviewAdminCreatorLearningPathAction('path-1', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/admin/creator-learning-paths/path-1/review', expect.objectContaining({ body: JSON.stringify(input) }), true);
  });
});
