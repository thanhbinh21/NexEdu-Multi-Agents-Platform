import { canSelectCareerEvidence, careerNativeDraftFingerprint, careerNativeDraftSchema, normalizeSkillSupportLabel, setCareerRequirementsIncluded } from '@lms/types';
import { isCareerSkillSelections } from '@lms/types';
import type { CareerCapabilities, CareerConfirmedMapping, CareerMatchResult, CareerProviderConsent, CareerRequirement, CareerRequirementMapping, CareerReviewedSkill, CareerRoadmapRecommendation, CareerSkillCatalogReference, CareerSkillSelection, CareerSourceText, PersonalRoadmapCreateComposition, RoadmapImportance, SkillSupportRequestInput } from '@lms/types';
import type { PersonalPendingCommand } from '../editor/personal-draft-state';
import type { PersonalRoadmapDocument } from '@lms/types';
import type { CareerRoadmapGenerationInput } from '@lms/types';

export interface CareerReview { sources: CareerSourceText[]; consent: boolean }

export function updateCareerReviewSource(review: CareerReview, kind: CareerSourceText['kind'], text: string): CareerReview {
  return { sources: review.sources.map((source) => source.kind === kind ? { ...source, text } : source), consent: false };
}

export function acceptedCareerReviewSources(review: CareerReview): CareerSourceText[] | null {
  return review.consent ? review.sources.filter((source) => source.text.trim()) : null;
}

export class CareerSourceInputError extends Error {}

export interface CareerSourceTextTotal { codepoints: number; bytes: number }

export function appendBoundedCareerSourceText(chunks: string[], text: string, total: CareerSourceTextTotal): CareerSourceTextTotal {
  let codepoints = total.codepoints;
  let bytes = total.bytes;
  for (const character of text) {
    const point = character.codePointAt(0)!;
    codepoints += 1;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (codepoints > 30_000) throw new CareerSourceInputError('Nội dung vượt quá 30.000 ký tự Unicode. Hãy rút gọn trước khi tiếp tục.');
    if (bytes > 96 * 1024) throw new CareerSourceInputError('Nội dung vượt quá 96 KiB. Hãy rút gọn trước khi tiếp tục.');
  }
  chunks.push(text);
  return { codepoints, bytes };
}

export function careerConsentProfileKey(provider: Pick<CareerCapabilities['provider'], 'id' | 'model' | 'consentTermsVersion' | 'profileVersion' | 'backupConsentProfile'>): string {
  return JSON.stringify([provider.id, provider.model, provider.consentTermsVersion, ...(provider.profileVersion ? [provider.profileVersion] : []),
    ...(provider.backupConsentProfile ? [provider.backupConsentProfile] : [])]);
}

export function careerAiConsentBindingKey(
  analysis: CareerCapabilities['provider'] | null,
  generation: CareerCapabilities['provider'] | null,
): string | null {
  const reviewed = (provider: CareerCapabilities['provider'] | null) => Boolean(provider?.configured
    && provider.consentTermsAvailable && provider.consentTermsVersion && provider.profileVersion && provider.id !== 'disabled');
  if (!reviewed(analysis) || !reviewed(generation)) return null;
  return JSON.stringify([careerConsentProfileKey(analysis!), careerConsentProfileKey(generation!)]);
}

export function careerBackupConsentGrant(provider: CareerCapabilities['provider']): CareerProviderConsent['backupConsent'] | undefined {
  const profile = provider.backupConsentProfile;
  return profile?.profileVersion && profile.termsVersion
    ? { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion }
    : undefined;
}

function currentCareerBackupConsent(
  provider: CareerCapabilities['provider'],
  acceptedBackupConsent?: CareerProviderConsent['backupConsent'],
): CareerProviderConsent['backupConsent'] | undefined {
  const profile = provider.backupConsentProfile;
  return profile && acceptedBackupConsent?.accepted === true
    && acceptedBackupConsent.profileVersion === profile.profileVersion
    && acceptedBackupConsent.termsVersion === profile.termsVersion
    ? acceptedBackupConsent
    : undefined;
}

