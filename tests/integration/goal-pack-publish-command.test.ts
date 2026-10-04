import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publishGoalPackVersionAction } from '../../apps/web-client/src/app/actions/admin/learning-foundation';
import { publishCreatorGoalPackAction } from '../../apps/web-client/src/app/actions/instructor/goal-packs';
import { callApi } from '@/lib/api-client';

vi.mock('@/lib/api-client', () => ({ callApi: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

describe('Goal Pack publish command', () => {
  it('sends the exact Creator draft revision timestamp for CAS', async () => {
    const expectedUpdatedAt = '2026-10-03T11:00:00.000Z';
    await publishCreatorGoalPackAction('creator-version-1', expectedUpdatedAt);

    expect(callApi).toHaveBeenCalledWith(
      '/course/api/goal-pack-versions/creator-version-1/publish',
      { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) },
      true,
      undefined,
      undefined,
    );
  });

  it('sends the exact Admin draft revision timestamp for CAS', async () => {
    const expectedUpdatedAt = '2026-10-03T11:01:00.000Z';
    await publishGoalPackVersionAction('admin-version-1', expectedUpdatedAt);

    expect(callApi).toHaveBeenCalledWith(
      '/course/api/goal-pack-versions/admin-version-1/publish',
      { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) },
      true,
    );
  });

  it('refuses Creator publish when no revision timestamp is available', async () => {
    const result = await publishCreatorGoalPackAction('creator-version-1', undefined as unknown as string);

    expect(result).toMatchObject({ success: false, code: 400 });
    expect(callApi).not.toHaveBeenCalled();
  });

  it('refuses Admin publish when no revision timestamp is available', async () => {
    const result = await publishGoalPackVersionAction('admin-version-1', undefined as unknown as string);

    expect(result).toMatchObject({ success: false, code: 400 });
    expect(callApi).not.toHaveBeenCalled();
  });
});
