import type { CareerPriority } from './career-intelligence.js';
import type { PersonalRoadmapDocument } from './personal-roadmap.js';
import { careerSkillRegistryNamesForLabel } from './career-intelligence.js';
import type { Roadmap, RoadmapDataset, RoadmapImportance, RoadmapItem, RoadmapPlacement, RoadmapResource } from './roadmap.js';

export type CareerSkillCatalogReference =
  | { kind: 'ROADMAP'; id: string }
  | { kind: 'ITEM'; id: string };

/** A reviewed, source-free skill selection safe to send to the personal-roadmap service. */
export interface CareerSkillSelection {
  id: string;
  label: string;
  priority: CareerPriority;
  catalogRef?: CareerSkillCatalogReference;
}

export type CareerSkillSupport = 'FULL_ROADMAP' | 'ITEM_ONLY' | 'UNSUPPORTED' | 'AMBIGUOUS';

export interface CareerSkillCompositionGroup {
  id: string;
  title: string;
  roadmapId?: string;
  itemIds: string[];
}

export interface CareerSkillOutcome {
  skillId: string;
  label: string;
  priority: CareerPriority;
  status: CareerSkillSupport;
  scopeCoverage?: 'FULL' | 'PARTIAL' | 'UNSUPPORTED';
  roadmapId?: string;
  itemIds: string[];
  reason: string;
}

export interface CareerSkillCanonicalItem {
  itemId: string;
  groupId: string;
  importance: RoadmapImportance;
  intent: 'LEARN' | 'REVIEW';
  sourceSkillIds: string[];
  sourceRoadmapIds: string[];
}

export interface CareerSkillComposition {
  fingerprint: string;
  groups: CareerSkillCompositionGroup[];
  outcomes: CareerSkillOutcome[];
  canonicalItems: CareerSkillCanonicalItem[];
}

const SAFE_ID = /^[a-z0-9][a-z0-9._-]{1,119}$/u;
const RESERVED_IDS = new Set(['__proto__', 'constructor', 'prototype']);
const SUPPORT_STATUSES = new Set(['PREVIEW', 'SUPPORTED']);
const IMPORTANCE_RANK: Record<RoadmapImportance, number> = { REQUIRED: 3, RECOMMENDED: 2, OPTIONAL: 1 };

function plainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function safeId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID.test(value) && !RESERVED_IDS.has(value);
}

/** Strict source-free input guard used at the BFF and service trust boundaries. */
export function isCareerSkillSelections(value: unknown): value is CareerSkillSelection[] {
  if (!Array.isArray(value) || value.length > 100) return false;
  const ids = new Set<string>();
  for (const entry of value) {
    if (!plainRecord(entry)) return false;
    const keys = Object.keys(entry);
    if (keys.some((key) => !['id', 'label', 'priority', 'catalogRef'].includes(key))) return false;
    if (!safeId(entry.id) || ids.has(entry.id) || typeof entry.label !== 'string'
      || entry.label.trim().length === 0 || entry.label.trim().length > 200
      || /[\u0000-\u001f\u007f-\u009f]/u.test(entry.label)
      || entry.label !== entry.label.trim()
      || !['MUST', 'NICE', 'UNSPECIFIED'].includes(String(entry.priority))) return false;
    ids.add(entry.id);
    if (entry.catalogRef !== undefined) {
      if (!plainRecord(entry.catalogRef) || Object.keys(entry.catalogRef).sort().join(',') !== 'id,kind'
        || !safeId(entry.catalogRef.id) || !['ROADMAP', 'ITEM'].includes(String(entry.catalogRef.kind))) return false;
    }
  }
  return true;
}

function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim().replace(/\s+/gu, ' ');
}

function publicRoadmap(roadmap: Roadmap): boolean {
  return roadmap.kind === 'SKILL_BASED' && SUPPORT_STATUSES.has(roadmap.status);
}