export function careerProviderConsent(
  provider: CareerCapabilities['provider'],
  reviewedRedacted: true,
  dataRightsConfirmed: true,
  acceptedBackupConsent?: CareerProviderConsent['backupConsent'],
): CareerProviderConsent {
  if (provider.id === 'disabled') throw new Error('CAREER_PROVIDER_UNAVAILABLE');
  const backupConsent = currentCareerBackupConsent(provider, acceptedBackupConsent);
  return { accepted: true, provider: provider.id, model: provider.model, termsVersion: provider.consentTermsVersion,
    reviewedRedacted, dataRightsConfirmed, ...(provider.profileVersion ? { profileVersion: provider.profileVersion } : {}),
    ...(backupConsent ? { backupConsent } : {}) };
}

export function buildCareerRoadmapGenerationCommand(
  recipe: Pick<CareerRoadmapGenerationInput, 'title' | 'skills' | 'careerDraft' | 'sourceFingerprint' | 'draftFingerprint'>,
  requestId: string, provider: CareerCapabilities['provider'], constraints?: CareerRoadmapGenerationInput['constraints'],
  acceptedBackupConsent?: CareerProviderConsent['backupConsent'],
): CareerRoadmapGenerationInput {
  if (provider.id === 'disabled' || !provider.profileVersion) throw new Error('CAREER_PROFILE_UNAVAILABLE');
  return { ...recipe, requestId, ...(constraints ? { constraints } : {}),
    consent: { ...careerProviderConsent(provider, true, true, acceptedBackupConsent), profileVersion: provider.profileVersion } };
}

export function buildCareerAnalysisCommand(
  sources: CareerSourceText[],
  commandId: string,
  useAi: boolean,
  provider?: CareerCapabilities['provider'],
) {
  return {
    commandId,
    sources,
    useAi,
    ...(useAi && provider ? { consent: careerProviderConsent(provider, true, true) } : {}),
  };
}

export async function buildReviewedCareerAnalysisCommand(
  sources: CareerSourceText[], commandId: string, sourceRevision: number, provider?: CareerCapabilities['provider'],
  acceptedBackupConsent?: CareerProviderConsent['backupConsent'],
) {
  const aiReady = Boolean(provider && provider.id !== 'disabled' && (provider.aiAnalysisEnabled || provider.publicJdEnabled) && provider.consentTermsAvailable);
  if (!provider || provider.id === 'disabled' || !aiReady || !sources.length) return { version: 2 as const, sources, requestId: commandId, sourceRevision, useAi: false };
  const singleJd = sources.length === 1 && sources[0]?.kind === 'JD' ? sources[0].text : undefined;
  let publicJdSha256: string | undefined;
  if (singleJd) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(singleJd));
    publicJdSha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return { version: 2 as const, sources, requestId: commandId, sourceRevision, useAi: true,
    consent: { ...careerProviderConsent(provider, true, true, acceptedBackupConsent), sourceRevision, ...(publicJdSha256 ? { publicJdSha256 } : {}) } };
}

export async function careerReadbackMatches(actor: string, command: { draftFingerprint?: string; sourceFingerprint?: string },
  committedRevision: number, view: { revision: number; title: string; document: PersonalRoadmapDocument; progress: { notes?: Record<string, string> } }): Promise<boolean> {
  if (view.revision < committedRevision) return false;
  if (view.revision > committedRevision || !command.draftFingerprint) return true;
  if (!command.sourceFingerprint) return false;
  return await careerNativeDraftFingerprint(actor, command.sourceFingerprint, view.title, view.document, view.progress.notes ?? {}) === command.draftFingerprint;
}

export function careerRecommendationSelection(recommendation: Pick<CareerRoadmapRecommendation, 'selectedChoices' | 'expectedMapping'>) {
  return { selectedChoices: recommendation.selectedChoices, expectedMapping: recommendation.expectedMapping };
}

