import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as creatorPackActions from '../../apps/web-client/src/app/actions/instructor/goal-packs';
import { callApi } from '@/lib/api-client';

vi.mock('@/lib/api-client', () => ({ callApi: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

describe('Creator Pack lifecycle actions', () => {
  it('sends the same revision-bound command contract for withdraw and restore', async () => {
    const command = {
      expectedUpdatedAt: '2026-10-03T11:00:00.000Z',
      reason: 'Rights review requested continued correction.',
      commandId: 'm4-lifecycle-01234567',
    };
    await creatorPackActions.withdrawCreatorGoalPackVersionAction('contribution-version-1', command, 'creator-user-1');
    await creatorPackActions.restoreCreatorGoalPackVersionAction('contribution-version-1', command, 'creator-user-1');
    await creatorPackActions.withdrawCreatorGoalPackVersionAction('contribution-version-1', command, 'creator-user-1');

    expect(callApi).toHaveBeenNthCalledWith(
      1,
      '/course/api/creator/goal-pack-versions/contribution-version-1/withdraw',
      { method: 'POST', body: JSON.stringify(command) },
      true,
      undefined,
      'creator-user-1',
    );
    expect(callApi).toHaveBeenNthCalledWith(
      2,
      '/course/api/creator/goal-pack-versions/contribution-version-1/restore',
      { method: 'POST', body: JSON.stringify(command) },
      true,
      undefined,
      'creator-user-1',
    );
    expect(callApi).toHaveBeenNthCalledWith(
      3,
      '/course/api/creator/goal-pack-versions/contribution-version-1/withdraw',
      { method: 'POST', body: JSON.stringify(command) },
      true,
      undefined,
      'creator-user-1',
    );
  });
});
