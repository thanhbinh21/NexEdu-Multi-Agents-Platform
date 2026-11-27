import { describe, expect, it } from 'vitest';
import type { RoadmapDataset } from '@lms/types';
import {
  applyRoadmapConflictResolutions,
  computeRoadmapThreeWayMerge,
} from './roadmap-json-merge';

const baseDataset: RoadmapDataset = {
  id: 'nexedu-roadmaps',
  sources: [
    {
      id: 'src-1',
      title: 'MDN Docs',
      publisher: 'Mozilla',
      url: 'https://developer.mozilla.org',
      version: '1.0',
      accessedAt: '2026-01-01',
      useBasis: 'Official reference',
      language: 'en',
    },
  ],
  resources: [],
  itemResourceMappings: [],
  items: [
    {
      id: 'item-1',
      title: 'HTTP Basics',
      summary: 'Methods and status codes',
      content: { scope: 'HTTP/1.1', inScope: ['GET'], outOfScope: [], outcomes: [], coreIdeas: [], sourceIds: ['src-1'] },
      provenance: { derivation: 'NEXEDU_AUTHORED', topic: 'web', sourceIds: ['src-1'], accessedAt: '2026-01-01', sourceRevision: 'v1', editorId: 'admin-1' },
    },
    {
      id: 'item-2',
      title: 'REST APIs',
      summary: 'Resource modeling',
      content: { scope: 'REST', inScope: ['URI'], outOfScope: [], outcomes: [], coreIdeas: [], sourceIds: ['src-1'] },
      provenance: { derivation: 'NEXEDU_AUTHORED', topic: 'web', sourceIds: ['src-1'], accessedAt: '2026-01-01', sourceRevision: 'v1', editorId: 'admin-1' },
    },
  ],
  roadmaps: [],
};

describe('computeRoadmapThreeWayMerge', () => {
  it('auto-merges non-overlapping local and remote edits while isolating true conflicts', () => {
    const local = structuredClone(baseDataset);
    local.items[0]!.title = 'HTTP Basics (Edited Locally)';
    local.items[1]!.title = 'REST APIs (Local Title)';

    const remote = structuredClone(baseDataset);
    remote.sources[0]!.title = 'MDN Web Docs (Edited Remotely)';
    remote.items[1]!.title = 'REST APIs (Remote Title)';

    const merge = computeRoadmapThreeWayMerge(baseDataset, local, remote);
    expect(merge.autoKeptLocalCount).toBe(1);
    expect(merge.autoAdoptedRemoteCount).toBe(1);
    expect(merge.conflicts).toHaveLength(1);
    expect(merge.conflicts[0]?.recordKey).toBe('item-2');

    const resolvedLocal = applyRoadmapConflictResolutions(merge.merged, merge.conflicts, {
      'items:item-2': 'local',
    });
    expect(resolvedLocal.sources[0]?.title).toBe('MDN Web Docs (Edited Remotely)');
    expect(resolvedLocal.items.find((i) => i.id === 'item-1')?.title).toBe('HTTP Basics (Edited Locally)');
    expect(resolvedLocal.items.find((i) => i.id === 'item-2')?.title).toBe('REST APIs (Local Title)');
  });
});
