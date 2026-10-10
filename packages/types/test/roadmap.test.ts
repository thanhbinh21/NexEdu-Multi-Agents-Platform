import { describe, expect, it } from 'vitest';
import { validateRoadmapDataset, roadmapNextItem, type RoadmapDataset } from '../src/roadmap.js';

const content = { scope: 'Read and reason about bounded HTTP exchanges.', inScope: ['Requests and responses'], outOfScope: ['HTTP server implementation'], outcomes: ['Explain an exchange'], coreIdeas: [{ id: 'exchange', title: 'Exchange', explanation: 'A client sends a request and a server returns a status and representation.', examples: [{ title: 'Read a response', explanation: 'GET /items returns 200 and a representation.' }], sourceIds: ['http-docs'] }], reviewQuestions: [], sourceIds: ['http-docs'], granularityRationale: 'One reusable topic.', reviewQuestionRationale: 'Read the worked example.' };
function fixture(): RoadmapDataset {
  return { schemaVersion: 1, id: 'test-roadmaps', sources: [{ id: 'http-docs', title: 'HTTP overview', organization: 'Mozilla', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', version: 'Living docs', accessedAt: '2026-10-10', useBasis: 'Reference; no copied prose', type: 'DOCUMENTATION', language: 'en' }], resources: [{ id: 'http-free', tier: 'FREE', sourceId: 'http-docs', supports: 'Read an HTTP exchange' }], items: ['http', 'api', 'java'].map(id => ({ id, title: id, summary: 'Bounded teaching topic', content, resourceIds: ['http-free'] })), roadmaps: [{ id: 'backend', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend', description: 'Build service foundations.', groups: [{ id: 'foundation', title: 'Foundations', order: 0 }], alternatives: [], branches: [], placements: ['http', 'api'].map((itemId, order) => ({ itemId, groupId: 'foundation', order, importance: 'REQUIRED', context: 'Shared foundation' })), relations: [{ id: 'http-api', type: 'PREREQUISITE', fromItemId: 'http', toItemId: 'api', reason: 'An API builds on exchanges' }] }, { id: 'java-roadmap', slug: 'java', kind: 'SKILL_BASED', title: 'Java', description: 'Learn Java directly.', groups: [{ id: 'foundation', title: 'Foundations', order: 0 }], alternatives: [], branches: [], placements: [{ itemId: 'java', groupId: 'foundation', order: 0, importance: 'REQUIRED', context: 'Language foundation' }, { itemId: 'http', groupId: 'foundation', order: 1, importance: 'RECOMMENDED', context: 'Service context' }], relations: [] }] };
}
describe('roadmap canonical contracts', () => {
  it('accepts role and direct skill discovery reusing one canonical body', () => { expect(validateRoadmapDataset(fixture())).toEqual([]); });
  it('rejects duplicated identity, missing targets and duplicate placements', () => {
    const d = fixture(); d.items.push(d.items[0]); d.roadmaps[0].placements.push({ ...d.roadmaps[0].placements[0], itemId: 'unknown' }); d.roadmaps[0].placements.push(d.roadmaps[0].placements[0]);
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/duplicate/i); expect(validateRoadmapDataset(d).join(' ')).toMatch(/unknown/i);
  });
  it('rejects prerequisite cycles and invalid relation endpoints', () => {
    const d = fixture(); d.roadmaps[0].relations.push({ id: 'cycle', type: 'PREREQUISITE', fromItemId: 'api', toItemId: 'http', reason: 'Invalid cycle' });
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/cycle/i);
  });
  it('rejects unsafe source links, malformed content and unbound alternatives', () => {
    const d = fixture(); d.sources[0].url = 'javascript:alert(1)'; d.items[0].content = null as never; d.roadmaps[0].placements[0].alternativeGroup = 'unknown';
    expect(validateRoadmapDataset(d).length).toBeGreaterThan(0);
  });
  it('returns validation errors for malformed nested input without throwing', () => {
    const d = fixture(); d.roadmaps[0].groups = [null] as never;
    expect(() => validateRoadmapDataset(d)).not.toThrow(); expect(validateRoadmapDataset(d).length).toBeGreaterThan(0);
  });
  it('suggests only the chosen branch and skips completed items without claiming mastery', () => {
    const d = fixture(); const r = d.roadmaps[0];
    r.alternatives = [{ id: 'language', title: 'Language', required: true }]; r.branches = [{ id: 'java', title: 'Java track', alternativeGroup: 'language' }];
    r.placements.push({ itemId: 'java', groupId: 'foundation', order: 2, importance: 'REQUIRED', alternativeGroup: 'language', branchId: 'java', context: 'Java track' });
    expect(roadmapNextItem(r, { http: 'COMPLETED' }, {})).toBe('api');
    expect(roadmapNextItem(r, { http: 'COMPLETED', api: 'COMPLETED' }, {})).toBeNull();
    expect(roadmapNextItem(r, { http: 'COMPLETED', api: 'COMPLETED' }, { language: 'java' })).toBe('java');
  });
  it('prefers unmet prerequisites over reverse display order without gating content access', () => {
    const r = fixture().roadmaps[0]; r.placements[0].order = 2;
    expect(roadmapNextItem(r, {}, {})).toBe('http');
  });
  it('rejects uncited bodies and unrelated free-resource attribution', () => {
    const d = fixture(); d.items[0].content = { ...d.items[0].content, sourceIds: [] };
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/citation/i);
  });
  it('requires at least two distinct alternative choices and stops at an unresolved required choice', () => {
    const d = fixture(), r = d.roadmaps[0];
    r.alternatives = [{ id: 'language', title: 'Language', required: true }];
    r.placements[0].alternativeGroup = 'language'; r.placements[1].alternativeGroup = 'language';
    r.placements.push({ itemId: 'java', groupId: 'foundation', order: 2, importance: 'REQUIRED', context: 'Later content' });
    expect(roadmapNextItem(r, {}, {})).toBeNull();
    r.placements[1].alternativeGroup = undefined;
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/two.*choice/i);
  });
  it('resumes the saved eligible item and advances after it is completed', () => {
    const r = fixture().roadmaps[1];
    expect(roadmapNextItem(r, {}, {}, 'http')).toBe('http');
    expect(roadmapNextItem(r, { http: 'COMPLETED' }, {}, 'http')).toBe('java');
  });
  it('rejects optional required backgrounds, cross-choice prerequisites and empty branches', () => {
    const d = fixture(), r = d.roadmaps[0];
    r.placements[0].importance = 'OPTIONAL';
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/contradictory/i);
    r.placements[0].importance = 'RECOMMENDED';
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/contradictory/i);
    r.placements[0].importance = 'REQUIRED';
    r.alternatives = [{ id: 'language', title: 'Language', required: true }];
    r.placements.forEach(p => { p.alternativeGroup = 'language'; });
    r.branches = [{ id: 'empty', title: 'Empty track', alternativeGroup: 'language' }];
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/contradictory/i);
    expect(validateRoadmapDataset(d).join(' ')).toMatch(/branch needs/i);
  });
});
