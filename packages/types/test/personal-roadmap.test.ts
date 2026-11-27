import { describe, expect, it } from 'vitest';
import {
  normalizePersonalRoadmapTitle,
  personalRoadmapCloneProposalViewSchema,
  personalPlacementId,
  personalRoadmapNextPlacement,
  personalRoadmapProgressSummary,
  personalRoadmapWarnings,
  suggestPersonalRoadmapTitle,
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
  it('requires a matching native command receipt before a confirmed clone is verifiable', () => {
    const view = {
      proposalId: 'f229aa8a-56e8-4493-844c-ce4736133e56',
      status: 'CONFIRMED',
      expiresAt: '2026-11-02T12:00:00.000Z',
      originatingTurnId: 'f159aa8a-56e8-4493-844c-ce4736133e56',
      planId: '1682db3a-7e53-4b86-b55c-11706c35e9b6',
      receipt: { status: 'COMMITTED', ack: {
        planId: '1682db3a-7e53-4b86-b55c-11706c35e9b6', revision: 1,
        commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', replayed: false,
      } },
    };
    expect(personalRoadmapCloneProposalViewSchema.safeParse(view).success).toBe(true);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...view, receipt: { status: 'UNKNOWN' } }).success).toBe(true);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...view, receipt: { ...view.receipt, ack: { ...view.receipt.ack, planId: 'a7ddfa7a-4f95-4cc0-8b9b-3f06b7b20c9a' } } }).success).toBe(false);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...view, extra: 'internal' }).success).toBe(false);
  });

  it('accepts an owner-bound clone preview only while its source is current', () => {
    const ready = {
      proposalId: 'f229aa8a-56e8-4493-844c-ce4736133e56', status: 'READY', expiresAt: '2026-11-02T12:00:00.000Z',
      originatingTurnId: 'f159aa8a-56e8-4493-844c-ce4736133e56', sourceRoadmapId: 'roadmap.web', sourceFingerprint: 'a'.repeat(64),
      selectedChoices: {}, previewStatus: 'CURRENT', preview: { title: 'Web', document: blank, initialSelectedChoices: {}, previewHash: 'b'.repeat(64) },
    };
    expect(personalRoadmapCloneProposalViewSchema.safeParse(ready).success).toBe(true);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...ready, previewStatus: 'STALE' }).success).toBe(false);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...ready, previewStatus: 'STALE', preview: undefined }).success).toBe(true);
    expect(personalRoadmapCloneProposalViewSchema.safeParse({ ...ready, sourceFingerprint: undefined }).success).toBe(false);
  });

  it('validates bounded source-free skill provenance without requiring unsupported learning nodes', () => {
    const document = { ...blank, skillSources: [
      { id: 'skill.sql', label: 'SQL', support: 'FULL_ROADMAP', roadmapId: 'roadmap.sql', itemIds: ['sql', 'sql-transactions'] },
      { id: 'skill.unknown', label: 'Unsupported', support: 'UNSUPPORTED', itemIds: [] },
    ] };
    expect(validatePersonalRoadmapDocument(document).errors).toEqual([]);
    const leaking = { ...document, skillSources: [{ ...document.skillSources[0], sourceText: 'Private CV' }] };
    expect(validatePersonalRoadmapDocument(leaking).errors).toContainEqual({ path: 'skillSources[0]', reason: 'INVALID_SKILL_SOURCE' });
    const duplicate = { ...document, skillSources: [document.skillSources[0], document.skillSources[0]] };
    expect(validatePersonalRoadmapDocument(duplicate).errors.some(error => error.reason === 'INVALID_SKILL_SOURCE')).toBe(true);
  });
  it('accepts reordered sibling groups without requiring their storage array to change', () => {
    const doc: PersonalRoadmapDocument = { ...blank, groups: [
      { id: 'first', title: 'First', order: 1 },
      { id: 'second', title: 'Second', order: 0 },
    ] };
    expect(validatePersonalRoadmapDocument(doc).errors).toEqual([]);
    expect(validatePersonalRoadmapDocument({ ...doc, groups: doc.groups.map(group => ({ ...group, order: 0 })) }).errors.map(error => error.reason)).toContain('INVALID_SIBLING_ORDER');
  });

  it('suggests the next unfinished Item in the displayed group and nested group order', () => {
    const doc: PersonalRoadmapDocument = { ...blank, groups: [
      { id: 'last', title: 'Last', order: 1 },
      { id: 'first', title: 'First', order: 0 },
      { id: 'child', title: 'Child', parentId: 'first', order: 0 },
    ], placements: ['last', 'child', 'first'].map((groupId, order) => ({
      id: `canonical.${groupId}`, ref: { kind: 'CANONICAL' as const, itemId: groupId }, groupId, order, importance: 'REQUIRED', context: '',
    })) };
    const progress = { selectedChoices: {}, skippedPlacementIds: [], statuses: {} };
    expect(personalRoadmapNextPlacement(doc, progress)).toBe('canonical.first');
    expect(personalRoadmapNextPlacement(doc, { ...progress, statuses: { 'canonical.first': 'COMPLETED' } })).toBe('canonical.child');
    expect(personalRoadmapNextPlacement(doc, { ...progress, cursorPlacementId: 'canonical.last' })).toBe('canonical.last');
  });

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
  it('uses current prerequisite advice when available while preserving the retained origin snapshot', () => {
    const doc: PersonalRoadmapDocument = { ...blank, placements: [
      { id: 'canonical.advanced', ref: { kind: 'CANONICAL', itemId: 'advanced' }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '',
        origin: { roadmapId: 'roadmap.source', placementId: 'placement.advanced', prerequisites: [{ itemId: 'old-base', reason: 'Historical foundation' }] } },
    ] };
    const warnings = personalRoadmapWarnings(doc, { selectedChoices: {}, skippedPlacementIds: [] }, [], { 'canonical.advanced': ['current-base'] });

    expect(warnings).toContainEqual({ reason: 'MISSING_PREREQUISITE', placementId: 'canonical.advanced', relatedId: 'current-base' });
    expect(warnings).not.toContainEqual({ reason: 'MISSING_PREREQUISITE', placementId: 'canonical.advanced', relatedId: 'old-base' });
    expect(doc.placements[0].origin?.prerequisites).toEqual([{ itemId: 'old-base', reason: 'Historical foundation' }]);
    expect(doc.relations).toEqual([]);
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
  it('keeps the grammar of immutable historical references and rejects private network links and excessive active definitions', () => {
    const id = '01000000-0000-4000-8000-000000000001';
    const item = { id, title: 'History', description: '' };
    const retiredLink = { kind: 'HISTORICAL', path: `/dashboard/knowledge-paths/${id}?unit=node.html` };
    expect(validatePersonalRoadmapDocument({ ...blank, privateItems: [{ ...item, link: retiredLink }] }).errors).toEqual([]);
    const forgedLink = { ...retiredLink, path: '//example.com' };
    expect(validatePersonalRoadmapDocument({ ...blank, privateItems: [{ ...item, link: forgedLink }] }).errors)
      .toContainEqual({ path: 'privateItems[0].link', reason: 'UNSAFE_LINK' });
    for (const url of ['https://[::ffff:127.0.0.1]/', 'https://[::ffff:7f00:1]/', 'https://[::ffff:c0a8:1]/', 'https://[::7f00:1]/', 'https://[fc00::1]/', 'https://[fe80::1]/', 'https://127.1/', 'https://user:pass@example.com/']) {
      expect(validatePersonalRoadmapDocument({ ...blank, privateItems: [{ ...item, link: { kind: 'EXTERNAL', url } }] }).errors.length).toBeGreaterThan(0);
    }
    const activeItems = Array.from({ length: 501 }, (_, index) => ({ ...item,
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, title: `Active ${index + 1}` }));
    const placements = activeItems.map((active, order) => ({ id: `private.${active.id}`, ref: { kind: 'PRIVATE' as const, privateItemId: active.id },
      groupId: 'group-root', order, importance: 'REQUIRED' as const, context: '' }));
    const activeLimit = validatePersonalRoadmapDocument({ ...blank, privateItems: activeItems, placements });
    expect(activeLimit.errors).toContainEqual({ path: 'placements', reason: 'LIMIT_EXCEEDED' });
    expect(activeLimit.errors).toContainEqual({ path: 'privateItems', reason: 'LIMIT_EXCEEDED' });
  });
  it('keeps unreferenced private definitions as history without charging them to the active limit', () => {
    const retained = Array.from({ length: 501 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      title: `Retained ${index + 1}`,
      description: 'Historical private data',
    }));

    expect(validatePersonalRoadmapDocument({ ...blank, privateItems: retained }).errors).toEqual([]);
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

  it('keeps unsupported private skills informational and outside learning progress', () => {
    const privateItemId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const placementId = `private.${privateItemId}`;
    const document: PersonalRoadmapDocument = { ...blank,
      privateItems: [{ id: privateItemId, title: 'Kubernetes hardening', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: placementId, ref: { kind: 'PRIVATE', privateItemId }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' }],
    };

    expect(validatePersonalRoadmapDocument(document).errors).toEqual([]);
    expect(personalRoadmapProgressSummary(document, { selectedChoices: {}, skippedPlacementIds: [], statuses: { [placementId]: 'COMPLETED' } }))
      .toMatchObject({ requiredTotal: 0, requiredCompleted: 0, percent: null });
    expect(personalRoadmapNextPlacement(document, { selectedChoices: {}, skippedPlacementIds: [], cursorPlacementId: placementId, statuses: {} })).toBeNull();
  });

  it('rejects unsupported private items that carry lesson text or a link while keeping legacy private items valid', () => {
    const privateItemId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const legacy: PersonalRoadmapDocument = { ...blank, privateItems: [{ id: privateItemId, title: 'My note', description: 'Keep this private note.' }] };
    expect(validatePersonalRoadmapDocument(legacy).errors).toEqual([]);

    const withText = structuredClone(legacy);
    withText.privateItems[0] = { ...withText.privateItems[0], purpose: 'UNSUPPORTED_SKILL', description: 'Fake lesson' };
    expect(validatePersonalRoadmapDocument(withText).errors.map(error => error.reason)).toContain('UNSUPPORTED_PRIVATE_CONTENT');

    const withLink = structuredClone(legacy);
    withLink.privateItems[0] = { ...withLink.privateItems[0], purpose: 'UNSUPPORTED_SKILL', link: { kind: 'EXTERNAL', url: 'https://example.com' } };
    expect(validatePersonalRoadmapDocument(withLink).errors.map(error => error.reason)).toContain('UNSUPPORTED_PRIVATE_CONTENT');
  });

  it('rejects case-mismatched unsupported identities without changing legacy private UUID compatibility', () => {
    const id = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const document: PersonalRoadmapDocument = { ...blank,
      privateItems: [{ id, title: 'Unsupported', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: `private.${id}`, ref: { kind: 'PRIVATE', privateItemId: id }, groupId: 'group-root', order: 0, importance: 'REQUIRED', context: '' }],
    };
    for (const [definitionId, referenceId] of [[id.toUpperCase(), id], [id, id.toUpperCase()], [id.toUpperCase(), id.toUpperCase()]]) {
      const malformed = structuredClone(document);
      malformed.privateItems[0].id = definitionId;
      malformed.placements[0].ref = { kind: 'PRIVATE', privateItemId: referenceId };
      expect(validatePersonalRoadmapDocument(malformed).errors.map(error => error.reason)).toContain('INVALID_UNSUPPORTED_ID');
    }
    const shadow = structuredClone(document);
    shadow.privateItems.push({ id: id.toUpperCase(), title: 'Shadow', description: '' });
    expect(validatePersonalRoadmapDocument(shadow).errors.map(error => error.reason)).toContain('INVALID_UNSUPPORTED_ID');
    const legacy = structuredClone(document);
    legacy.privateItems = [{ id: id.toUpperCase(), title: 'Legacy note', description: '' }];
    expect(validatePersonalRoadmapDocument(legacy).errors).toEqual([]);
  });

  it('normalizes personal roadmap title across case, whitespace and accents', () => {
    expect(normalizePersonalRoadmapTitle('  Lập Trình   Backend  ')).toBe('lập trình backend');
    expect(normalizePersonalRoadmapTitle('React\tNative\nMastery')).toBe('react native mastery');
    expect(normalizePersonalRoadmapTitle('  Java   Core  ')).toBe('java core');
  });

  it('suggests conflict-free incremental title', () => {
    const existing = ['Backend — Java', 'Backend — Java (1)'];
    expect(suggestPersonalRoadmapTitle('Backend — Java', existing)).toBe('Backend — Java (2)');
    expect(suggestPersonalRoadmapTitle('Frontend', existing)).toBe('Frontend (1)');
  });

  it('keeps suggestions within the 200 UTF-16 unit title limit and skips occupied suffixes', () => {
    const base = 'T'.repeat(200);
    const firstSuggestion = `${'T'.repeat(196)} (1)`;

    expect(suggestPersonalRoadmapTitle(base, [])).toBe(firstSuggestion);
    expect(suggestPersonalRoadmapTitle(base, [firstSuggestion])).toBe(`${'T'.repeat(196)} (2)`);
  });

  it('does not split a surrogate pair while truncating a long suggestion', () => {
    const base = `${'T'.repeat(195)}😀${'B'.repeat(3)}`;
    const firstSuggestion = `${'T'.repeat(195)} (1)`;
    const suggestion = suggestPersonalRoadmapTitle(base, [firstSuggestion]);

    expect(suggestion).toBe(`${'T'.repeat(195)} (2)`);
    expect(suggestion.length).toBeLessThanOrEqual(200);
    expect(suggestion).not.toMatch(/[\uD800-\uDBFF]$/);
    expect(suggestion).not.toMatch(/^[\uDC00-\uDFFF]/);
  });
});
