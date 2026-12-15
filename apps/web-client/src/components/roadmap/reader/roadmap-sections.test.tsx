import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Roadmap, RoadmapItem } from '@lms/types';
import { RoadmapSections } from './roadmap-sections';

describe('roadmap sections', () => {
  it('shows dense sequence numbers across ordered groups and sparse placement orders', () => {
    const roadmap = {
      id: 'roadmap.sequence-test',
      slug: 'sequence-test',
      title: 'Sequence test',
      kind: 'SKILL_BASED',
      status: 'PREVIEW',
      groups: [
        { id: 'later', title: 'Later', order: 8 },
        { id: 'earlier', title: 'Earlier', order: 2 },
      ],
      branches: [
        { id: 'branch-a', title: 'Branch A' },
        { id: 'branch-b', title: 'Branch B' },
      ],
      relations: [],
      placements: [
        { id: 'p1', itemId: 'a', groupId: 'earlier', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'p2', itemId: 'b', groupId: 'earlier', order: 1, importance: 'REQUIRED', context: '', branchId: 'branch-b' },
        { id: 'p3', itemId: 'c', groupId: 'earlier', order: 3, importance: 'REQUIRED', context: '', branchId: 'branch-a' },
        { id: 'p4', itemId: 'd', groupId: 'earlier', order: 3, importance: 'REQUIRED', context: '', branchId: 'branch-a' },
        { id: 'p5', itemId: 'e', groupId: 'later', order: 0, importance: 'REQUIRED', context: '' },
      ],
    } as unknown as Roadmap;
    const items = roadmap.placements.map(placement => ({ id: placement.itemId, title: placement.itemId })) as RoadmapItem[];
    const html = renderToStaticMarkup(
      <RoadmapSections roadmap={roadmap} items={items} itemHref={id => id} onOpen={() => {}} />,
    );

    expect([...html.matchAll(/data-placement-id="([^"]+)"/g)].map((match) => match[1])).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    for (const ordinal of ['#01', '#02', '#03', '#04', '#05']) expect(html).toContain(ordinal);
    expect(html).not.toContain('#11');
  });

  it('keeps informational topics readable without an unsupported availability label', () => {
    const roadmap = {
      id: 'roadmap.info-test', slug: 'info-test', title: 'Info test', kind: 'SKILL_BASED', status: 'PREVIEW',
      groups: [{ id: 'group', title: 'Group', order: 0 }], branches: [], relations: [],
      placements: [{ id: 'p-info', itemId: 'item.info', groupId: 'group', order: 0, importance: 'OPTIONAL', context: 'Reference topic' }],
    } as unknown as Roadmap;
    const html = renderToStaticMarkup(<RoadmapSections roadmap={roadmap} items={[{ id: 'item.info', title: 'Info topic' } as RoadmapItem]}
      itemHref={id => id} onOpen={() => {}} informationalItemIds={new Set(['item.info'])} />);

    expect(html).toContain('Info topic');
    expect(html).not.toContain('Chưa được NexEdu hỗ trợ');
  });
});
