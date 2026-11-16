import { afterEach, describe, expect, it, vi } from 'vitest';
import { companionKnowledgeBundleSchema } from '@lms/types';
import { projectCompanionAnswer, retrieveCompanionKnowledge } from '../../src/learning-companion/companion-grounding.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../../src/learning-companion/course-roadmap.source.js';

vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({
  getPublicRoadmapCatalog: vi.fn(), getPublicRoadmapItem: vi.fn(),
}));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

const refId = 'f395a798-da34-4623-801c-6eca4166183c';
const roadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
const contextRef = { kind: 'MY_ROADMAP', id: roadmapId } as const;
const fingerprint = 'a'.repeat(64);

function bundle() {
  return companionKnowledgeBundleSchema.parse({ query: 'What is HTTP?', passages: [{
    refId, target: { kind: 'CONTEXT', ref: contextRef, fingerprint }, locator: 'my_roadmap.summary',
    text: 'Backend roadmap includes HTTP.', contentHash: 'b'.repeat(64), retrievedAt: '2026-10-31T00:00:00.000Z',
    access: 'PUBLIC', providerUseEligible: true,
  }], relatedResources: [], retrievalReason: 'MATCH' });
}

describe('Companion context grounding projection', () => {
  it.each(['GENERAL', 'GROUNDED'] as const)('filters unrelated resources inside a SQL item for a %s answer', async (evidence) => {
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '["APPROVED"]');
    const item: any = { id: 'item.sql', title: 'SQL', summary: 'SQL JOIN', aliases: [], tags: ['sql'],
      content: { sourceIds: ['source.sql'], scope: 'SQL JOIN', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [] } };
    const resources = ['SQL JOIN tutorial', 'GraphQL subscriptions', 'GraphQL authorization', 'GraphQL security'].map((title, i) => ({
      id: `resource.${i}`, sourceId: `source.${i}`, title, language: 'en', level: 'beginner', kind: 'TUTORIAL', access: 'FREE', reviewStatus: 'REVIEWED',
    }));
    const view: any = { item, sources: [{ id: 'source.sql', useBasis: 'APPROVED', url: 'https://example.com/sql' },
      ...resources.map((resource, i) => ({ id: resource.sourceId, useBasis: 'APPROVED', url: `https://example.com/resource/${i}` }))], resources,
      resourceMappings: resources.map(resource => ({ itemId: item.id, resourceId: resource.id, supports: 'SQL item learning', outcomeIds: [], status: 'REVIEWED' })) };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap.sql', slug: 'sql',
      title: 'SQL', status: 'SUPPORTED', kind: 'SKILL_BASED', description: 'SQL', scope: { audience: 'SQL', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ itemId: item.id }] }] } } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue(view);
    const bundle = await retrieveCompanionKnowledge('SQL JOIN', new AbortController().signal);
    expect(bundle.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
    const persistedBundle = companionKnowledgeBundleSchema.parse({ ...bundle, relatedResources: resources.slice(0, 3).map((resource, i) => ({
      itemId: item.id, resourceId: resource.id, title: resource.title, href: `https://example.com/resource/${i}`,
      kind: resource.kind, language: resource.language, level: resource.level, access: resource.access,
      reason: 'SQL item learning',
    })) });
    const answer = await projectCompanionAnswer({ groundingStatus: evidence, blocks: [{ text: 'SQL JOIN combines rows.', evidence,
      citationRefs: evidence === 'GROUNDED' ? [bundle.passages[0]!.refId] : [] }] }, persistedBundle, new AbortController().signal);
    expect(answer.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
    expect(answer.blocks[0]?.evidence).toBe(evidence);
    expect(answer.supportingSources).toHaveLength(evidence === 'GROUNDED' ? 1 : 0);

    const followupBundle = await retrieveCompanionKnowledge('Give another example.', new AbortController().signal, { relatedQuery: 'SQL JOIN' });
    const followupAnswer = await projectCompanionAnswer({ groundingStatus: 'GENERAL', blocks: [{ text: 'Here is another SQL JOIN example.',
      evidence: 'GENERAL', citationRefs: [] }] }, followupBundle, new AbortController().signal);
    expect(followupAnswer.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
  });
  it('keeps a verified personal roadmap context as its own source card', async () => {
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is in the roadmap.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, bundle(), new AbortController().signal, [{ ref: contextRef, fingerprint,
      source: { kind: 'MY_ROADMAP', sourceId: roadmapId, title: 'Backend Roadmap', href: `/my-roadmaps/${roadmapId}` } }]);

    expect(projected.groundingStatus).toBe('GROUNDED');
    expect(projected.supportingSources).toEqual([{ kind: 'MY_ROADMAP', sourceId: roadmapId, title: 'Backend Roadmap',
      href: `/my-roadmaps/${roadmapId}`, citationRefs: [refId] }]);
  });

  it('withholds a context citation when no current source projection matches', async () => {
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is in the roadmap.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, bundle(), new AbortController().signal);

    expect(projected.groundingStatus).toBe('SOURCE_UNAVAILABLE');
    expect(projected.supportingSources).toEqual([]);
    expect(projected.blocks[0]?.evidence).toBe('GENERAL');
  });

  it('projects a selected public Item context through its validated context source card', async () => {
    const itemId = 'skill.http';
    const itemRef = { kind: 'ITEM', id: itemId } as const;
    const itemBundle = companionKnowledgeBundleSchema.parse({ query: 'What is HTTP?', passages: [{
      refId, target: { kind: 'CONTEXT', ref: itemRef, fingerprint }, locator: 'item.summary',
      text: 'HTTP sends requests and receives responses.', contentHash: 'c'.repeat(64), retrievedAt: '2026-10-31T00:00:00.000Z',
      access: 'PUBLIC', providerUseEligible: true,
    }], relatedResources: [], retrievalReason: 'MATCH' });
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is a request-response protocol.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, itemBundle, new AbortController().signal, [{ ref: itemRef, fingerprint,
      source: { kind: 'ITEM', sourceId: itemId, title: 'HTTP', href: '/roadmaps/backend/items/skill.http' } }]);

    expect(projected.groundingStatus).toBe('GROUNDED');
    expect(projected.supportingSources).toEqual([{ kind: 'ITEM', sourceId: itemId, title: 'HTTP',
      href: '/roadmaps/backend/items/skill.http', citationRefs: [refId] }]);
  });
});
