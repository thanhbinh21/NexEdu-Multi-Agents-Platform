import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import type { RoadmapCatalogSnapshot } from '@lms/types';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import LearningOperatorPage from './page';

vi.mock('@/app/actions/roadmap', () => ({ getRoadmapCatalog: vi.fn() }));

describe('Learning Operator unified workspace route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRoadmapCatalog).mockResolvedValue({ success: false, code: 503, message: 'Unavailable', data: null, trace_id: '' });
  });

  it('passes validated task recovery id and current catalog to the unified workspace', async () => {
    const page = await (LearningOperatorPage as unknown as (props: unknown) => Promise<ReactElement>)({
      searchParams: Promise.resolve({ task: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f', goal: 'ignored' }),
    });

    expect(page.props).toMatchObject({
      initialTaskId: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f',
      initialConversationId: undefined,
      catalog: null,
    });
    expect(getRoadmapCatalog).toHaveBeenCalledTimes(1);
  });

  it('drops malformed task ids and loads the catalog cleanly', async () => {
    const page = await (LearningOperatorPage as unknown as (props: unknown) => Promise<ReactElement>)({
      searchParams: Promise.resolve({ task: 'not-a-uuid' }),
    });

    expect(page.props).toMatchObject({
      initialTaskId: undefined,
      initialConversationId: undefined,
      catalog: null,
    });
    expect(getRoadmapCatalog).toHaveBeenCalledTimes(1);
  });

  it('passes catalog for conversation recovery and refuses ambiguous bindings before loading it', async () => {
    const conversation = 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f';
    const catalog: RoadmapCatalogSnapshot = {
      dataset: { id: 'runtime-catalog', items: [], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] },
    };
    vi.mocked(getRoadmapCatalog).mockResolvedValue({ success: true, code: 200, message: 'OK', data: catalog, trace_id: '' });

    const page = await LearningOperatorPage({ searchParams: Promise.resolve({ conversation }) });
    expect(page.props).toMatchObject({ initialConversationId: conversation, catalog });
    expect(getRoadmapCatalog).toHaveBeenCalledTimes(1);

    const ambiguous = await LearningOperatorPage({ searchParams: Promise.resolve({ task: conversation, conversation }) });
    expect(ambiguous.props.role).toBe('alert');
    expect(getRoadmapCatalog).toHaveBeenCalledTimes(1);
  });

  it('redirects clean context preselection to /ai while ignoring source text and passes validated preselect when workspace views stay open', async () => {
    const roadmapId = 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f';
    await expect(LearningOperatorPage({ searchParams: Promise.resolve({ contextKind: 'ITEM', id: 'item.runtime', roadmapId, text: 'private source' }) }))
      .rejects.toThrow('NEXT_REDIRECT');

    const page = await LearningOperatorPage({ searchParams: Promise.resolve({ view: 'tasks', contextKind: 'ITEM', id: 'item.runtime', roadmapId, text: 'private source' }) });
    expect(page.props.preselect).toEqual({ kind: 'ITEM', id: 'item.runtime', roadmapId });
    expect(page.props).not.toHaveProperty('text');
  });

  it('redirects clean public item links to /ai and preserves direct preselect when staying on a view', async () => {
    await expect(LearningOperatorPage({ searchParams: Promise.resolve({ contextKind: 'ITEM', id: 'item.runtime' }) }))
      .rejects.toThrow('NEXT_REDIRECT');

    const page = await LearningOperatorPage({ searchParams: Promise.resolve({ view: 'tasks', contextKind: 'ITEM', id: 'item.runtime' }) });
    expect(page.props.preselect).toEqual({ kind: 'ITEM', id: 'item.runtime' });
  });

  it('opens the existing Agent workspace without creating a task or a conversation', async () => {
    const page = await LearningOperatorPage({ searchParams: Promise.resolve({ view: 'tasks', goal: 'ignored' }) });
    expect(page.props).toMatchObject({ initialTaskId: undefined, initialConversationId: undefined, catalog: null });
  });
});
