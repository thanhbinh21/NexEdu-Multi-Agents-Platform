import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getRoadmapCatalog } = vi.hoisted(() => ({ getRoadmapCatalog: vi.fn() }));
vi.mock('@/app/actions/roadmap', () => ({ getRoadmapCatalog }));

import { PersonalRoadmapEditor } from '@/components/roadmap/personal/editor/personal-roadmap-editor';
import { PersonalRoadmapLearning } from '@/components/roadmap/personal/learning/personal-roadmap-learning';
import PersonalRoadmapPage from './page';

describe('personal roadmap route mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRoadmapCatalog.mockResolvedValue({ success: false });
  });

  it('keeps the reader as the default route', async () => {
    const element = await PersonalRoadmapPage({
      params: Promise.resolve({ id: 'plan-1' }),
      searchParams: Promise.resolve({ tab: 'questions' }),
    });

    expect(element.type).toBe(PersonalRoadmapLearning);
  });

  it('opens the editor only when edit=1 is explicit', async () => {
    const element = await PersonalRoadmapPage({
      params: Promise.resolve({ id: 'plan-1' }),
      searchParams: Promise.resolve({ edit: '1' }),
    });

    expect(element.type).toBe(PersonalRoadmapEditor);
  });
});
