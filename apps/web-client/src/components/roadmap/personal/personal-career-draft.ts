import { careerCatalogFingerprint, personalPlacementId } from '@lms/types';
import type { CareerCapabilities, CareerConfirmedMapping, CareerExpectedMapping, CareerMatchResult, CareerProviderConsent, CareerRequirement, CareerRequirementMapping, CareerRoadmapRecommendation, CareerSourceText, PersonalRoadmapDocument, RoadmapDataset, SkillSupportRequestInput } from '@lms/types';

export interface CareerReview { sources: CareerSourceText[]; consent: boolean }

export function updateCareerReviewSource(review: CareerReview, kind: CareerSourceText['kind'], text: string): CareerReview {
  return { sources: review.sources.map((source) => source.kind === kind ? { ...source, text } : source), consent: false };
}

export function acceptedCareerReviewSources(review: CareerReview): CareerSourceText[] | null {
  return review.consent ? review.sources.filter((source) => source.text.trim()) : null;
}

export interface CareerSourceTextTotal { codepoints: number; bytes: number }

export function appendBoundedCareerSourceText(chunks: string[], text: string, total: CareerSourceTextTotal): CareerSourceTextTotal {
  let codepoints = total.codepoints;
  let bytes = total.bytes;
  for (const character of text) {
    const point = character.codePointAt(0)!;
    codepoints += 1;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (codepoints > 30_000) throw new Error('Nội dung vượt quá 30.000 ký tự Unicode. Hãy rút gọn trước khi tiếp tục.');
    if (bytes > 96 * 1024) throw new Error('Nội dung vượt quá 96 KiB. Hãy rút gọn trước khi tiếp tục.');
  }
  chunks.push(text);
  return { codepoints, bytes };
}

export function careerProviderConsent(provider: CareerCapabilities['provider']): CareerProviderConsent {
  return { accepted: true, provider: provider.id, model: provider.model, termsVersion: provider.consentTermsVersion };
}

export function careerRecommendationSelection(recommendation: Pick<CareerRoadmapRecommendation, 'selectedChoices' | 'expectedMapping'>) {
  return { selectedChoices: recommendation.selectedChoices, expectedMapping: recommendation.expectedMapping };
}

export interface CareerSetupDraft {
  baseRoadmapId: string;
  itemIds: string[];
  fingerprint: string;
  catalogSnapshot: RoadmapDataset;
  unsupportedLabels: string[];
  selectedChoices: Record<string, string>;
  requirements: CareerRequirement[];
  confirmedMappings: CareerConfirmedMapping[];
}

