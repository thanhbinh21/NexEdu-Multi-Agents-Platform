import { describe, expect, it } from 'vitest';
import type { ResolvedCompanionContext, RoadmapCatalogSnapshot } from '@lms/types';
import { contextProviderDisclosure, searchPublicContextOptions } from './companion-context-picker';

const publicCatalog = {
  dataset: {
    items: [{ id: 'topic.sql', title: 'SQL joins', aliases: [], tags: [], summary: '', content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } }],
    roadmaps: [{ id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: '', kind: 'SKILL_BASED', status: 'SUPPORTED',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], branches: [], choiceSets: [], relations: [], placements: [] }],
  },
} as unknown as RoadmapCatalogSnapshot;

const context = {
  ref: { kind: 'MY_ROADMAP', id: 'roadmap.private' },
  title: 'My private roadmap',
  scope: 'Personal roadmap with 8 canonical placements; private content is omitted.',
  freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 4 },
  readable: true,
  providerDisposition: 'LOCAL_ONLY',
  omittedFields: [],
  sourceSummary: [{ id: 'roadmap.private', kind: 'ROADMAP', locator: 'owner roadmap structure' }],
} as const;

describe('selected context provider disclosure', () => {
  it('keeps the disclosure accurate when current provider scope is not exposed to the UI', () => {
    const facts = {
      schemaVersion: 1,
      approvalRef: 'po-unified-personalization-development-20261204',
      progressRevision: 8,
      total: 8,
      completed: 0,
      inProgress: 0,
      nextItemIds: ['canonical.data-modeling'],
    } as const;
    const selected = { ...context, learnerFacts: facts } as unknown as ResolvedCompanionContext;
    const localOnly = context as unknown as ResolvedCompanionContext;

    expect(contextProviderDisclosure(selected)).toBe('Nội dung riêng được giữ trong NexEdu; dữ liệu học chỉ được gửi nếu hồ sơ quyền AI của bạn cho phép.');
    expect(contextProviderDisclosure(localOnly)).toBe('Chỉ dùng trong NexEdu; chưa gửi tới AI.');
  });
});

describe('public context search', () => {
  it('offers matching public topics alongside roadmap results as selectable references', () => {
    const options = searchPublicContextOptions(publicCatalog, 'sql');

    expect(options.map(({ ref, label }) => [ref, label])).toContainEqual([{ kind: 'ITEM', id: 'topic.sql' }, 'ITEM']);
    expect(options.map(({ ref, label }) => [ref, label])).toContainEqual([{ kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }, 'SKILL_BASED']);
  });
});
