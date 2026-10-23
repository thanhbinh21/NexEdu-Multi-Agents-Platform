import { describe, expect, it } from 'vitest';
import type { Roadmap } from '@lms/types';
import { orderedRoadmapPlacements } from './roadmap-placement-order';

describe('roadmap placement order', () => {
  it('follows group and branch display order, preserving source order for equal positions', () => {
    const roadmap = {
      groups: [
        { id: 'later', title: 'Later', order: 9 },
        { id: 'first', title: 'First', order: 2 },
      ],
      branches: [
        { id: 'branch-b', title: 'Branch B' },
        { id: 'branch-a', title: 'Branch A' },
      ],
      placements: [
        { id: 'a-first', itemId: 'a1', groupId: 'first', order: 4, importance: 'REQUIRED', context: '', branchId: 'branch-a' },
        { id: 'common', itemId: 'common', groupId: 'first', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'b', itemId: 'b', groupId: 'first', order: 1, importance: 'REQUIRED', context: '', branchId: 'branch-b' },
        { id: 'a-second', itemId: 'a2', groupId: 'first', order: 4, importance: 'REQUIRED', context: '', branchId: 'branch-a' },
        { id: 'later-common', itemId: 'later', groupId: 'later', order: 0, importance: 'REQUIRED', context: '' },
      ],
    } as unknown as Roadmap;

    expect(orderedRoadmapPlacements(roadmap).map(placement => placement.id)).toEqual([
      'common', 'b', 'a-first', 'a-second', 'later-common',
    ]);
  });
});
