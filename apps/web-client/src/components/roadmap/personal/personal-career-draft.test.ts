import { describe, expect, it } from 'vitest';
import { careerCatalogFingerprint, type CareerCapabilities, type CareerConfirmedMapping, type CareerMatchResult, type CareerRequirement, type CareerRequirementMapping, type CareerRoadmapRecommendation, type PersonalRoadmapDocument, type RoadmapDataset } from '@lms/types';
import * as careerDraft from './personal-career-draft';
import { appendBoundedCareerSourceText, applyCareerSuggestions, buildCareerExpectedMappingForSave, buildCareerSetupDraft, buildSkillSupportCommand, careerMatchState, careerProviderConsent, careerRecommendationSelection, hasCareerRequirementLabel, unsupportedCareerSkillLabels, updateCareerMappingOverride } from './personal-career-draft';

const document: PersonalRoadmapDocument = {
  planNote: 'Learner-authored note',
  groups: [{ id: 'group.base', title: 'Nền tảng', order: 0 }],
  placements: [{ id: 'canonical.sql', ref: { kind: 'CANONICAL', itemId: 'sql' }, groupId: 'group.base', order: 0, importance: 'REQUIRED', context: 'SQL' }],
  relations: [], branches: [], choiceSets: [], privateItems: [],
};

const dataset = {
  id: 'catalog',
  roadmaps: [
    { id: 'base', slug: 'base', title: 'Backend', description: '', kind: 'SKILL_BASED', status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], placements: [{ id: 'base.sql', itemId: 'sql', groupId: 'group.base', order: 0, importance: 'REQUIRED', context: '' }], relations: [], branches: [], choiceSets: [], links: [], coverageManifest: { requirements: [], benchmarks: [] } },
    { id: 'supplemental', slug: 'supplemental', title: 'Supplemental', description: '', kind: 'SKILL_BASED', status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], placements: [{ id: 'supplemental.docker', itemId: 'docker', groupId: 'group.base', order: 0, importance: 'REQUIRED', context: '' }, { id: 'supplemental.redis', itemId: 'redis', groupId: 'group.base', order: 1, importance: 'REQUIRED', context: '' }], relations: [], branches: [], choiceSets: [], links: [], coverageManifest: { requirements: [], benchmarks: [] } },
  ],
  items: [
    { id: 'sql', title: 'SQL', aliases: [], tags: [], content: { scope: 'SQL', inScope: [], outOfScope: [], outcomes: [] } },
    { id: 'docker', title: 'Docker', aliases: [], tags: [], content: { scope: 'Docker', inScope: [], outOfScope: [], outcomes: [] } },
    { id: 'redis', title: 'Redis', aliases: [], tags: [], content: { scope: 'Redis', inScope: [], outOfScope: [], outcomes: [] } },
  ],
  sources: [], resources: [], itemResourceMappings: [],
} as unknown as RoadmapDataset;