export function careerMatchState(
  result: CareerMatchResult,
  explicitMappings: CareerConfirmedMapping[],
  prior?: { requirements: CareerRequirement[]; mappings: CareerRequirementMapping[] },
) {
  const matchedRequirements = new Map(result.requirements.map((requirement) => [requirement.id, requirement]));
  const requirements = (prior?.requirements ?? result.requirements).map((requirement) => {
    const match = matchedRequirements.get(requirement.id);
    matchedRequirements.delete(requirement.id);
    return match ? { ...requirement, ...match } : requirement;
  });
  requirements.push(...matchedRequirements.values());
  const requirementIds = new Set(requirements.map((requirement) => requirement.id));
  const matchedMappingIds = new Set(result.mappings.map((mapping) => mapping.requirementId));
  return {
    requirements,
    mappings: [...(prior?.mappings ?? []).filter((mapping) => requirementIds.has(mapping.requirementId) && !matchedMappingIds.has(mapping.requirementId)), ...result.mappings],
    mappingOverrides: activeCareerMappingOverrides(requirements, explicitMappings),
  };
}

export function activeCareerMappingOverrides(requirements: CareerRequirement[], overrides: CareerConfirmedMapping[]): CareerConfirmedMapping[] {
  const confirmedIds = new Set(requirements.filter((requirement) => requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED').map((requirement) => requirement.id));
  return overrides.filter((mapping) => confirmedIds.has(mapping.requirementId));
}

export function hasCareerRequirementLabel(requirements: CareerRequirement[], label: string): boolean {
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  const candidate = normalize(label);
  return !!candidate && requirements.some((requirement) => normalize(requirement.label) === candidate);
}

export function selectedCareerSkills(
  requirements: CareerRequirement[],
  catalogRefs: Record<string, CareerSkillCatalogReference> = {},
): CareerSkillSelection[] {
  return requirements.flatMap((requirement) => {
    if (!requirement.confirmed || requirement.negated || !requirement.label.trim()) return [];
    const catalogRef = catalogRefs[requirement.id];
    return [{
      id: requirement.id,
      label: requirement.label.trim(),
      priority: requirement.priority,
      ...(catalogRef ? { catalogRef: { ...catalogRef } } : {}),
    }];
  });
}

export function setVisibleCareerSkillsIncluded(
  requirements: CareerRequirement[], skills: CareerReviewedSkill[], include: boolean,
): CareerRequirement[] {
  const eligibleIds = new Set(skills.flatMap((skill) => skill.evidence.filter(canSelectCareerEvidence).map(({ id }) => id)));
  const changed = new Map(setCareerRequirementsIncluded(requirements.filter(({ id }) => eligibleIds.has(id)), include).map((entry) => [entry.id, entry]));
  return requirements.map((entry) => changed.get(entry.id) ?? entry);
}

export function careerMappingItemSelected(mapping: CareerRequirementMapping, override: CareerConfirmedMapping | undefined, itemId: string): boolean {
  return override ? override.itemIds.includes(itemId) : mapping.status === 'EXACT' && mapping.itemIds.includes(itemId);
}

export function unsupportedCareerSkillLabels(requirements: CareerRequirement[], mappings: CareerRequirementMapping[]): string[] {
  const mappingById = new Map(mappings.map((mapping) => [mapping.requirementId, mapping]));
  return [...new Set(requirements.flatMap((requirement) => {
    const mapping = mappingById.get(requirement.id);
    return requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED'
      && mapping?.status === 'UNSUPPORTED' && !mapping.itemIds.length ? [requirement.label.trim()] : [];
  }).filter(Boolean))];
}

export function careerUnmetSkills(
  requirements: CareerRequirement[],
  mappings: CareerRequirementMapping[],
  overrides: CareerConfirmedMapping[],
): { requirementId: string; label: string; reason: 'UNSUPPORTED' | 'REJECTED' | 'PARTIAL' | 'AMBIGUOUS' }[] {
  const mappingById = new Map(mappings.map((mapping) => [mapping.requirementId, mapping]));
  const overrideById = new Map(overrides.map((mapping) => [mapping.requirementId, mapping]));
  const unmet: { requirementId: string; label: string; reason: 'UNSUPPORTED' | 'REJECTED' | 'PARTIAL' | 'AMBIGUOUS' }[] = [];
  for (const requirement of requirements) {
    if (!requirement.confirmed || requirement.negated || requirement.intent === 'UNDECIDED') continue;
    const label = requirement.label.trim();
    if (!label) continue;
    const override = overrideById.get(requirement.id);
    const mapping = override ?? mappingById.get(requirement.id);
    if (override?.status === 'UNSUPPORTED' && !override.itemIds.length) {
      unmet.push({ requirementId: requirement.id, label, reason: 'REJECTED' });
    } else if (mapping?.status === 'UNSUPPORTED' && !mapping.itemIds.length) {
      unmet.push({ requirementId: requirement.id, label, reason: 'UNSUPPORTED' });
    } else if (mapping?.status === 'PARTIAL') {
      unmet.push({ requirementId: requirement.id, label, reason: 'PARTIAL' });
    } else if (mapping?.status === 'AMBIGUOUS') {
      unmet.push({ requirementId: requirement.id, label, reason: 'AMBIGUOUS' });
    }
  }
  return unmet;
}

export function updateCareerMappingOverride(
  overrides: CareerConfirmedMapping[],
  requirementId: string,
  suggestedStatus: CareerRequirementMapping['status'],
  itemId: string,
  checked: boolean,
  defaultItemIds: string[] = [],
): CareerConfirmedMapping[] {
  if (suggestedStatus === 'NEGATED') return overrides;
  const existing = overrides.find((mapping) => mapping.requirementId === requirementId);
  if (!existing && !checked && !defaultItemIds.length) return overrides;
  const itemIds = new Set(existing?.itemIds ?? defaultItemIds);
  if (checked) itemIds.add(itemId); else itemIds.delete(itemId);
  const selectedIds = [...itemIds];
  const status = existing && existing.status !== 'UNSUPPORTED'
    ? existing.status
    : suggestedStatus === 'UNSUPPORTED' ? 'EXACT' : suggestedStatus;
  const nextMapping: CareerConfirmedMapping = {
    requirementId,
    status: selectedIds.length ? status : 'UNSUPPORTED',
    itemIds: selectedIds,
  };
  return [...overrides.filter((mapping) => mapping.requirementId !== requirementId), nextMapping];
}

export function buildSkillSupportCommand(commandId: string, skillLabel: string): SkillSupportRequestInput {
  return { commandId, skillLabel: skillLabel.trim() };
}

export interface CareerCreateCompositionPreview {
  canonicalItems: { itemId: string; importance: RoadmapImportance; intent: 'LEARN' | 'REVIEW' }[];
  unsupportedSkills: { label: string; importance: RoadmapImportance; intent: 'LEARN' | 'REVIEW' }[];
}

export function careerPreviewItemIds(preview: CareerCreateCompositionPreview): string[] {
  return preview.canonicalItems.map(({ itemId }) => itemId);
}

const importanceRank: Record<RoadmapImportance, number> = { OPTIONAL: 1, RECOMMENDED: 2, REQUIRED: 3 };

export function careerRequirementImportance(requirement: CareerRequirement): RoadmapImportance {
  if (requirement.intent === 'REVIEW') return 'RECOMMENDED';
  if (requirement.priority === 'MUST') return 'REQUIRED';
  if (requirement.priority === 'NICE') return 'OPTIONAL';
  return 'RECOMMENDED';
}

export function buildCareerCompositionPreview(
  recommendation: Pick<CareerRoadmapRecommendation, 'expectedMapping'>,
  requirements: CareerRequirement[],
  mappings: CareerRequirementMapping[],
  overrides: CareerConfirmedMapping[],
  unmetSkills: ReturnType<typeof careerUnmetSkills>,
): CareerCreateCompositionPreview {
  const active = new Map(requirements.filter((requirement) => requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED').map((requirement) => [requirement.id, requirement]));
  const explicit = new Map(overrides.filter((mapping) => active.has(mapping.requirementId)).map((mapping) => [mapping.requirementId, mapping]));
  const catalog = new Map(mappings.map((mapping) => [mapping.requirementId, mapping]));
  const allowedIds = new Set(recommendation.expectedMapping.itemIds);
  const selected = new Map<string, { importance: RoadmapImportance; intent: 'LEARN' | 'REVIEW' }>();
  for (const [requirementId, requirement] of active) {
    const override = explicit.get(requirementId);
    const match = override ?? catalog.get(requirementId);
    const itemIds = override ? override.itemIds : match?.status === 'EXACT' ? match.itemIds : [];
    for (const itemId of itemIds) {
      if (!allowedIds.has(itemId)) continue;
      const importance = careerRequirementImportance(requirement);
      const prior = selected.get(itemId);
      selected.set(itemId, {
        importance: prior && importanceRank[prior.importance] > importanceRank[importance] ? prior.importance : importance,
        intent: prior?.intent === 'LEARN' || requirement.intent === 'LEARN' ? 'LEARN' : 'REVIEW',
      });
    }
  }

  const unsupportedByLabel = new Map<string, { label: string; importance: RoadmapImportance; intent: 'LEARN' | 'REVIEW' }>();
  for (const unmet of unmetSkills) {
    if (unmet.reason !== 'UNSUPPORTED') continue;
    const requirement = active.get(unmet.requirementId);
    if (!requirement) continue;
    const label = requirement.label.normalize('NFKC').trim().replace(/\s+/g, ' ');
    const key = normalizeSkillSupportLabel(label);
    if (!key) continue;
    const importance = careerRequirementImportance(requirement);
    const prior = unsupportedByLabel.get(key);
    unsupportedByLabel.set(key, {
      label: prior?.label ?? label,
      importance: prior && importanceRank[prior.importance] > importanceRank[importance] ? prior.importance : importance,
      intent: prior?.intent === 'LEARN' || requirement.intent === 'LEARN' ? 'LEARN' : 'REVIEW',
    });
  }

  return {
    canonicalItems: [...selected].sort(([a], [b]) => a.localeCompare(b)).map(([itemId, choice]) => ({ itemId, ...choice })),
    unsupportedSkills: [...unsupportedByLabel].sort(([a], [b]) => a.localeCompare(b)).map(([, skill]) => skill),
  };
}

export function buildCareerCreateComposition(preview: CareerCreateCompositionPreview, createId: () => string): PersonalRoadmapCreateComposition {
  return {
    canonicalItems: preview.canonicalItems.map((item) => ({ ...item })),
    unsupportedSkills: preview.unsupportedSkills.map((skill) => ({ id: createId(), ...skill, label: skill.label.normalize('NFKC').trim().replace(/\s+/g, ' ') })),
  };
}

const CAREER_CREATE_STORAGE_LIMIT = 32 * 1024;
const PERSONAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PUBLIC_ID = /^[a-z0-9][a-z0-9._-]{1,119}$/;
const IMPORTANCES = new Set<RoadmapImportance>(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']);
const CAREER_INTENTS = new Set(['LEARN', 'REVIEW']);
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

function validCreateCommand(value: unknown): value is PersonalPendingCommand {
  if (!isRecord(value) || !exactKeys(value, ['commandId', 'method', 'path', 'body']) || typeof value.commandId !== 'string' || !PERSONAL_UUID.test(value.commandId)
    || value.method !== 'POST' || value.path !== '/api/my-roadmaps' || !isRecord(value.body)) return false;
  const body = value.body;
  if (body.mode === 'SKILLS') {
    const keys = ['commandId', 'title', 'mode', 'skills', 'sourceFingerprint'];
    if (body.careerDraft !== undefined) {
      keys.push('careerDraft', 'draftFingerprint');
      if (!careerNativeDraftSchema.safeParse(body.careerDraft).success || typeof body.draftFingerprint !== 'string' || !/^[a-f0-9]{64}$/u.test(body.draftFingerprint)) return false;
    }
    return exactKeys(body, keys)
      && body.commandId === value.commandId && typeof body.title === 'string' && !!body.title.trim()
      && body.title.length <= 200 && !/[\u0000-\u001f\u007f]/.test(body.title)
      && typeof body.sourceFingerprint === 'string' && /^[a-f0-9]{64}$/.test(body.sourceFingerprint)
      && isCareerSkillSelections(body.skills) && body.skills.length > 0;
  }
  if (!exactKeys(body, ['commandId', 'title', 'mode', 'sourceRoadmapId', 'selectedChoices', 'sourceFingerprint', 'expectedMapping', 'composition'])
    || body.commandId !== value.commandId || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200 || /[\u0000-\u001f\u007f]/.test(body.title)
    || body.mode !== 'CLONE' || typeof body.sourceRoadmapId !== 'string' || !PUBLIC_ID.test(body.sourceRoadmapId)
    || typeof body.sourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(body.sourceFingerprint)
    || !isRecord(body.selectedChoices) || Object.keys(body.selectedChoices).length > 100
    || Object.entries(body.selectedChoices).some(([key, choice]) => !key || typeof choice !== 'string' || !choice || key.length > 160 || choice.length > 160)
    || !isRecord(body.expectedMapping) || !exactKeys(body.expectedMapping, ['itemIds', 'fingerprint'])
    || !Array.isArray(body.expectedMapping.itemIds) || body.expectedMapping.itemIds.length > 100
    || body.expectedMapping.itemIds.some((id) => typeof id !== 'string' || !PUBLIC_ID.test(id))
    || new Set(body.expectedMapping.itemIds).size !== body.expectedMapping.itemIds.length
    || typeof body.expectedMapping.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(body.expectedMapping.fingerprint)
    || !isRecord(body.composition) || !exactKeys(body.composition, ['canonicalItems', 'unsupportedSkills'])
    || !Array.isArray(body.composition.canonicalItems) || body.composition.canonicalItems.length > 100
    || !Array.isArray(body.composition.unsupportedSkills) || body.composition.unsupportedSkills.length > 100
    || body.composition.canonicalItems.length + body.composition.unsupportedSkills.length > 100) return false;

  const canonicalIds = new Set<string>();
  for (const item of body.composition.canonicalItems) {
    if (!isRecord(item) || !exactKeys(item, ['itemId', 'importance', 'intent']) || typeof item.itemId !== 'string' || !PUBLIC_ID.test(item.itemId)
      || canonicalIds.has(item.itemId) || !IMPORTANCES.has(item.importance as RoadmapImportance) || !CAREER_INTENTS.has(String(item.intent))
      || item.intent === 'REVIEW' && item.importance === 'REQUIRED') return false;
    canonicalIds.add(item.itemId);
  }
  const mappedIds = body.expectedMapping.itemIds as string[];
  if (canonicalIds.size !== mappedIds.length || mappedIds.some((id) => !canonicalIds.has(id))) return false;

  const skillIds = new Set<string>();
  const labels = new Set<string>();
  for (const skill of body.composition.unsupportedSkills) {
    if (!isRecord(skill) || !exactKeys(skill, ['id', 'label', 'importance', 'intent']) || typeof skill.id !== 'string' || !PERSONAL_UUID.test(skill.id)
      || skillIds.has(skill.id) || typeof skill.label !== 'string' || !skill.label.trim() || skill.label.length > 200 || /[\u0000-\u001f\u007f]/.test(skill.label)
      || skill.label !== skill.label.normalize('NFKC').trim().replace(/\s+/g, ' ') || !IMPORTANCES.has(skill.importance as RoadmapImportance)
      || !CAREER_INTENTS.has(String(skill.intent)) || skill.intent === 'REVIEW' && skill.importance === 'REQUIRED') return false;
    const key = normalizeSkillSupportLabel(skill.label);
    if (labels.has(key)) return false;
    skillIds.add(skill.id);
    labels.add(key);
  }
  return true;
}

export interface PersonalCareerCreateRecovery {
  actorId: string;
  command: PersonalPendingCommand;
}

export function careerCreateStorageKey(actorId: string): string {
  return `nexedu:personal-career-create:v1:${encodeURIComponent(actorId)}`;
}

export function serializeCareerCreateRecovery(actorId: string, command: PersonalPendingCommand): string | null {
  if (!actorId || actorId.length > 200 || !validCreateCommand(command)) return null;
  const serialized = JSON.stringify({ version: 1, actorId, command });
  return new TextEncoder().encode(serialized).byteLength <= CAREER_CREATE_STORAGE_LIMIT ? serialized : null;
}

export function parseCareerCreateRecovery(raw: string | null, actorId: string): PersonalCareerCreateRecovery | null {
  if (!raw || !actorId || actorId.length > 200 || new TextEncoder().encode(raw).byteLength > CAREER_CREATE_STORAGE_LIMIT) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || !exactKeys(value, ['version', 'actorId', 'command']) || value.version !== 1 || value.actorId !== actorId || !validCreateCommand(value.command)) return null;
    return { actorId, command: structuredClone(value.command) };
  } catch {
    return null;
  }
}
