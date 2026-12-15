import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Roadmap, RoadmapItem, RoadmapProgressView } from '@lms/types';
import { progressLabels } from '../learner/roadmap-learner-provider';
import { RoadmapGraph } from './roadmap-graph';

const statuses = ['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED'] as const;

function renderStatuses() {
  const placements = statuses.map((status, index) => ({
    id: `placement-${status.toLowerCase()}`,
    itemId: `item-${status.toLowerCase()}`,
    groupId: 'stage',
    order: index,
    importance: 'REQUIRED' as const,
    context: '',
  }));
  const roadmap = {
    id: 'roadmap.status-test',
    slug: 'status-test',
    title: 'Status test',
    kind: 'SKILL_BASED',
    status: 'PREVIEW',
    groups: [{ id: 'stage', title: 'Stage', order: 0 }],
    branches: [],
    placements,
    relations: [],
  } as unknown as Roadmap;
  const items = placements.map((placement) => ({ id: placement.itemId, title: placement.itemId })) as RoadmapItem[];
  const progress = {
    roadmapId: roadmap.id,
    revision: 1,
    statuses: Object.fromEntries(placements.map((placement, index) => [placement.itemId, statuses[index]])),
    cursorItemId: placements[0].itemId,
    choices: {},
    skippedPlacementIds: [],
    notes: {},
    evidenceType: 'SELF_REPORTED',
    affectsMastery: false,
  } as RoadmapProgressView;

  return renderToStaticMarkup(
    <RoadmapGraph
      roadmap={roadmap}
      items={items}
      activeItem={null}
      choices={{}}
      progress={progress}
      statusLabels={progressLabels}
      onOpen={() => {}}
    />,
  );
}

describe('public roadmap graph statuses', () => {
  it('renders REVIEWED separately from COMPLETED using the shared status labels', () => {
    const html = renderStatuses();

    expect(html).toContain(`>${progressLabels.REVIEWED}</span>`);
    expect(html).toContain(`>${progressLabels.COMPLETED}</span>`);
    expect(html).toContain(`>${progressLabels.LEARNING}</span>`);
    expect(html).not.toContain('>Đã học</span>');
  });

  it('uses one dense sequence in graph visual order across groups and branches', () => {
    const placements = [
      { id: 'p-common', itemId: 'common', groupId: 'first', order: 0, importance: 'REQUIRED' as const, context: '' },
      { id: 'p-branch-b', itemId: 'branch-b', groupId: 'first', order: 1, importance: 'REQUIRED' as const, context: '', branchId: 'branch-b' },
      { id: 'p-branch-a', itemId: 'branch-a', groupId: 'first', order: 3, importance: 'REQUIRED' as const, context: '', branchId: 'branch-a' },
      { id: 'p-branch-a-next', itemId: 'branch-a-next', groupId: 'first', order: 3, importance: 'REQUIRED' as const, context: '', branchId: 'branch-a' },
      { id: 'p-later', itemId: 'later', groupId: 'later', order: 0, importance: 'REQUIRED' as const, context: '' },
    ];
    const roadmap = {
      id: 'roadmap.sequence-test',
      slug: 'sequence-test',
      title: 'Sequence test',
      kind: 'SKILL_BASED',
      status: 'PREVIEW',
      groups: [
        { id: 'later', title: 'Later', order: 8 },
        { id: 'first', title: 'First', order: 2 },
      ],
      branches: [
        { id: 'branch-a', title: 'Branch A', scope: { inScope: [] } },
        { id: 'branch-b', title: 'Branch B', scope: { inScope: [] } },
      ],
      placements,
      relations: [],
    } as unknown as Roadmap;
    const items = placements.map(placement => ({ id: placement.itemId, title: placement.itemId })) as RoadmapItem[];
    const html = renderToStaticMarkup(
      <RoadmapGraph roadmap={roadmap} items={items} activeItem={null} choices={{}} onOpen={() => {}} />,
    );
    const ordinalFor = (placementId: string) => {
      const card = html.match(new RegExp(`<li\\b(?=[^>]*data-placement-id="${placementId}")[\\s\\S]*?<\\/li>`))?.[0];
      return card?.match(/#\d{2}/)?.[0];
    };

    expect(['p-common', 'p-branch-b', 'p-branch-a', 'p-branch-a-next', 'p-later'].map(ordinalFor)).toEqual([
      '#01', '#02', '#03', '#04', '#05',
    ]);
  });

  it('describes prerequisite relations as advisory and open to follow in any order', () => {
    const html = renderStatuses();

    expect(html).toContain('Nền tảng nên học trước');
    expect(html).not.toContain('Tiên quyết (bắt buộc)');
    expect(html).not.toContain('hoàn thành trước');
    expect(html).not.toContain('mở khóa');
  });

  it('does not render an unsupported availability label for informational topics', () => {
    const placements = [{ id: 'p-info', itemId: 'item-info', groupId: 'stage', order: 0, importance: 'OPTIONAL' as const, context: '' }];
    const roadmap = { id: 'roadmap.info', slug: 'info', title: 'Info', kind: 'SKILL_BASED', status: 'PREVIEW',
      groups: [{ id: 'stage', title: 'Stage', order: 0 }], branches: [], placements, relations: [] } as unknown as Roadmap;
    const html = renderToStaticMarkup(<RoadmapGraph roadmap={roadmap} items={[{ id: 'item-info', title: 'Info topic' } as RoadmapItem]}
      activeItem={null} choices={{}} onOpen={() => {}} informationalItemIds={new Set(['item-info'])} />);

    expect(html).toContain('Info topic');
    expect(html).not.toContain('Chưa được hỗ trợ');
  });
});
