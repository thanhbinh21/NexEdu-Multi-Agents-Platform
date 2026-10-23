import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import LearningOperatorPage from './page';

vi.mock('@/app/actions/roadmap', () => ({ getRoadmapCatalog: vi.fn() }));

describe('Learning Operator route', () => {
  beforeEach(() => vi.mocked(getRoadmapCatalog).mockResolvedValue({ success: false, code: 503, message: 'Unavailable', data: null, trace_id: '' }));

  it('passes only the task recovery id from the URL to the client panel', async () => {
    const page = await (LearningOperatorPage as unknown as (props: unknown) => Promise<ReactElement>)({
      searchParams: Promise.resolve({ task: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f', goal: 'ignored' }),
    });

    expect(page.props).toEqual({ initialTaskId: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f', dataset: null });
  });

  it('drops malformed task recovery ids before rendering the client panel', async () => {
    const page = await (LearningOperatorPage as unknown as (props: unknown) => Promise<ReactElement>)({
      searchParams: Promise.resolve({ task: 'not-a-uuid' }),
    });

    expect(page.props).toEqual({ initialTaskId: undefined, dataset: null });
  });
});
