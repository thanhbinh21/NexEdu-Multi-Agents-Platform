import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapAdminState, RoadmapDataset } from '@lms/types';
import { createDraftItem, createDraftRoadmap } from './roadmap-editor-helpers';
import { RoadmapJsonEditor } from './roadmap-json-editor';

const searchState = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(searchState.query),
}));

const item = createDraftItem('item-typescript', 'editor-admin');
item.title = 'TypeScript Essentials';
const roadmap = createDraftRoadmap('roadmap-backend');
roadmap.title = 'Backend Developer';
roadmap.kind = 'ROLE_BASED';
roadmap.placements.push({
  id: 'placement-typescript',
  itemId: item.id,
  groupId: 'backend-foundations',
  order: 1,
  importance: 'REQUIRED',
  context: 'Foundation for backend development.',
});

const initial: RoadmapAdminState = {
  status: 'DRAFT',
  revision: 1,
  reviewedBy: null,
  reviewNote: null,
  editedBy: [],
  dataset: {
    id: 'nexedu-roadmaps',
    roadmaps: [roadmap],
    items: [item],
    sources: [],
    resources: [],
    itemResourceMappings: [],
  } as RoadmapDataset,
};

describe('RoadmapJsonEditor', () => {
  it('opens the structured form as the primary editor', () => {
    searchState.query = '';
    const html = renderToStaticMarkup(<RoadmapJsonEditor initial={initial} actorId="editor-admin" />);

    expect(html).toContain('Biểu mẫu biên tập');
    expect(html).toContain('Thông tin lộ trình');
    expect(html).not.toContain('id="roadmap-json-textarea"');
  });

  it('opens a matching Item in the form so its optional learning sections are reachable', () => {
    searchState.query = `q=${item.id}`;
    const html = renderToStaticMarkup(<RoadmapJsonEditor initial={initial} actorId="editor-admin" />);

    expect(html).toContain('Thông tin kiến thức');
    expect(html).toContain('Thêm ví dụ');
    expect(html).toContain('Thêm bài thực hành');
    expect(html).toContain('Thêm câu hỏi ôn tập');
    expect(html).toContain('Cần sửa');
    expect(html).not.toContain('id="roadmap-json-textarea"');
  });
});
