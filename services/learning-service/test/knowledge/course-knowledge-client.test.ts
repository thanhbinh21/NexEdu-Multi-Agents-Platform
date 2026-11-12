import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { getKnowledgeGraphSnapshot } from '../../src/modules/roadmap-knowledge/clients/course-knowledge-client.js';

const source = { id: 'src.docs', title: 'Official docs', organization: 'Example', url: 'https://example.test/docs', version: 'current', accessedAt: '2026-10-09', useBasis: 'link-only' };
const snapshot = {
  graphRevision: 1,
  nodes: [{
    id: 'unit.sql', kind: 'UNIT', status: 'PUBLISHED', revision: 1, graphRevision: 1,
    title: 'SQL', summary: 'SQL foundations', domains: ['data'], technologies: [], language: 'en', competency: ['Query relational data'],
    sources: [source], relationships: [],
    content: {
      scope: 'SQL foundations', inScope: ['queries'], outOfScope: ['administration'], outcomes: ['Read queries'],
      granularityRationale: 'Coherent unit', reviewQuestionRationale: 'Core review', sourceIds: ['src.docs'],
      coreIdeas: [{ id: 'query', title: 'Query', explanation: 'Reads relational data.', sourceIds: ['src.docs'], examples: [{ title: 'Select', explanation: 'Read rows.' }] }],
      reviewQuestions: [{ id: 'q1', prompt: 'What reads rows?', answer: 'A query', explanation: 'Queries read data.', coreIdeaIds: ['query'] }],
    },
  }],
  relationships: [],
};

function response(data: unknown) {
  return { ok: true, status: 200, json: async () => ({ success: true, code: 200, data }) } as Response;
}

afterEach(() => vi.unstubAllGlobals());

describe('getKnowledgeGraphSnapshot', () => {
  it('accepts a complete canonical snapshot', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(snapshot)));
    await expect(getKnowledgeGraphSnapshot()).resolves.toMatchObject({ graphRevision: 1, nodes: [{ id: 'unit.sql' }] });
  });

  it('rejects malformed review-question content at the service boundary', async () => {
    const invalid = structuredClone(snapshot);
    (invalid.nodes[0]!.content.reviewQuestions[0] as any).explanation = '';
    vi.stubGlobal('fetch', vi.fn(async () => response(invalid)));
    await expect(getKnowledgeGraphSnapshot()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects malformed source provenance at the service boundary', async () => {
    const invalid = structuredClone(snapshot);
    (invalid.nodes[0]!.sources[0] as any).url = 'javascript:bad';
    vi.stubGlobal('fetch', vi.fn(async () => response(invalid)));
    await expect(getKnowledgeGraphSnapshot()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