describe('applyCareerSuggestions', () => {
  it('keeps source placement requests for newly suggested Items so the server restores prerequisite warnings', () => {
    const catalog = structuredClone(dataset);
    catalog.roadmaps[1].relations = [{ id: 'requires.redis', type: 'PREREQUISITE', fromPlacementId: 'supplemental.redis', toPlacementId: 'supplemental.docker', reason: 'Foundation' }];
    const result = applyCareerSuggestions(document, catalog, {
      baseRoadmapId: 'base', itemIds: ['sql', 'docker'], unsupportedLabels: ['Kubernetes'],
    }, () => '00000000-0000-4000-8000-000000000001');

    expect(careerDraft.careerSuggestionOriginRequests(document, result, catalog)).toEqual([
      { placementId: 'canonical.docker', roadmapId: 'supplemental', sourcePlacementId: 'supplemental.docker' },
    ]);
    expect(result.placements.find(placement => placement.id === 'canonical.docker')?.origin).toBeUndefined();
  });

  it('adds selected public Items and unsupported information without storing source text', () => {
    const ids = ['00000000-0000-4000-8000-000000000001'];
    const result = applyCareerSuggestions(document, dataset, {
      baseRoadmapId: 'base', itemIds: ['sql', 'docker', 'missing'], unsupportedLabels: ['Kubernetes nâng cao'],
    }, () => ids.shift() ?? 'unexpected');

    expect(result.placements.map(({ id, ref }) => [id, ref])).toEqual([
      ['canonical.sql', { kind: 'CANONICAL', itemId: 'sql' }],
      ['canonical.docker', { kind: 'CANONICAL', itemId: 'docker' }],
      ['private.00000000-0000-4000-8000-000000000001', { kind: 'PRIVATE', privateItemId: '00000000-0000-4000-8000-000000000001' }],
    ]);
    expect(result.privateItems).toEqual([{ id: '00000000-0000-4000-8000-000000000001', title: 'Kubernetes nâng cao', description: '', purpose: 'UNSUPPORTED_SKILL' }]);
    expect(result.planNote).toBe('Learner-authored note');
    expect(JSON.stringify(result)).not.toContain('sourceText');
  });

  it('is idempotent for already-added suggestions and preserves canonical identity', () => {
    const added = applyCareerSuggestions(document, dataset, {
      baseRoadmapId: 'base', itemIds: ['docker'], unsupportedLabels: ['Kubernetes'],
    }, () => '00000000-0000-4000-8000-000000000002');
    expect(applyCareerSuggestions(added, dataset, {
      baseRoadmapId: 'base', itemIds: ['docker'], unsupportedLabels: ['Kubernetes'],
    }, () => '00000000-0000-4000-8000-000000000003')).toEqual(added);
  });
});

