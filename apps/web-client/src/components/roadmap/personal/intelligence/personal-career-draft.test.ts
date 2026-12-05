import { describe, expect, it } from 'vitest';
import type { CareerCapabilities, CareerConfirmedMapping, CareerMatchResult, CareerRequirement, CareerRequirementMapping, CareerReviewedSkill, CareerRoadmapRecommendation, CareerSkillSelection, PersonalRoadmapCreateInput } from '@lms/types';
import { careerReviewedDemand } from '@lms/types';
import * as careerDraft from './personal-career-draft';
import { appendBoundedCareerSourceText, buildCareerAnalysisCommand, buildCareerCompositionPreview, buildCareerCreateComposition, buildSkillSupportCommand, careerMatchState, careerProviderConsent, careerRecommendationSelection, careerUnmetSkills, hasCareerRequirementLabel, parseCareerCreateRecovery, selectedCareerSkills, serializeCareerCreateRecovery, updateCareerMappingOverride, unsupportedCareerSkillLabels } from './personal-career-draft';
import type { PersonalPendingCommand } from '../editor/personal-draft-state';

const requirement = (id: string, label: string, changes: Partial<CareerRequirement> = {}): CareerRequirement => ({
  id, label, sourceKind: 'GOAL', sourceText: label, start: 0, end: label.length, priority: 'UNSPECIFIED',
  negated: false, statementType: 'GOAL', intent: 'LEARN', confirmed: true, ...changes,
});

const pendingCommand = (): PersonalPendingCommand => ({
  commandId: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', method: 'POST', path: '/api/my-roadmaps',
  body: {
    commandId: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', title: 'Backend Roadmap', mode: 'CLONE', sourceRoadmapId: 'roadmap.backend',
    selectedChoices: { 'choice.backend': 'candidate.node' }, sourceFingerprint: 'a'.repeat(64),
    expectedMapping: { itemIds: ['item.docker'], fingerprint: 'b'.repeat(64) },
    composition: {
      canonicalItems: [{ itemId: 'item.docker', importance: 'RECOMMENDED', intent: 'LEARN' }],
      unsupportedSkills: [{ id: 'b9b04cf2-d9f1-40d3-87a7-1de8c5b20c0a', label: 'Kubernetes', importance: 'OPTIONAL', intent: 'LEARN' }],
    },
  },
});

