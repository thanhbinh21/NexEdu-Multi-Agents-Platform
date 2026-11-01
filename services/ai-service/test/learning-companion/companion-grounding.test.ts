import { describe, expect, it } from 'vitest';
import { companionKnowledgeBundleSchema } from '@lms/types';
import { projectCompanionAnswer } from '../../src/learning-companion/companion-grounding.js';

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