function visiblePlacements(roadmap: Roadmap): RoadmapPlacement[] {
  const publicBranches = new Set(roadmap.branches.filter((branch) => SUPPORT_STATUSES.has(branch.status)).map((branch) => branch.id));
  const choices = new Map(roadmap.choiceSets.map((choice) => [choice.id, choice]));
  const availableBranches = new Set(roadmap.choiceSets.flatMap((choice) => choice.candidates.flatMap((candidate) =>
    candidate.kind === 'BRANCH' && publicBranches.has(candidate.branchId) ? [candidate.branchId] : [])));
  return roadmap.placements.filter((placement) => {
    if (placement.branchId && (!publicBranches.has(placement.branchId) || !availableBranches.has(placement.branchId))) return false;
    if (!placement.choiceMembership) return true;
    const choice = choices.get(placement.choiceMembership.choiceSetId);
    const candidate = choice?.candidates.find(({ id }) => id === placement.choiceMembership!.candidateId);
    return candidate?.kind === 'ITEM' ? candidate.itemId === placement.itemId
      : candidate?.kind === 'BRANCH' && candidate.branchId === placement.branchId && publicBranches.has(candidate.branchId);
  });
}

function publicItemIds(dataset: RoadmapDataset, roads: Roadmap[]): Set<string> {
  return new Set(roads.flatMap((roadmap) => visiblePlacements(roadmap).map(({ itemId }) => itemId))
    .filter((id) => dataset.items.some((item) => item.id === id)));
}

function publicNameMatches(label: string, item: RoadmapItem): boolean {
  const needle = normalizeName(label);
  return [item.title, ...(item.aliases ?? [])].some((name) => normalizeName(name) === needle);
}

function routeNameMatches(label: string, roadmap: Roadmap): boolean {
  const names = [roadmap.title, roadmap.slug].map(normalizeName);
  return names.includes(normalizeName(label)) || routeAliasMatches(label, roadmap);
}

function routeExactNameMatches(label: string, roadmap: Roadmap): boolean {
  const names = [roadmap.title, roadmap.slug].map(normalizeName);
  return names.includes(normalizeName(label));
}

function routeAliasMatches(label: string, roadmap: Roadmap): boolean {
  const names = [roadmap.title, roadmap.slug].map(normalizeName);
  return careerSkillRegistryNamesForLabel(label).some((alias) => {
    const normalizedAlias = normalizeName(alias);
    return names.some((name) => ` ${name} `.includes(` ${normalizedAlias} `));
  });
}

function importanceForPriority(priority: CareerPriority): RoadmapImportance {
  return priority === 'NICE' ? 'OPTIONAL' : 'REQUIRED';
}

function stableJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableJsonValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => [key, stableJsonValue(child)]));
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableJsonValue(value));
}