describe('career create composition', () => {
  it('binds consent to the displayed fallback and invalidates review when its gateway changes', () => {
    const provider = { id: 'groq', name: 'NexEdu AI', configured: true, consentTermsAvailable: true, consentDisclosure: 'Approved primary',
      model: 'openai/gpt-oss-120b', consentTermsVersion: 'groq-terms', profileVersion: 'chain-1',
      backupConsentProfile: { provider: 'deepseek', model: 'gateway-model', profileVersion: 'backup-1', termsVersion: 'deepseek-terms', disclosure: 'Approved fallback' } } as CareerCapabilities['provider'];
    expect(careerProviderConsent(provider, true, true)).not.toHaveProperty('backupConsent');
    const acceptedBackup = careerDraft.careerBackupConsentGrant(provider);
    expect(acceptedBackup).toEqual({ accepted: true, profileVersion: 'backup-1', termsVersion: 'deepseek-terms' });
    expect(careerProviderConsent(provider, true, true, acceptedBackup)).toMatchObject({ backupConsent: acceptedBackup });
    expect(careerProviderConsent({ ...provider, backupConsentProfile: { ...provider.backupConsentProfile!, profileVersion: 'backup-2' } },
      true, true, acceptedBackup)).not.toHaveProperty('backupConsent');
    expect(careerDraft.careerConsentProfileKey(provider)).not.toBe(careerDraft.careerConsentProfileKey({ ...provider,
      backupConsentProfile: { ...provider.backupConsentProfile!, profileVersion: 'backup-2' } }));
  });
  it('binds one AI choice to both operation profiles and requires both current terms', () => {
    const analysis = { id: 'groq', model: 'analysis-model', consentTermsVersion: 'analysis-terms', profileVersion: 'analysis-p1',
      configured: true, consentTermsAvailable: true } as CareerCapabilities['provider'];
    const generation = { id: 'deepseek', model: 'generation-model', consentTermsVersion: 'generation-terms', profileVersion: 'generation-p1',
      configured: true, consentTermsAvailable: true } as CareerCapabilities['provider'];
    const binding = (careerDraft as unknown as { careerAiConsentBindingKey?: (a: CareerCapabilities['provider'] | null, g: CareerCapabilities['provider'] | null) => string | null })
      .careerAiConsentBindingKey;

    expect(binding?.(analysis, generation)).toBe(JSON.stringify([
      JSON.stringify(['groq', 'analysis-model', 'analysis-terms', 'analysis-p1']),
      JSON.stringify(['deepseek', 'generation-model', 'generation-terms', 'generation-p1']),
    ]));
    expect(binding?.(analysis, { ...generation, consentTermsAvailable: false })).toBeNull();
    const acceptedBinding = binding?.(analysis, generation) ?? null;
    const analysisWithBackup = { ...analysis, backupConsentProfile: {
      provider: 'groq', model: 'backup-model', profileVersion: 'backup-p1', termsVersion: 'backup-terms', disclosure: 'Approved backup',
    } } as CareerCapabilities['provider'];
    const analysisWithBackupBinding = binding?.(analysisWithBackup, generation) ?? null;
    expect(acceptedBinding).not.toBe(analysisWithBackupBinding);
    expect(careerDraft.careerBackupConsentGrant(analysis)).toBeUndefined();
    expect(careerDraft.careerBackupConsentGrant(analysisWithBackup)).toEqual({ accepted: true, profileVersion: 'backup-p1', termsVersion: 'backup-terms' });
  });
  it('includes backup consent only for the operation profiles the learner accepted', async () => {
    const analysis = { id: 'groq', model: 'analysis-model', consentTermsVersion: 'analysis-terms', profileVersion: 'analysis-p1',
      configured: true, consentTermsAvailable: true, aiAnalysisEnabled: true,
      backupConsentProfile: { provider: 'deepseek', model: 'analysis-backup', profileVersion: 'analysis-b1', termsVersion: 'analysis-backup-terms', disclosure: 'Analysis backup' } } as CareerCapabilities['provider'];
    const generation = { id: 'deepseek', model: 'generation-model', consentTermsVersion: 'generation-terms', profileVersion: 'generation-p1',
      configured: true, consentTermsAvailable: true,
      backupConsentProfile: { provider: 'groq', model: 'generation-backup', profileVersion: 'generation-b1', termsVersion: 'generation-backup-terms', disclosure: 'Generation backup' } } as CareerCapabilities['provider'];
    const sources = [{ kind: 'CV' as const, text: 'Reviewed experience' }];
    const recipe = { title: 'Reviewed', skills: [{ id: 'sql', label: 'SQL', priority: 'MUST' as const }], careerDraft: { version: 2 as const, sourceKinds: ['CV' as const] },
      sourceFingerprint: 'a'.repeat(64), draftFingerprint: 'b'.repeat(64) };

    const analysisWithoutBackup = await careerDraft.buildReviewedCareerAnalysisCommand(sources, 'analysis-request', 1, analysis);
    const analysisWithBackup = await careerDraft.buildReviewedCareerAnalysisCommand(sources, 'analysis-request-2', 1, analysis,
      careerDraft.careerBackupConsentGrant(analysis));
    const generationWithoutBackup = careerDraft.buildCareerRoadmapGenerationCommand(recipe, 'generation-request', generation);
    const generationWithBackup = careerDraft.buildCareerRoadmapGenerationCommand(recipe, 'generation-request-2', generation, undefined,
      careerDraft.careerBackupConsentGrant(generation));

    expect(analysisWithoutBackup.consent).not.toHaveProperty('backupConsent');
    expect(analysisWithBackup.consent).toMatchObject({ backupConsent: { profileVersion: 'analysis-b1', termsVersion: 'analysis-backup-terms' } });
    expect(generationWithoutBackup.consent).not.toHaveProperty('backupConsent');
    expect(generationWithBackup.consent).toMatchObject({ backupConsent: { profileVersion: 'generation-b1', termsVersion: 'generation-backup-terms' } });
  });
  it('bulk selection changes eligible visible evidence and preserves ineligible evidence in the same skill', () => {
    const eligible = requirement('eligible', 'SQL', { confirmed: false, intent: 'UNDECIDED' });
    const negated = requirement('negated', 'SQL', { negated: true, confirmed: true, intent: 'LEARN' });
    const unknown = requirement('unknown', 'SQL', { evidenceState: 'UNKNOWN', confirmed: true, intent: 'REVIEW' });
    const visibleSkill: CareerReviewedSkill = {
      skillKey: 'sql', label: 'SQL', category: 'OTHER', confidence: 'VERIFIED_ALIAS', gap: 'MISSING',
      evidence: [eligible, negated, unknown],
    };
    const selected = careerDraft.setVisibleCareerSkillsIncluded([eligible, negated, unknown], [visibleSkill], true);

    expect(selected.find(({ id }) => id === 'eligible')).toMatchObject({ confirmed: true, intent: 'LEARN' });
    expect(selected.find(({ id }) => id === 'negated')).toEqual(negated);
    expect(selected.find(({ id }) => id === 'unknown')).toEqual(unknown);

    const deselected = careerDraft.setVisibleCareerSkillsIncluded(selected, [visibleSkill], false);
    expect(deselected.find(({ id }) => id === 'eligible')).toMatchObject({ confirmed: false, intent: 'UNDECIDED' });
    expect(deselected.find(({ id }) => id === 'negated')).toEqual(negated);
    expect(deselected.find(({ id }) => id === 'unknown')).toEqual(unknown);
  });
  it('binds roadmap generation to the owner preview and its separately reviewed provider profile', () => {
    const provider = { id: 'deepseek', model: 'deepseek-v4-flash', profileVersion: 'gateway-profile-2', consentTermsVersion: 'terms-2' } as CareerCapabilities['provider'];
    const recipe = { title: 'Reviewed', skills: [{ id: 'sql', label: 'SQL', priority: 'MUST' as const }], careerDraft: { version: 2 as const, sourceKinds: ['JD' as const] },
      sourceFingerprint: 'a'.repeat(64), draftFingerprint: 'b'.repeat(64) };
    const command = careerDraft.buildCareerRoadmapGenerationCommand(recipe, 'request-1', provider, { weeks: 8 });
    expect(command).toEqual({ ...recipe, requestId: 'request-1', constraints: { weeks: 8 }, consent: {
      accepted: true, provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: 'terms-2', profileVersion: 'gateway-profile-2',
      reviewedRedacted: true, dataRightsConfirmed: true,
    } });
    expect(() => careerDraft.buildCareerRoadmapGenerationCommand(recipe, 'request-1', { ...provider, profileVersion: undefined })).toThrow();
  });
  it('checks the exact owner projection at the committed revision and keeps a later edit readable', async () => {
    const projection = { planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };
    const approved = { sourceFingerprint: 'a'.repeat(64), draftFingerprint: '876c5aad52808251de5fab2730628eb6a579544ad4d6d4de6898cc256b48349b' };
    const readback = { revision: 1, title: 'Reviewed', document: projection, progress: { notes: {} } };
    expect(await careerDraft.careerReadbackMatches('actor', approved, 1, readback)).toBe(true);
    expect(await careerDraft.careerReadbackMatches('actor', approved, 1, { ...readback, title: 'Unexpected title' })).toBe(false);
    expect(await careerDraft.careerReadbackMatches('actor', approved, 1, { ...readback, revision: 2, title: 'Later edit' })).toBe(true);
    expect(await careerDraft.careerReadbackMatches('actor', approved, 1, { ...readback, progress: { notes: { 'private.note': 'Different' } } })).toBe(false);
  });
  it('uses confirmed JD gaps for ranking while keeping contextual CV claims separate', () => {
    const selection = careerReviewedDemand([
      requirement('cv-node', 'NodeJS', { sourceKind: 'CV' }),
      requirement('jd-node', 'Node.js', { sourceKind: 'JD', priority: 'MUST' }),
      requirement('jd-kafka', 'Apache Kafka', { sourceKind: 'JD', priority: 'MUST' }),
      requirement('jd-sql', 'SQL', { sourceKind: 'JD', evidenceState: 'NOT_REQUIRED' }),
    ], ['CV', 'JD']);
    expect(selection).toEqual([expect.objectContaining({ id: 'jd-kafka', label: 'Kafka', priority: 'MUST' })]);
  });
  it('applies priority and intent to selected Items while retaining unsupported and partial goals truthfully', () => {
    const requirements = [
      requirement('review', 'Docker', { sourceKind: 'CV', priority: 'MUST', intent: 'REVIEW' }),
      requirement('must-learn', 'SQL', { sourceKind: 'JD', priority: 'MUST' }),
      requirement('nice-learn', 'Redis', { priority: 'NICE' }),
      requirement('unspecified-learn', 'PostgreSQL'),
      requirement('unsupported', 'Kubernetes', { priority: 'MUST' }),
      requirement('partial', 'Terraform', { priority: 'MUST' }),
      requirement('rejected', 'Ansible', { priority: 'MUST' }),
    ];
    const mappings: CareerRequirementMapping[] = [
      { requirementId: 'review', status: 'EXACT', itemIds: ['item.docker'], reason: 'Exact' },
      { requirementId: 'must-learn', status: 'EXACT', itemIds: ['item.sql'], reason: 'Exact' },
      { requirementId: 'nice-learn', status: 'EXACT', itemIds: ['item.redis'], reason: 'Exact' },
      { requirementId: 'unspecified-learn', status: 'EXACT', itemIds: ['item.postgres'], reason: 'Exact' },
      { requirementId: 'unsupported', status: 'UNSUPPORTED', itemIds: [], reason: 'No public Item' },
      { requirementId: 'partial', status: 'PARTIAL', itemIds: ['item.terraform'], reason: 'Partial coverage' },
      { requirementId: 'rejected', status: 'EXACT', itemIds: ['item.ansible'], reason: 'Exact' },
    ];
    const overrides: CareerConfirmedMapping[] = [{ requirementId: 'rejected', status: 'UNSUPPORTED', itemIds: [] }];
    const recommendation = { expectedMapping: { itemIds: ['item.docker', 'item.sql', 'item.redis', 'item.postgres', 'item.terraform'], fingerprint: 'f'.repeat(64) } } as CareerRoadmapRecommendation;
    const unmet = careerUnmetSkills(requirements, mappings, overrides);
    const preview = buildCareerCompositionPreview(recommendation, requirements, mappings, overrides, unmet);

    expect(preview.canonicalItems).toEqual([
      { itemId: 'item.docker', importance: 'RECOMMENDED', intent: 'REVIEW' },
      { itemId: 'item.postgres', importance: 'RECOMMENDED', intent: 'LEARN' },
      { itemId: 'item.redis', importance: 'OPTIONAL', intent: 'LEARN' },
      { itemId: 'item.sql', importance: 'REQUIRED', intent: 'LEARN' },
    ]);
    expect(preview.unsupportedSkills).toEqual([{ label: 'Kubernetes', importance: 'REQUIRED', intent: 'LEARN' }]);
    expect(unmet.map(({ label, reason }) => [label, reason])).toEqual([
      ['Kubernetes', 'UNSUPPORTED'], ['Terraform', 'PARTIAL'], ['Ansible', 'REJECTED'],
    ]);
    const explicitPartial = buildCareerCompositionPreview(recommendation, requirements, mappings, [
      ...overrides, { requirementId: 'partial', status: 'PARTIAL', itemIds: ['item.terraform'] },
    ], unmet);
    expect(explicitPartial.canonicalItems).toContainEqual({ itemId: 'item.terraform', importance: 'REQUIRED', intent: 'LEARN' });
  });

  it('uses implicit exact matches as selected and keeps candidate items out of the preview list', () => {
    const exact = { requirementId: 'sql', status: 'EXACT', itemIds: ['item.sql'], reason: 'Exact' } satisfies CareerRequirementMapping;
    const partial = { requirementId: 'graphql', status: 'PARTIAL', itemIds: ['item.graphql'], reason: 'Partial' } satisfies CareerRequirementMapping;

    expect(careerDraft.careerMappingItemSelected(exact, undefined, 'item.sql')).toBe(true);
    expect(careerDraft.careerMappingItemSelected(partial, undefined, 'item.graphql')).toBe(false);
    expect(careerDraft.careerMappingItemSelected(exact, { requirementId: 'sql', status: 'UNSUPPORTED', itemIds: [] }, 'item.sql')).toBe(false);
    expect(careerDraft.careerPreviewItemIds({ canonicalItems: [{ itemId: 'item.sql', importance: 'REQUIRED', intent: 'LEARN' }], unsupportedSkills: [] })).toEqual(['item.sql']);
  });

  it('retains recommendation choices and creates only bounded label-based placeholders', () => {
    const recommendation = {
      roadmapId: 'roadmap.backend', title: 'Backend', matchedWeight: 1, totalWeight: 1, mappings: [],
      selectedChoices: { 'choice.backend': 'candidate.node' }, expectedMapping: { itemIds: ['item.docker'], fingerprint: 'a'.repeat(64) },
    } satisfies CareerRoadmapRecommendation;
    const requirements = [requirement('docker', 'Docker')];
    const mappings = [{ requirementId: 'docker', status: 'EXACT', itemIds: ['item.docker'], reason: 'Exact' }] satisfies CareerRequirementMapping[];
    const preview = buildCareerCompositionPreview(recommendation, requirements, mappings, [], []);
    const composition = buildCareerCreateComposition({
      ...preview,
      unsupportedSkills: [{ label: ' Kubernetes  Advanced ', importance: 'OPTIONAL', intent: 'LEARN' }],
    }, () => 'b9b04cf2-d9f1-40d3-87a7-1de8c5b20c0a');

    expect(careerRecommendationSelection(recommendation)).toEqual({ selectedChoices: recommendation.selectedChoices, expectedMapping: recommendation.expectedMapping });
    expect(composition).toEqual({
      canonicalItems: [{ itemId: 'item.docker', importance: 'RECOMMENDED', intent: 'LEARN' }],
      unsupportedSkills: [{ id: 'b9b04cf2-d9f1-40d3-87a7-1de8c5b20c0a', label: 'Kubernetes Advanced', importance: 'OPTIONAL', intent: 'LEARN' }],
    });
  });
});

