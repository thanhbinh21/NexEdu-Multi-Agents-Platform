import { describe, expect, it } from 'vitest';
import {
  personalPlacementId,
  personalRoadmapNextPlacement,
  personalRoadmapProgressSummary,
  personalRoadmapWarnings,
  validatePersonalRoadmapDocument,
  type PersonalRoadmapDocument,
} from '../src/personal-roadmap.js';

const blank: PersonalRoadmapDocument = {
  planNote: '',
  groups: [{ id: 'group-root', title: 'Unsorted', order: 0 }],
  placements: [],
  relations: [],
  branches: [],
  choiceSets: [],
  privateItems: [],
};

describe('personal roadmap shared contract', () => {
  it('explains inactive prerequisites and unavailable manual cursor without selecting a replacement', () => {
    const doc: PersonalRoadmapDocument = { ...blank,
      placements: [
        { id: 'canonical.core', ref: { kind: 'CANONICAL', itemId: 'core' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '', choiceMembership: { choiceSetId: 'route', candidateId: 'candidate' } },
        { id: 'canonical.advanced', ref: { kind: 'CANONICAL', itemId: 'advanced' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '', origin: { roadmapId: 'roadmap.source', placementId: 'placement.source', prerequisites: [{ itemId: 'core', reason: 'Foundation' }] } },
      ], choiceSets: [{ id: 'route', title: 'Route', required: true, candidates: [{ id: 'candidate', kind: 'ITEM', placementId: 'canonical.core' }] }],
    };
    const progress = { selectedChoices: {}, skippedPlacementIds: [], cursorPlacementId: 'canonical.advanced' };
    expect(personalRoadmapWarnings(doc, progress).map(w => w.reason)).toContain('INACTIVE_PREREQUISITE');
    const resolutions = [{ itemId: 'advanced', state: 'UNAVAILABLE' as const }];
    expect(personalRoadmapNextPlacement(doc, progress, resolutions)).toBe('canonical.advanced');
    expect(personalRoadmapWarnings(doc, progress, resolutions).map(w => w.reason)).toContain('CURSOR_UNAVAILABLE');
  });
  it.each([50, 200])('validates %i unique development placements and summarizes without truncation', size => {
    const doc: PersonalRoadmapDocument = { ...blank, placements: Array.from({ length: size }, (_, index) => ({ id: `canonical.fixture-${index}`, ref: { kind: 'CANONICAL' as const, itemId: `fixture-${index}` }, groupId: 'group-root', order: index, importance: 'REQUIRED' as const, context: '' })) };
    expect(validatePersonalRoadmapDocument(doc).errors).toEqual([]);
    const progress = { selectedChoices: {}, skippedPlacementIds: [], statuses: Object.fromEntries(doc.placements.map(p => [p.id, 'COMPLETED' as const])) };
    expect(personalRoadmapProgressSummary(doc, progress)).toMatchObject({ requiredTotal: size, requiredCompleted: size, percent: 100 });
  });
  it('rejects forged provenance, empty branch routes, wrong choice ownership and malformed memberships', () => {
    const doc: PersonalRoadmapDocument = { ...blank, placements: [{ id: 'canonical.aa', ref: { kind: 'CANONICAL', itemId: 'aa' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '', origin: { roadmapId: 'roadmap.a', placementId: 'placement.a', prerequisites: [] } }] };
    expect(validatePersonalRoadmapDocument(doc).errors).toEqual([]);
    expect(validatePersonalRoadmapDocument({ ...doc, placements: [{ ...doc.placements[0], origin: { ...doc.placements[0].origin, content: 'forged' } }] }).errors.length).toBeGreaterThan(0);
    expect(validatePersonalRoadmapDocument({ ...doc, placements: [{ ...doc.placements[0], choiceMembership: 'wrong' }] }).errors.length).toBeGreaterThan(0);
    const choices = { ...doc, branches: [{ id: 'branch', title: 'B', choiceSetId: 'c' }], choiceSets: [{ id: 'c', title: 'C', required: true, candidates: [{ id: 'candidate', kind: 'BRANCH', branchId: 'branch' }] }] };
    expect(validatePersonalRoadmapDocument(choices).errors.map(e => e.reason)).toContain('NO_CANDIDATE_ROUTE');
    expect(validatePersonalRoadmapDocument({ ...doc, legacyImport: { kind: 'FAKE', sourceId: 's', sourceFingerprint: 'hash', rows: [] } }).errors.length).toBeGreaterThan(0);
  });
  it('accepts source-verified historical route grammar and rejects private network links and unbounded definitions', () => {
    const id = '01000000-0000-4000-8000-000000000001';
    const item = { id, title: 'History', description: '', link: { kind: 'HISTORICAL', path: `/dashboard/knowledge-paths/${id}?unit=node.html` } };
    expect(validatePersonalRoadmapDocument({ ...blank, privateItems: [item] }).errors).toEqual([]);
    for (const url of ['https://[::ffff:127.0.0.1]/', 'https://[::ffff:7f00:1]/', 'https://[::ffff:c0a8:1]/', 'https://[::7f00:1]/', 'https://[fc00::1]/', 'https://[fe80::1]/', 'https://127.1/', 'https://user:pass@example.com/']) {
      expect(validatePersonalRoadmapDocument({ ...blank, privateItems: [{ ...item, link: { kind: 'EXTERNAL', url } }] }).errors.length).toBeGreaterThan(0);
    }
    expect(validatePersonalRoadmapDocument({ ...blank, privateItems: Array.from({ length: 501 }, () => item) }).errors.map(e => e.reason)).toContain('LIMIT_EXCEEDED');
  });
  it('uses disjoint stable placement namespaces and validates blank plans', () => {
    expect(personalPlacementId({ kind: 'CANONICAL', itemId: 'web.html' })).toBe('canonical.web.html');
    expect(personalPlacementId({ kind: 'PRIVATE', privateItemId: '4e96f590-25ea-4ddc-b901-9fcbd78382c1' }))
      .toBe('private.4e96f590-25ea-4ddc-b901-9fcbd78382c1');
    expect(validatePersonalRoadmapDocument(blank).errors).toEqual([]);
    expect(personalRoadmapProgressSummary(blank, { selectedChoices: {}, skippedPlacementIds: [] }).percent).toBeNull();
  });

  it('rejects malformed IDs, duplicate refs, unknown keys and prototype-polluting maps', () => {
    const invalid = {
      ...blank,
      extra: true,
      placements: [
        { id: 'wrong', ref: { kind: 'CANONICAL', itemId: 'aa' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'canonical.aa', ref: { kind: 'CANONICAL', itemId: 'aa' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '' },
      ],
    };
    expect(validatePersonalRoadmapDocument(invalid).errors.map((error) => error.reason)).toEqual(
      expect.arrayContaining(['UNKNOWN_FIELD', 'PLACEMENT_ID_MISMATCH', 'DUPLICATE_ITEM_REF']),
    );
    const polluted = { ...blank } as Record<string, unknown>;
    Object.defineProperty(polluted, '__proto__', { value: { polluted: true }, enumerable: true });
    expect(validatePersonalRoadmapDocument(polluted).errors.map((error) => error.reason)).toContain('UNKNOWN_FIELD');
    expect(() => personalPlacementId({ kind: 'CANONICAL', itemId: '../x' })).toThrow();
  });

  it('validates dangling structure and reports reverse local ordering as a warning', () => {
    const doc: PersonalRoadmapDocument = {
      ...blank,
      placements: [
        { id: 'canonical.b', ref: { kind: 'CANONICAL', itemId: 'b' }, groupId: 'missing', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'canonical.a', ref: { kind: 'CANONICAL', itemId: 'a' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '' },
      ],
      relations: [{ id: 'edge', fromPlacementId: 'canonical.a', toPlacementId: 'canonical.b', type: 'PREREQUISITE', reason: 'A before B' }],
    };
    const result = validatePersonalRoadmapDocument(doc);
    expect(result.errors.map((error) => error.reason)).toContain('UNKNOWN_GROUP');
    expect(result.warnings.map((warning) => warning.reason)).toContain('RELATION_REVERSES_ORDER');
  });

  it('keeps skipped items incomplete and unresolved required choices percentage null', () => {
    const doc: PersonalRoadmapDocument = {
      ...blank,
      placements: [
        { id: 'canonical.core', ref: { kind: 'CANONICAL', itemId: 'core' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'canonical.java', ref: { kind: 'CANONICAL', itemId: 'java' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '', choiceMembership: { choiceSetId: 'language', candidateId: 'java-candidate' } },
      ],
      choiceSets: [{ id: 'language', title: 'Language', required: true, candidates: [{ id: 'java-candidate', kind: 'ITEM', placementId: 'canonical.java' }] }],
    };
    const summary = personalRoadmapProgressSummary(doc, {
      statuses: { 'canonical.core': 'COMPLETED', 'canonical.java': 'COMPLETED' }, selectedChoices: {}, skippedPlacementIds: ['canonical.core'],
    });
    expect(summary).toMatchObject({ requiredTotal: 1, requiredCompleted: 1, skippedRequired: 1, percent: null });
    expect(validatePersonalRoadmapDocument(doc).errors).toEqual([]);
  });

  it('respects placement keyed shared progress and skips unavailable items without changing the denominator', () => {
    const doc: PersonalRoadmapDocument = {
      ...blank,
      placements: [
        { id: 'canonical.first', ref: { kind: 'CANONICAL', itemId: 'first' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'canonical.second', ref: { kind: 'CANONICAL', itemId: 'second' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '' },
      ],
    };
    const resolutions = [{ itemId: 'first', state: 'UNAVAILABLE' as const }];
    expect(personalRoadmapNextPlacement(doc, { statuses: { 'canonical.first': 'NOT_STARTED' }, selectedChoices: {}, skippedPlacementIds: [] }, resolutions)).toBe('canonical.second');
    expect(personalRoadmapProgressSummary(doc, { statuses: { 'canonical.second': 'COMPLETED' }, selectedChoices: {}, skippedPlacementIds: [] }, resolutions))
      .toMatchObject({ requiredTotal: 2, requiredCompleted: 1, unavailableRequired: 1, percent: 50 });
  });

  it('rejects ordering cycles while preserving arbitrary user order', () => {
    const doc: PersonalRoadmapDocument = {
      ...blank,
      placements: [
        { id: 'canonical.first', ref: { kind: 'CANONICAL', itemId: 'first' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'canonical.second', ref: { kind: 'CANONICAL', itemId: 'second' }, groupId: 'group-root', order: 1, importance: 'REQUIRED', context: '' },
      ],
      relations: [
        { id: 'edge-a', fromPlacementId: 'canonical.first', toPlacementId: 'canonical.second', type: 'PREREQUISITE', reason: 'first to second' },
        { id: 'edge-b', fromPlacementId: 'canonical.second', toPlacementId: 'canonical.first', type: 'RECOMMENDED_BEFORE', reason: 'second to first' },
      ],
    };
    expect(validatePersonalRoadmapDocument(doc).errors.map((error) => error.reason)).toContain('RELATION_CYCLE');
  });
});
