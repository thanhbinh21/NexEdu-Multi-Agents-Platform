import type { TaskPolicy } from '../../src/learning-operator/operator-task.service.js';

export const technicalPolicy = (actors: string[]): TaskPolicy => ({ enabled: true, allowApply: true,
  version: 'technical-fixture-v1', manifestVersion: 'fixture-v1', profileVersion: 'scripted-v1',
  manifestIds: ['roadmap.sql'], allowedActors: actors, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
  taskTtlMs: 86_400_000, workingTtlMs: 604_800_000, metadataTtlMs: 2_592_000_000,
  maxActiveMs: 120_000, maxCalls: 8, maxTools: 12, leaseMs: 30_000 });
export const fixtureCatalog: any = { dataset: { id: 'operator-technical-fixture', sources: [], resources: [], itemResourceMappings: [],
  items: [{ id: 'item.sql', title: 'SQL', aliases: [], tags: [], summary: 'Technical fixture SQL',
    provenance: { sourceIds: [] }, content: { scope: 'SQL basics', inScope: ['queries'], outOfScope: [], sourceIds: [], coreIdeas: [], outcomes: [{ id: 'outcome.sql', description: 'Read a query' }] } }],
  roadmaps: [{ id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: 'SQL basics', kind: 'SKILL_BASED', status: 'PREVIEW',
    scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: [], entryAssumptions: [], outcomes: [{ id: 'outcome.sql', description: 'Read a query' }] },
    groups: [{ id: 'group.sql', title: 'Core', order: 0 }], branches: [], choiceSets: [], relations: [],
    placements: [{ id: 'placement.sql', itemId: 'item.sql', groupId: 'group.sql', order: 0, importance: 'REQUIRED', context: '' }] }] } };
export const syntheticConsent = { accepted: true as const, termsVersion: 'fixture-terms-v1', profileVersion: 'scripted-v1' };