export async function buildCareerSetupDraft(
  recommendation: CareerRoadmapRecommendation,
  catalogSnapshot: RoadmapDataset,
  requirements: CareerRequirement[],
  confirmedMappings: CareerConfirmedMapping[],
  unsupportedLabels: string[],
  catalogMappings: CareerRequirementMapping[] = [],
): Promise<CareerSetupDraft> {
  const explicitRequirements = new Set(confirmedMappings.map(mapping => mapping.requirementId));
  const activeRequirements = new Set(requirements.filter(requirement => requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED').map(requirement => requirement.id));
  const safeSupplementalIds = new Set(recommendation.expectedMapping.itemIds);
  const automaticIds = catalogMappings.filter(mapping => mapping.status === 'EXACT' && activeRequirements.has(mapping.requirementId) && !explicitRequirements.has(mapping.requirementId))
    .flatMap(mapping => mapping.itemIds.filter(itemId => safeSupplementalIds.has(itemId)));
  const itemIds = [...new Set([...automaticIds, ...confirmedMappings.flatMap((mapping) => mapping.itemIds)])].sort();
  return {
    baseRoadmapId: recommendation.roadmapId,
    itemIds,
    fingerprint: await careerCatalogFingerprint(catalogSnapshot, recommendation.roadmapId, itemIds),
    catalogSnapshot: structuredClone(catalogSnapshot),
    unsupportedLabels: [...unsupportedLabels],
    selectedChoices: { ...recommendation.selectedChoices },
    requirements: requirements.map((requirement) => ({ ...requirement, sourceText: '', start: 0, end: 0 })),
    confirmedMappings: structuredClone(confirmedMappings),
  };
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
): { requirementId: string; label: string; reason: 'UNSUPPORTED' | 'REJECTED' }[] {
  const rejectedIds = new Set(overrides.filter((mapping) => mapping.status === 'UNSUPPORTED' && !mapping.itemIds.length).map((mapping) => mapping.requirementId));
  const unsupportedLabels = new Set(unsupportedCareerSkillLabels(requirements.filter((requirement) => !rejectedIds.has(requirement.id)), mappings));
  const unmetByLabel = new Map<string, { requirementId: string; label: string; reason: 'UNSUPPORTED' | 'REJECTED' }>();
  for (const requirement of requirements) {
    if (!requirement.confirmed || requirement.negated || requirement.intent === 'UNDECIDED') continue;
    const label = requirement.label.trim();
    if (!label) continue;
    const rejected = rejectedIds.has(requirement.id);
    if (!rejected && !unsupportedLabels.has(label)) continue;
    const unmet = { requirementId: requirement.id, label, reason: rejected ? 'REJECTED' as const : 'UNSUPPORTED' as const };
    const existing = unmetByLabel.get(label);
    if (!existing || (existing.reason === 'REJECTED' && unmet.reason === 'UNSUPPORTED')) unmetByLabel.set(label, unmet);
  }
  return [...unmetByLabel.values()];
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

export async function buildCareerExpectedMappingForSave(
  setup: CareerSetupDraft,
  base: PersonalRoadmapDocument,
  draft: PersonalRoadmapDocument,
): Promise<CareerExpectedMapping | null> {
  const basePlacementIds = new Set(base.placements.map((placement) => placement.id));
  const addedIds = new Set(draft.placements.flatMap((placement) => placement.ref.kind === 'CANONICAL' && !basePlacementIds.has(placement.id) ? [placement.ref.itemId] : []));
  const itemIds = [...new Set(setup.itemIds.filter((itemId) => addedIds.has(itemId)))].sort();
  if (!itemIds.length) return null;
  if (await careerCatalogFingerprint(setup.catalogSnapshot, setup.baseRoadmapId, setup.itemIds) !== setup.fingerprint) throw new TypeError('Career catalog snapshot changed');
  return { itemIds, fingerprint: await careerCatalogFingerprint(setup.catalogSnapshot, setup.baseRoadmapId, itemIds, 'SAVE') };
}

export function buildSkillSupportCommand(commandId: string, skillLabel: string): SkillSupportRequestInput {
  return { commandId, skillLabel: skillLabel.trim() };
}

export interface CareerDraftSuggestions {
  baseRoadmapId: string;
  itemIds: string[];
  unsupportedLabels: string[];
}

export function careerSuggestionOriginRequests(previous: PersonalRoadmapDocument, next: PersonalRoadmapDocument, dataset: RoadmapDataset) {
  const savedIds = new Set(previous.placements.map(placement => placement.id));
  return next.placements.flatMap(placement => {
    if (savedIds.has(placement.id) || placement.ref.kind !== 'CANONICAL') return [];
    const itemId = placement.ref.itemId;
    const roadmap = dataset.roadmaps.find(candidate => candidate.placements.some(source => source.itemId === itemId));
    const source = roadmap?.placements.find(candidate => candidate.itemId === itemId);
    return roadmap && source ? [{ placementId: placement.id, roadmapId: roadmap.id, sourcePlacementId: source.id }] : [];
  });
}

export function applyCareerSuggestions(
  document: PersonalRoadmapDocument,
  dataset: RoadmapDataset,
  suggestions: CareerDraftSuggestions,
  createId: () => string,
): PersonalRoadmapDocument {
  const groupId = document.groups[0]?.id;
  if (!groupId) return document;

  const baseItemIds = new Set(dataset.roadmaps.find((roadmap) => roadmap.id === suggestions.baseRoadmapId)?.placements.map((placement) => placement.itemId) ?? []);
  const knownItemIds = new Set(dataset.items.map((item) => item.id));
  const placements = [...document.placements];
  const addedItemIds = new Set(placements.flatMap((placement) => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []));
  for (const itemId of suggestions.itemIds) {
    if (!knownItemIds.has(itemId) || baseItemIds.has(itemId) || addedItemIds.has(itemId)) continue;
    const item = dataset.items.find((candidate) => candidate.id === itemId);
    if (!item) continue;
    const ref = { kind: 'CANONICAL' as const, itemId };
    placements.push({ id: personalPlacementId(ref), ref, groupId, order: placements.length, importance: 'REQUIRED', context: item.title });
    addedItemIds.add(itemId);
  }

  const privateItems = [...document.privateItems];
  const unsupportedTitles = new Set(privateItems.filter((item) => item.purpose === 'UNSUPPORTED_SKILL').map((item) => item.title.trim().toLocaleLowerCase()));
  for (const rawLabel of suggestions.unsupportedLabels) {
    const title = rawLabel.trim();
    const key = title.toLocaleLowerCase();
    if (!title || unsupportedTitles.has(key)) continue;
    const item = { id: createId(), title, description: '', purpose: 'UNSUPPORTED_SKILL' as const };
    const ref = { kind: 'PRIVATE' as const, privateItemId: item.id };
    privateItems.push(item);
    placements.push({ id: personalPlacementId(ref), ref, groupId, order: placements.length, importance: 'REQUIRED', context: title });
    unsupportedTitles.add(key);
  }

  if (placements.length === document.placements.length && privateItems.length === document.privateItems.length) return document;
  return { ...document, placements, privateItems };
}