async function careerJsonFingerprint(value: unknown): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(stableJson(value)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function careerNativeDraftFingerprint(actor: string, sourceFingerprint: string, title: string,
  document: PersonalRoadmapDocument, notes: Record<string, string>): Promise<string> {
  return careerJsonFingerprint({ actor, sourceFingerprint, title, document, notes });
}

function publicResourcesForItem(dataset: RoadmapDataset, itemId: string): { mappings: unknown[]; resources: RoadmapResource[] } {
  const mappings = dataset.itemResourceMappings.filter((mapping) => mapping.itemId === itemId && mapping.status === 'REVIEWED')
    .sort((a, b) => a.resourceId.localeCompare(b.resourceId) || stableJson(a).localeCompare(stableJson(b)));
  const resources = mappings.flatMap((mapping) => {
    const resource = dataset.resources.find((candidate) => candidate.id === mapping.resourceId && candidate.reviewStatus === 'REVIEWED');
    return resource ? [resource] : [];
  }).sort((a, b) => a.id.localeCompare(b.id) || stableJson(a).localeCompare(stableJson(b)));
  const visibleIds = new Set(resources.map(({ id }) => id));
  return {
    mappings: mappings.filter(({ resourceId }) => visibleIds.has(resourceId)).map((mapping) => ({
      itemId: mapping.itemId, resourceId: mapping.resourceId, supports: mapping.supports,
      outcomeIds: [...mapping.outcomeIds].sort(), status: mapping.status,
      additionalValue: mapping.additionalValue ?? null,
    })),
    resources,
  };
}

function itemProjection(dataset: RoadmapDataset, item: RoadmapItem, exposureRoadmapIds: string[]) {
  const attached = publicResourcesForItem(dataset, item.id);
  return {
    id: item.id, title: item.title, aliases: [...(item.aliases ?? [])].sort(), tags: [...(item.tags ?? [])].sort(),
    summary: item.summary, content: item.content, resourceMappings: attached.mappings, resources: attached.resources,
    exposureRoadmapIds: [...exposureRoadmapIds].sort(),
  };
}

function roadmapProjection(roadmap: Roadmap, placements: RoadmapPlacement[]) {
  const placementIds = new Set(placements.map(({ id }) => id));
  const activeBranchIds = new Set(roadmap.branches.filter(({ id, status }) => SUPPORT_STATUSES.has(status)
    && roadmap.choiceSets.some((choice) => choice.candidates.some((candidate) => candidate.kind === 'BRANCH' && candidate.branchId === id))).map(({ id }) => id));
  const choiceIds = new Set(roadmap.choiceSets.filter((choice) => !choice.required || choice.candidates.some((candidate) =>
    placements.some((placement) => placement.choiceMembership?.choiceSetId === choice.id && placement.choiceMembership.candidateId === candidate.id))).map(({ id }) => id));
  return {
    id: roadmap.id, slug: roadmap.slug, title: roadmap.title, description: roadmap.description, kind: roadmap.kind, status: roadmap.status,
    scope: roadmap.scope,
    groups: [...roadmap.groups].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    branches: roadmap.branches.filter(({ id }) => activeBranchIds.has(id)).sort((a, b) => a.id.localeCompare(b.id)),
    choiceSets: roadmap.choiceSets.filter(({ id }) => choiceIds.has(id)).sort((a, b) => a.id.localeCompare(b.id)),
    placements: [...placements].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    relations: roadmap.relations.filter((relation) => placementIds.has(relation.fromPlacementId) && placementIds.has(relation.toPlacementId))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function resolveSelection(dataset: RoadmapDataset, selection: CareerSkillSelection, roads: Roadmap[], publicIds: Set<string>): {
  status: CareerSkillSupport; roadmap?: Roadmap; placements: RoadmapPlacement[]; itemIds: string[];
  candidateRoadmapIds: string[]; candidateItemIds: string[];
} {
  if (selection.catalogRef?.kind === 'ROADMAP') {
    const roadmap = dataset.roadmaps.find((candidate) => candidate.id === selection.catalogRef!.id && publicRoadmap(candidate));
    if (!roadmap) throw new TypeError('Selected Skill-based Roadmap is not public');
    if (!routeNameMatches(selection.label, roadmap)) throw new TypeError('Selected Roadmap does not match the reviewed skill');
    const placements = visiblePlacements(roadmap).filter(({ itemId }) => publicIds.has(itemId));
    if (!placements.length) throw new TypeError('Selected Skill-based Roadmap has no public Items');
    return { status: 'FULL_ROADMAP', roadmap, placements, itemIds: [...new Set(placements.map(({ itemId }) => itemId))], candidateRoadmapIds: [roadmap.id], candidateItemIds: [] };
  }

  const selectedItem = selection.catalogRef?.kind === 'ITEM'
    ? dataset.items.find((item) => item.id === selection.catalogRef!.id && publicIds.has(item.id)) : undefined;
  if (selection.catalogRef?.kind === 'ITEM' && (!selectedItem || !publicNameMatches(selection.label, selectedItem))) {
    throw new TypeError('Selected canonical Item is unavailable or does not match the selected skill');
  }
  const names = selectedItem ? [selection.label, selectedItem.title, ...(selectedItem.aliases ?? [])] : [selection.label];
  const exactRoadmaps = roads.filter((roadmap) => names.some(name => routeExactNameMatches(name, roadmap)));
  const matchingRoadmaps = exactRoadmaps.length ? exactRoadmaps
    : roads.filter((roadmap) => names.some(name => routeAliasMatches(name, roadmap)));
  if (matchingRoadmaps.length > 1) {
    return { status: 'AMBIGUOUS', placements: [], itemIds: [], candidateRoadmapIds: matchingRoadmaps.map(({ id }) => id).sort(), candidateItemIds: [] };
  }
  if (matchingRoadmaps.length === 1) {
    const roadmap = matchingRoadmaps[0]!;
    const placements = visiblePlacements(roadmap).filter(({ itemId }) => publicIds.has(itemId));
    if (placements.length) return {
      status: 'FULL_ROADMAP', roadmap, placements,
      itemIds: [...new Set(placements.map(({ itemId }) => itemId))], candidateRoadmapIds: [roadmap.id], candidateItemIds: [],
    };
  }

  if (selectedItem) {
    return { status: 'ITEM_ONLY', placements: [], itemIds: [selectedItem.id], candidateRoadmapIds: [], candidateItemIds: [selectedItem.id] };
  }

  const matchingItems = dataset.items.filter((item) => publicIds.has(item.id) && publicNameMatches(selection.label, item));
  if (matchingItems.length > 1) {
    return { status: 'AMBIGUOUS', placements: [], itemIds: [], candidateRoadmapIds: [], candidateItemIds: matchingItems.map(({ id }) => id).sort() };
  }
  if (matchingItems.length === 1) {
    return { status: 'ITEM_ONLY', placements: [], itemIds: [matchingItems[0]!.id], candidateRoadmapIds: [], candidateItemIds: [matchingItems[0]!.id] };
  }
  return { status: 'UNSUPPORTED', placements: [], itemIds: [], candidateRoadmapIds: [], candidateItemIds: [] };
}

/**
 * Resolves reviewed skills to complete public Skill-based routes. Item bodies are always kept in the shared catalog.
 */
export async function buildCareerSkillComposition(dataset: RoadmapDataset, selections: CareerSkillSelection[]): Promise<CareerSkillComposition> {
  if (!isCareerSkillSelections(selections) || !dataset || !Array.isArray(dataset.roadmaps)
    || !Array.isArray(dataset.items) || !Array.isArray(dataset.resources) || !Array.isArray(dataset.itemResourceMappings)) {
    throw new TypeError('Invalid career skill composition input');
  }
  const allPublicRoadmaps = dataset.roadmaps.filter((roadmap) => SUPPORT_STATUSES.has(roadmap.status));
  const roads = allPublicRoadmaps.filter(publicRoadmap);
  const publicIds = publicItemIds(dataset, allPublicRoadmaps);
  const itemExposureRoadmaps = new Map<string, string[]>();
  for (const roadmap of allPublicRoadmaps) {
    for (const { itemId } of visiblePlacements(roadmap)) {
      const ids = itemExposureRoadmaps.get(itemId) ?? [];
      if (!ids.includes(roadmap.id)) ids.push(roadmap.id);
      itemExposureRoadmaps.set(itemId, ids);
    }
  }
  const groupsById = new Map<string, CareerSkillCompositionGroup>();
  const outcomes: CareerSkillOutcome[] = [];
  const resolutionFacts: Array<{ skillId: string; status: CareerSkillSupport; roadmapId: string | null; itemIds: string[]; candidateRoadmapIds: string[]; candidateItemIds: string[] }> = [];
  const itemAccumulator = new Map<string, CareerSkillCanonicalItem>();
  const itemOrder: string[] = [];
  const selectedRoutes = new Map<string, { roadmap: Roadmap; placements: RoadmapPlacement[] }>();

  for (const selection of selections) {
    const resolution = resolveSelection(dataset, selection, roads, publicIds);
    resolutionFacts.push({
      skillId: selection.id, status: resolution.status, roadmapId: resolution.roadmap?.id ?? null,
      itemIds: resolution.itemIds, candidateRoadmapIds: resolution.candidateRoadmapIds, candidateItemIds: resolution.candidateItemIds,
    });
    const groupId = resolution.roadmap ? `skill.${resolution.roadmap.id}` : resolution.itemIds.length ? `item.${resolution.itemIds[0]}` : undefined;
    if (groupId && !groupsById.has(groupId)) groupsById.set(groupId, {
      id: groupId,
      title: resolution.roadmap?.title ?? dataset.items.find(({ id }) => id === resolution.itemIds[0])!.title,
      ...(resolution.roadmap ? { roadmapId: resolution.roadmap.id } : {}),
      itemIds: [...resolution.itemIds],
    });
    else if (groupId) {
      const group = groupsById.get(groupId)!;
      group.itemIds = [...new Set([...group.itemIds, ...resolution.itemIds])];
    }

    if (resolution.roadmap) selectedRoutes.set(resolution.roadmap.id, { roadmap: resolution.roadmap, placements: resolution.placements });
    const reason = resolution.status === 'FULL_ROADMAP' ? 'Tất cả mục công khai trong lộ trình kỹ năng NexEdu được đưa vào.'
      : resolution.status === 'ITEM_ONLY' ? 'NexEdu có mục kiến thức phù hợp nhưng chưa có lộ trình kỹ năng đầy đủ.'
        : resolution.status === 'AMBIGUOUS' ? 'Có nhiều kết quả trùng tên; hãy chọn một kỹ năng cụ thể trong danh mục NexEdu.'
          : 'Danh mục NexEdu chưa có nội dung công khai cho kỹ năng này.';
    outcomes.push({
      skillId: selection.id, label: selection.label, priority: selection.priority,
      status: resolution.status,
      ...(resolution.roadmap ? { roadmapId: resolution.roadmap.id } : {}),
      itemIds: [...resolution.itemIds], reason,
    });

    if (!groupId) continue;
    const importance = importanceForPriority(selection.priority);
    for (const itemId of resolution.itemIds) {
      if (!itemAccumulator.has(itemId)) {
        itemOrder.push(itemId);
        itemAccumulator.set(itemId, {
          itemId, groupId, importance, intent: 'LEARN',
          sourceSkillIds: [], sourceRoadmapIds: [],
        });
      }
      const aggregate = itemAccumulator.get(itemId)!;
      if (!aggregate.sourceSkillIds.includes(selection.id)) aggregate.sourceSkillIds.push(selection.id);
      if (resolution.roadmap && !aggregate.sourceRoadmapIds.includes(resolution.roadmap.id)) aggregate.sourceRoadmapIds.push(resolution.roadmap.id);
      if (IMPORTANCE_RANK[importance] > IMPORTANCE_RANK[aggregate.importance]) aggregate.importance = importance;
    }
  }

  const itemById = new Map(dataset.items.map((item) => [item.id, item]));
  const catalogProjection = {
    groups: [...groupsById.values()],
    canonicalItems: itemOrder.map((id) => itemAccumulator.get(id)),
    selections: selections.map(({ id, label, priority, catalogRef }) => ({
      id, label, priority, catalogRef: catalogRef ? { kind: catalogRef.kind, id: catalogRef.id } : null,
    })),
    outcomes: resolutionFacts,
    routes: [...selectedRoutes.values()].map(({ roadmap, placements }) => roadmapProjection(roadmap, placements)).sort((a, b) => a.id.localeCompare(b.id)),
    items: itemOrder.map((id) => itemById.get(id)).filter((item): item is RoadmapItem => Boolean(item))
      .map((item) => itemProjection(dataset, item, itemExposureRoadmaps.get(item.id) ?? [])).sort((a, b) => a.id.localeCompare(b.id)),
    unresolved: outcomes.filter(({ status }) => status === 'UNSUPPORTED' || status === 'AMBIGUOUS')
      .map(({ skillId, status }) => ({ skillId, status })),
  };
  const fingerprint = await careerJsonFingerprint(catalogProjection);

  return {
    fingerprint,
    groups: [...groupsById.values()],
    outcomes,
    canonicalItems: itemOrder.map((itemId) => itemAccumulator.get(itemId)!).map((item) => ({
      ...item, sourceSkillIds: [...item.sourceSkillIds].sort(), sourceRoadmapIds: [...item.sourceRoadmapIds].sort(),
    })),
  };
}