describe('career workflow request contracts', () => {
  it('retains safe automatic supplemental matches in the setup without requiring a manual override', async () => {
    const recommendation: CareerRoadmapRecommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [], selectedChoices: {},
      expectedMapping: { itemIds: ['docker'], fingerprint: await careerCatalogFingerprint(dataset, 'base', ['docker']) },
    };
    const requirement: CareerRequirement = { id: 'req.docker', label: 'Docker', sourceKind: 'GOAL', sourceText: 'Docker', start: 0, end: 6, priority: 'UNSPECIFIED', negated: false, statementType: 'GOAL', intent: 'LEARN', confirmed: true };
    const setup = await buildCareerSetupDraft(recommendation, dataset, [requirement], [], [], [
      { requirementId: requirement.id, status: 'EXACT', itemIds: ['docker'], reason: 'Exact public match' },
    ]);

    expect(setup.itemIds).toEqual(['docker']);
    expect(applyCareerSuggestions(document, dataset, setup, () => 'unused').placements.map(placement => placement.id)).toEqual(['canonical.sql', 'canonical.docker']);
    const rejected = await buildCareerSetupDraft(recommendation, dataset, [requirement], [
      { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [] },
    ], [], [{ requirementId: requirement.id, status: 'EXACT', itemIds: ['docker'], reason: 'Exact public match' }]);
    expect(rejected.itemIds).toEqual([]);
  });

  it('detects a manually added skill already present despite case and spacing changes', () => {
    const requirements: CareerRequirement[] = [{ id: 'sql', label: '  SQL   nâng cao ', sourceKind: 'CV', sourceText: 'SQL', start: 0, end: 3, priority: 'UNSPECIFIED', negated: false, statementType: 'CLAIM', intent: 'UNDECIDED', confirmed: false }];

    expect(hasCareerRequirementLabel(requirements, 'sql nâng cao')).toBe(true);
    expect(hasCareerRequirementLabel(requirements, 'JavaScript')).toBe(false);
  });

  it('treats only globally unsupported mappings as unsupported skills', () => {
    const requirements: CareerRequirement[] = [
      { id: 'unsupported', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'Kubernetes', start: 0, end: 10, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true },
      { id: 'off-base', label: 'Redis', sourceKind: 'JD', sourceText: 'Redis', start: 0, end: 5, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true },
      { id: 'unconfirmed', label: 'Go', sourceKind: 'CV', sourceText: 'Go', start: 0, end: 2, priority: 'UNSPECIFIED', negated: false, statementType: 'CLAIM', intent: 'UNDECIDED', confirmed: false },
    ];
    const mappings = [
      { requirementId: 'unsupported', status: 'UNSUPPORTED', itemIds: [], reason: 'No public content.' },
      { requirementId: 'off-base', status: 'EXACT', itemIds: ['redis'], reason: 'Public content exists outside the base roadmap.' },
      { requirementId: 'unconfirmed', status: 'UNSUPPORTED', itemIds: [], reason: 'No public content.' },
    ] satisfies CareerRequirementMapping[];

    expect(unsupportedCareerSkillLabels(requirements, mappings)).toEqual(['Kubernetes']);
  });

  it('bounds extracted PDF text by existing character and byte limits while appending', () => {
    const chunks: string[] = [];
    expect(() => appendBoundedCareerSourceText(chunks, 'a'.repeat(30_001), { codepoints: 0, bytes: 0 })).toThrow(/30\.000/);
    expect(() => appendBoundedCareerSourceText(chunks, '😀'.repeat(24_577), { codepoints: 0, bytes: 0 })).toThrow(/96 KiB/);
    expect(appendBoundedCareerSourceText(chunks, 'SQL', { codepoints: 0, bytes: 0 })).toEqual({ codepoints: 3, bytes: 3 });
    expect(chunks).toEqual(['SQL']);
  });

  it('requires renewed consent after reviewed text changes and submits that exact text', () => {
    const review = { sources: [{ kind: 'JD' as const, text: 'Reviewed job text' }], consent: true };
    const edited = careerDraft.updateCareerReviewSource(review, 'JD', 'Edited job text');

    expect(edited.consent).toBe(false);
    expect(careerDraft.acceptedCareerReviewSources(edited)).toBeNull();
    expect(careerDraft.acceptedCareerReviewSources({ ...edited, consent: true })).toEqual([
      { kind: 'JD', text: 'Edited job text' },
    ]);
  });

  it('binds AI consent to the capability provider, model, and terms version', () => {
    const provider: CareerCapabilities['provider'] = {
      id: 'groq', name: 'Groq', model: 'model-v2', configured: true,
      consentTermsAvailable: true, consentTermsVersion: 'terms-v3', consentDisclosure: 'Reviewed text is sent to Groq.',
    };

    expect(careerProviderConsent(provider)).toEqual({ accepted: true, provider: 'groq', model: 'model-v2', termsVersion: 'terms-v3' });
  });

  it('keeps selected route choices and expected mapping together', () => {
    const recommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: { 'choice.backend': 'branch.backend' },
      expectedMapping: { itemIds: ['item.sql'], fingerprint: 'catalog-hash' },
    } satisfies CareerRoadmapRecommendation;

    expect(careerRecommendationSelection(recommendation)).toEqual({
      selectedChoices: recommendation.selectedChoices,
      expectedMapping: recommendation.expectedMapping,
    });
  });

  it('retains only the confirmed recommendation setup for the editor draft', async () => {
    const recommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: { 'choice.backend': 'branch.backend' },
      expectedMapping: { itemIds: ['sql'], fingerprint: await careerCatalogFingerprint(dataset, 'base', ['sql']) },
    } satisfies CareerRoadmapRecommendation;
    const requirements: CareerRequirement[] = [{ id: 'req.sql', label: 'SQL', sourceKind: 'JD', sourceText: 'SQL from the private job description', start: 0, end: 3, scope: 'advanced SQL query planning', priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true }];
    const mappings = [{ requirementId: 'req.sql', status: 'EXACT' as const, itemIds: ['sql'] }];

    const setup = await buildCareerSetupDraft(recommendation, dataset, requirements, mappings, ['Kubernetes']);
    expect(setup).toEqual({
      baseRoadmapId: 'base', itemIds: ['sql'], fingerprint: await careerCatalogFingerprint(dataset, 'base', ['sql']),
      unsupportedLabels: ['Kubernetes'], selectedChoices: { 'choice.backend': 'branch.backend' },
      requirements: [{ ...requirements[0], sourceText: '', start: 0, end: 0 }],
      confirmedMappings: mappings, catalogSnapshot: dataset,
    });
    expect(JSON.stringify(setup)).not.toContain('private job description');
    expect(setup.catalogSnapshot).not.toBe(dataset);
  });

  it('keeps an immutable catalog snapshot for later save fingerprint checks', async () => {
    const recommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: {}, expectedMapping: { itemIds: ['docker'], fingerprint: 'catalog-hash' },
    } satisfies CareerRoadmapRecommendation;
    const snapshot = (await buildCareerSetupDraft(recommendation, dataset, [], [], [])).catalogSnapshot;

    expect(snapshot).not.toBe(dataset);
    expect(snapshot).toEqual(dataset);
  });

  it('keeps automatic match suggestions out of explicit learner mapping overrides', () => {
    const requirement: CareerRequirement = { id: 'req.sql', label: 'SQL', sourceKind: 'JD', sourceText: 'SQL', start: 0, end: 3, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true };
    const automatic = { requirementId: requirement.id, status: 'EXACT' as const, itemIds: ['sql'], reason: 'Automatic title match.' };
    const result = { requirements: [requirement], mappings: [automatic], recommendations: [] } as CareerMatchResult;
    const explicit: CareerConfirmedMapping = { requirementId: requirement.id, status: 'PARTIAL', itemIds: ['sql'] };

    expect(careerMatchState(result, []).mappingOverrides).toEqual([]);
    expect(careerMatchState(result, [explicit]).mappingOverrides).toEqual([explicit]);
  });

  it('preserves reviewed rows and prior mappings omitted from a confirmed-only match', () => {
    const reviewed: CareerRequirement[] = [
      { id: 'selected', label: 'SQL', sourceKind: 'GOAL', sourceText: 'SQL', start: 0, end: 3, priority: 'UNSPECIFIED', negated: false, statementType: 'GOAL', intent: 'LEARN', confirmed: true },
      { id: 'undecided', label: 'Redis', sourceKind: 'JD', sourceText: 'Redis', start: 0, end: 5, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'UNDECIDED', confirmed: false },
      { id: 'negated', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'not Kubernetes', start: 4, end: 14, priority: 'MUST', negated: true, statementType: 'REQUIREMENT', intent: 'UNDECIDED', confirmed: true },
    ];
    const matchedRequirement = { ...reviewed[0], label: 'SQL (normalized)' };
    const matchedMapping: CareerRequirementMapping = { requirementId: 'selected', status: 'EXACT', itemIds: ['sql'], reason: 'Catalog match.' };
    const priorMappings: CareerRequirementMapping[] = [
      { requirementId: 'undecided', status: 'PARTIAL', itemIds: ['redis'], reason: 'Prior mapping.' },
      { requirementId: 'negated', status: 'NEGATED', itemIds: [], reason: 'Negated requirement.' },
    ];
    const result = { requirements: [matchedRequirement], mappings: [matchedMapping], recommendations: [] } satisfies CareerMatchResult;

    expect(careerMatchState(result, [], { requirements: reviewed, mappings: priorMappings })).toEqual({
      requirements: [matchedRequirement, reviewed[1], reviewed[2]],
      mappings: [...priorMappings, matchedMapping],
      mappingOverrides: [],
    });
  });

  it('distinguishes an unmet learner need from a rejected public match', () => {
    const requirements: CareerRequirement[] = [
      { id: 'missing', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'Kubernetes', start: 0, end: 10, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true },
      { id: 'rejected', label: 'Redis', sourceKind: 'JD', sourceText: 'Redis', start: 0, end: 5, priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true },
    ];
    const mappings: CareerRequirementMapping[] = [
      { requirementId: 'missing', status: 'UNSUPPORTED', itemIds: [], reason: 'No public content.' },
      { requirementId: 'rejected', status: 'UNSUPPORTED', itemIds: [], reason: 'No selected content.' },
    ];
    const overrides: CareerConfirmedMapping[] = [{ requirementId: 'rejected', status: 'UNSUPPORTED', itemIds: [] }];

    expect(careerDraft.careerUnmetSkills(requirements, mappings, overrides)).toEqual([
      { requirementId: 'missing', label: 'Kubernetes', reason: 'UNSUPPORTED' },
      { requirementId: 'rejected', label: 'Redis', reason: 'REJECTED' },
    ]);
  });

  it('records only the Item explicitly checked by the learner', () => {
    expect(updateCareerMappingOverride([], 'req.sql', 'PARTIAL', 'sql-advanced', true)).toEqual([
      { requirementId: 'req.sql', status: 'PARTIAL', itemIds: ['sql-advanced'] },
    ]);
  });

  it('lets the learner deselect default exact matches without restoring an explicit empty selection', () => {
    expect(updateCareerMappingOverride([], 'req.tech', 'EXACT', 'docker', false, ['docker', 'sql'])).toEqual([
      { requirementId: 'req.tech', status: 'EXACT', itemIds: ['sql'] },
    ]);
    const rejected = [{ requirementId: 'req.tech', status: 'UNSUPPORTED' as const, itemIds: [] }];
    expect(updateCareerMappingOverride([], 'req.tech', 'EXACT', 'docker', false, ['docker'])).toEqual(rejected);
    expect(updateCareerMappingOverride(rejected, 'req.tech', 'EXACT', 'sql', true, ['docker', 'sql'])).toEqual([
      { requirementId: 'req.tech', status: 'EXACT', itemIds: ['sql'] },
    ]);
  });

  it('fingerprints only retained suggested Items from the original catalog snapshot', async () => {
    const fingerprint = await careerCatalogFingerprint(dataset, 'base', ['docker', 'redis']);
    const recommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: {}, expectedMapping: { itemIds: ['docker', 'redis'], fingerprint },
    } satisfies CareerRoadmapRecommendation;
    const setup = await buildCareerSetupDraft(recommendation, dataset, [], [{ requirementId: 'req.docker', status: 'PARTIAL', itemIds: ['docker'] }], []);
    const manual = { id: 'canonical.manual', ref: { kind: 'CANONICAL' as const, itemId: 'manual' }, groupId: 'group.base', order: 2, importance: 'REQUIRED' as const, context: 'Manual' };
    const draft = { ...document, placements: [...document.placements, { id: 'canonical.docker', ref: { kind: 'CANONICAL' as const, itemId: 'docker' }, groupId: 'group.base', order: 1, importance: 'REQUIRED' as const, context: 'Docker' }, manual] };

    expect(await buildCareerExpectedMappingForSave(setup, document, draft)).toEqual({
      itemIds: ['docker'], fingerprint: await careerCatalogFingerprint(dataset, 'base', ['docker'], 'SAVE'),
    });
    expect(await buildCareerExpectedMappingForSave(setup, document, { ...document, placements: [...document.placements, manual] })).toBeNull();
  });

  it('keeps unchecked recommendation candidates out of the setup fingerprint', async () => {
    const recommendation = {
      roadmapId: 'base', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: {}, expectedMapping: { itemIds: ['docker', 'redis'], fingerprint: await careerCatalogFingerprint(dataset, 'base', ['docker', 'redis']) },
    } satisfies CareerRoadmapRecommendation;
    const setup = await buildCareerSetupDraft(recommendation, dataset, [], [
      { requirementId: 'req.docker', status: 'PARTIAL', itemIds: ['docker'] },
    ], []);

    expect(setup.itemIds).toEqual(['docker']);
    expect(setup.fingerprint).toBe(await careerCatalogFingerprint(dataset, 'base', ['docker']));
    expect(recommendation.expectedMapping.itemIds).toEqual(['docker', 'redis']);
  });

  it('normalizes a support label while keeping a retry command unchanged', () => {
    const command = buildSkillSupportCommand('request-1', '  Kubernetes advanced  ');

    expect(command).toEqual({ commandId: 'request-1', skillLabel: 'Kubernetes advanced' });
    expect(buildSkillSupportCommand(command.commandId, command.skillLabel)).toEqual(command);
  });
});