describe('career create recovery', () => {
  it('creates source-free selections only for included skills and keeps catalog references', () => {
    const selected = selectedCareerSkills([
      requirement('cv-sql', 'SQL', { sourceKind: 'CV', sourceText: 'Used SQL in a private CV.' }),
      requirement('skip-java', 'Java', { confirmed: false }),
      requirement('negated-docker', 'Docker', { negated: true }),
    ], { 'cv-sql': { kind: 'ROADMAP', id: 'roadmap.sql' } });

    expect(selected).toEqual([{
      id: 'cv-sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' },
    }]);
    expect(JSON.stringify(selected)).not.toContain('private CV');
    expect(JSON.stringify(selected)).not.toContain('sourceText');
  });

  it('round-trips source-free SKILLS create recovery and rejects source-bearing selections', () => {
    const command: PersonalPendingCommand = {
      commandId: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', method: 'POST', path: '/api/my-roadmaps',
      body: {
        commandId: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', title: 'Lộ trình từ CV', mode: 'SKILLS',
        skills: [{ id: 'cv-sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }],
        sourceFingerprint: 'a'.repeat(64),
      },
    };
    const serialized = serializeCareerCreateRecovery('learner-a', command);

    expect(serialized).not.toBeNull();
    expect(serialized).not.toContain('private CV');
    expect(parseCareerCreateRecovery(serialized, 'learner-a')).toEqual({ actorId: 'learner-a', command });
    expect(parseCareerCreateRecovery(serialized, 'learner-b')).toBeNull();
    const body = command.body as { commandId: string; title: string; mode: 'SKILLS'; skills: CareerSkillSelection[]; sourceFingerprint: string };
    expect(serializeCareerCreateRecovery('learner-a', { ...command, body: {
      ...body, skills: [{ id: 'cv-sql', label: 'SQL', priority: 'MUST', sourceText: 'private CV' } as CareerSkillSelection],
    } })).toBeNull();
    expect(serializeCareerCreateRecovery('learner-a', { ...command, body: { ...body, skills: [] } })).toBeNull();
  });

  it('round-trips only the actor-scoped immutable create command', () => {
    const command = pendingCommand();
    const serialized = serializeCareerCreateRecovery('learner-a', command);

    expect(serialized).not.toBeNull();
    expect(serialized).not.toContain('sourceText');
    expect(serialized).not.toContain('catalogSnapshot');
    expect(serialized).not.toContain('Synthetic CV');
    expect(parseCareerCreateRecovery(serialized, 'learner-a')).toEqual({ actorId: 'learner-a', command });
    expect(parseCareerCreateRecovery(serialized, 'learner-b')).toBeNull();
    expect(parseCareerCreateRecovery('{', 'learner-a')).toBeNull();
    expect(careerDraft.careerCreateStorageKey('learner-a')).not.toBe(careerDraft.careerCreateStorageKey('learner-b'));
  });

  it('rejects unbounded or source-bearing recovery payloads instead of persisting an unsafe command', () => {
    const command = pendingCommand();
    const body = command.body as PersonalRoadmapCreateInput & Required<Pick<PersonalRoadmapCreateInput, 'composition' | 'expectedMapping'>>;
    const sourceBearing = { ...command, body: { ...body, composition: { ...body.composition,
      unsupportedSkills: [{ ...body.composition.unsupportedSkills[0], sourceText: 'Private CV text' }] } } };
    expect(serializeCareerCreateRecovery('learner-a', sourceBearing)).toBeNull();
    expect(serializeCareerCreateRecovery('learner-a', { ...command, body: { ...body, expectedMapping: { ...body.expectedMapping, itemIds: [] } } })).toBeNull();
    expect(serializeCareerCreateRecovery('learner-a', { ...command, body: { ...body, title: 'x'.repeat(201) } })).toBeNull();
    expect(serializeCareerCreateRecovery('learner-a', { ...command, body: { ...body, composition: { ...body.composition,
      canonicalItems: [{ ...body.composition.canonicalItems[0], importance: 'REQUIRED', intent: 'REVIEW' }] } } })).toBeNull();
  });
});

describe('career workflow request contracts', () => {
  it('detects a manually added skill already present despite case and spacing changes', () => {
    const requirements = [requirement('sql', '  SQL   avancé ', { sourceKind: 'CV', intent: 'UNDECIDED', confirmed: false })];
    expect(hasCareerRequirementLabel(requirements, 'sql avancé')).toBe(true);
    expect(hasCareerRequirementLabel(requirements, 'JavaScript')).toBe(false);
  });

  it('treats only confirmed unsupported mappings as unsupported skills', () => {
    const requirements = [
      requirement('unsupported', 'Kubernetes', { sourceKind: 'JD', priority: 'MUST' }),
      requirement('off-base', 'Redis', { sourceKind: 'JD', priority: 'MUST' }),
      requirement('unconfirmed', 'Go', { sourceKind: 'CV', intent: 'UNDECIDED', confirmed: false }),
    ];
    const mappings = [
      { requirementId: 'unsupported', status: 'UNSUPPORTED', itemIds: [], reason: 'No public content.' },
      { requirementId: 'off-base', status: 'EXACT', itemIds: ['item.redis'], reason: 'Public content exists outside the base roadmap.' },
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
    expect(careerDraft.acceptedCareerReviewSources({ ...edited, consent: true })).toEqual([{ kind: 'JD', text: 'Edited job text' }]);
  });

  it('requires a new AI review when the model or data terms change', () => {
    const profile = { id: 'deepseek' as const, model: 'primary', consentTermsVersion: 'v1' };
    const accepted = careerDraft.careerConsentProfileKey(profile);
    expect(careerDraft.careerConsentProfileKey({ ...profile })).toBe(accepted);
    expect(careerDraft.careerConsentProfileKey({ ...profile, id: 'groq' })).not.toBe(accepted);
    expect(careerDraft.careerConsentProfileKey({ ...profile, model: 'alternate' })).not.toBe(accepted);
    expect(careerDraft.careerConsentProfileKey({ ...profile, consentTermsVersion: 'v2' })).not.toBe(accepted);
    expect(careerDraft.careerConsentProfileKey({ ...profile, profileVersion: 'different-gateway-profile' })).not.toBe(accepted);
  });

  it('binds provider consent to the model, terms, rights, and reviewed redacted source', () => {
    const provider: CareerCapabilities['provider'] = {
      id: 'deepseek', name: 'NexEdu AI', model: 'deepseek-v4-flash', configured: true, consentTermsAvailable: true,
      consentTermsVersion: 'terms-v3', consentDisclosure: 'Reviewed text is sent to the approved NexEdu AI route.',
    };
    expect(careerProviderConsent(provider, true, true)).toEqual({ accepted: true, provider: 'deepseek', model: 'deepseek-v4-flash',
      termsVersion: 'terms-v3', reviewedRedacted: true, dataRightsConfirmed: true });

    expect(careerProviderConsent({ ...provider, id: 'groq', model: 'openai/gpt-oss-20b', consentTermsVersion: 'groq-zdr-v1' }, true, true))
      .toEqual({ accepted: true, provider: 'groq', model: 'openai/gpt-oss-20b',
        termsVersion: 'groq-zdr-v1', reviewedRedacted: true, dataRightsConfirmed: true });
  });

  it('includes an idempotent command ID with the Career analysis request payload', () => {
    const provider: CareerCapabilities['provider'] = {
      id: 'deepseek', name: 'NexEdu AI', model: 'deepseek-v4-flash', configured: true,
      consentTermsAvailable: true, consentTermsVersion: 'terms-v3', consentDisclosure: 'Reviewed text is sent to the approved NexEdu AI route.',
    };
    const sources = [{ kind: 'JD' as const, text: 'Required SQL.' }];

    expect(buildCareerAnalysisCommand(sources, 'analysis-command-1', true, provider)).toEqual({
      commandId: 'analysis-command-1', sources, useAi: true,
      consent: { accepted: true, provider: 'deepseek', model: provider.model, termsVersion: provider.consentTermsVersion,
        reviewedRedacted: true, dataRightsConfirmed: true },
    });
  });

  it('does not create consent for a disabled provider', () => {
    const provider: CareerCapabilities['provider'] = {
      id: 'disabled', name: 'AI chưa sẵn sàng', model: 'none', configured: false,
      consentTermsAvailable: false, consentTermsVersion: 'none', consentDisclosure: 'Chưa sẵn sàng.',
    };
    expect(() => careerProviderConsent(provider, true, true)).toThrow('CAREER_PROVIDER_UNAVAILABLE');
  });

  it('keeps automatic matches out of explicit learner mapping overrides', () => {
    const requirementRow = requirement('req.sql', 'SQL');
    const automatic = { requirementId: requirementRow.id, status: 'EXACT' as const, itemIds: ['item.sql'], reason: 'Automatic title match.' };
    const result = { requirements: [requirementRow], mappings: [automatic], recommendations: [] } as CareerMatchResult;
    const explicit: CareerConfirmedMapping = { requirementId: requirementRow.id, status: 'PARTIAL', itemIds: ['item.sql'] };
    expect(careerMatchState(result, []).mappingOverrides).toEqual([]);
    expect(careerMatchState(result, [explicit]).mappingOverrides).toEqual([explicit]);
  });

  it('preserves reviewed rows and prior mappings omitted from a confirmed-only match', () => {
    const reviewed: CareerRequirement[] = [
      requirement('selected', 'SQL'),
      requirement('undecided', 'Redis', { sourceKind: 'JD', priority: 'MUST', intent: 'UNDECIDED', confirmed: false }),
      requirement('negated', 'Kubernetes', { sourceKind: 'JD', priority: 'MUST', negated: true, intent: 'UNDECIDED' }),
    ];
    const matchedRequirement = { ...reviewed[0], label: 'SQL (normalized)' };
    const matchedMapping: CareerRequirementMapping = { requirementId: 'selected', status: 'EXACT', itemIds: ['item.sql'], reason: 'Catalog match.' };
    const priorMappings: CareerRequirementMapping[] = [
      { requirementId: 'undecided', status: 'PARTIAL', itemIds: ['item.redis'], reason: 'Prior mapping.' },
      { requirementId: 'negated', status: 'NEGATED', itemIds: [], reason: 'Negated requirement.' },
    ];
    const result = { requirements: [matchedRequirement], mappings: [matchedMapping], recommendations: [] } satisfies CareerMatchResult;
    expect(careerMatchState(result, [], { requirements: reviewed, mappings: priorMappings })).toEqual({
      requirements: [matchedRequirement, reviewed[1], reviewed[2]], mappings: [...priorMappings, matchedMapping], mappingOverrides: [],
    });
  });

  it('records only the Item explicitly checked by the learner', () => {
    expect(updateCareerMappingOverride([], 'req.sql', 'PARTIAL', 'item.sql-advanced', true)).toEqual([
      { requirementId: 'req.sql', status: 'PARTIAL', itemIds: ['item.sql-advanced'] },
    ]);
  });

  it('lets the learner deselect default exact matches without restoring an explicit empty selection', () => {
    expect(updateCareerMappingOverride([], 'req.tech', 'EXACT', 'item.docker', false, ['item.docker', 'item.sql'])).toEqual([
      { requirementId: 'req.tech', status: 'EXACT', itemIds: ['item.sql'] },
    ]);
    const rejected = [{ requirementId: 'req.tech', status: 'UNSUPPORTED' as const, itemIds: [] }];
    expect(updateCareerMappingOverride([], 'req.tech', 'EXACT', 'item.docker', false, ['item.docker'])).toEqual(rejected);
    expect(updateCareerMappingOverride(rejected, 'req.tech', 'EXACT', 'item.sql', true, ['item.docker', 'item.sql'])).toEqual([
      { requirementId: 'req.tech', status: 'EXACT', itemIds: ['item.sql'] },
    ]);
  });

  it('normalizes a support label while keeping a retry command unchanged', () => {
    const command = buildSkillSupportCommand('request-1', '  Kubernetes advanced  ');
    expect(command).toEqual({ commandId: 'request-1', skillLabel: 'Kubernetes advanced' });
    expect(buildSkillSupportCommand(command.commandId, command.skillLabel)).toEqual(command);
  });
});
