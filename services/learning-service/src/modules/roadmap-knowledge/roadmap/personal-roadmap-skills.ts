import { buildCareerSkillComposition, careerNativeDraftFingerprint, careerNativeDraftSchema, careerScopeReference, careerSkillIdentity, isCareerSkillSelections, personalPlacementId,
  resolveCareerSkillItems, validCareerSkillLabel, validatePersonalRoadmapDocument } from '@lms/types';
import type { CareerNativeDraft, CareerSkillComposition, CareerSkillSelection, PersonalRoadmapDocument, RoadmapCatalogSnapshot, RoadmapDataset } from '@lms/types';
import { PersonalRoadmapError, personalFingerprint, PERSONAL_UUID } from './personal-roadmap-command.js';
import { personalOrigin } from './personal-roadmap-structure.js';

export interface SkillsCreateDraftInput { commandId: string; title?: string; skills: CareerSkillSelection[]; excludedCanonicalItemIds?: string[] }
export interface SkillsCreateRecipe { commandId: string; title: string; mode: 'SKILLS'; skills: CareerSkillSelection[];
  sourceFingerprint: string; excludedCanonicalItemIds?: string[] }
export interface PreparedSkillsCreate {
  recipe: SkillsCreateRecipe;
  recipeHash: string;
  sourceFingerprint: string;
  projection: { title: string; status: 'ACTIVE'; revision: 1; sourceRoadmapId: null; document: PersonalRoadmapDocument; learningState: {
    cursorPlacementId: null; selectedChoices: Record<string, string>; skippedPlacementIds: string[]; notes: Record<string, string>; privateStatuses: Record<string, never>;
  } };
  effectiveHash: string;
  documentHash: string;
  initStateHash: string;
  publicSources: { roadmapIds: string[]; itemIds: string[] };
  impacts: CareerSkillComposition['outcomes'];
  gaps: CareerSkillComposition['outcomes'];
  pruning?: { removedItems: { itemId: string; title: string; reason: 'EXCLUDED_BY_REQUEST' }[] };
}
export interface AppendedSkillRoadmapDocument {
  document: PersonalRoadmapDocument;
  addedItems: { itemId: string; title: string; groupTitle: string }[];
  skippedExistingCount: number;
}

function fail(code: string, status: number, message: string): never { throw new PersonalRoadmapError(code, status, message); }

export async function resolvePersonalSkills(catalog: RoadmapCatalogSnapshot, skills: CareerSkillSelection[]): Promise<CareerSkillComposition> {
  try { return await buildCareerSkillComposition(catalog.dataset, skills); }
  catch (error) {
    if (error instanceof TypeError) throw new PersonalRoadmapError('SOURCE_CHANGED', 409, 'Selected catalog content is unavailable; review your skills and retry');
    throw error;
  }
}

export function composePersonalSkills(catalog: RoadmapCatalogSnapshot, composition: CareerSkillComposition): PersonalRoadmapDocument {
  const document: PersonalRoadmapDocument = {
    planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [],
    skillSources: composition.outcomes.map(outcome => ({ id: outcome.skillId, label: outcome.label, support: outcome.status,
      ...(outcome.roadmapId ? { roadmapId: outcome.roadmapId } : {}), itemIds: outcome.itemIds })),
  };
  const usedGroups = new Set(composition.canonicalItems.map(item => item.groupId));
  document.groups = composition.groups.filter(group => usedGroups.has(group.id)).map((group, order) => ({ id: group.id, title: group.title.slice(0, 200), order }));
  for (const [order, item] of composition.canonicalItems.entries()) {
    const roadmap = catalog.dataset.roadmaps.find(roadmap => item.sourceRoadmapIds.includes(roadmap.id) && roadmap.placements.some(p => p.itemId === item.itemId))
      ?? catalog.dataset.roadmaps.find(roadmap => roadmap.placements.some(p => p.itemId === item.itemId));
    const placement = roadmap?.placements.find(p => p.itemId === item.itemId);
    if (!roadmap || !placement) fail('SOURCE_CHANGED', 409, 'Canonical source is no longer available');
    const ref = { kind: 'CANONICAL' as const, itemId: item.itemId };
    document.placements.push({ id: personalPlacementId(ref), ref, groupId: item.groupId, order, importance: item.importance,
      context: `Kỹ năng: ${composition.outcomes.filter(outcome => item.sourceSkillIds.includes(outcome.skillId)).map(outcome => outcome.label).join(', ')}`.slice(0, 5000),
      origin: personalOrigin(roadmap, placement.id) });
  }
  // Independent templates can prescribe conflicting order; retain prerequisite advice in each origin instead of inventing a merged DAG.
  return document;
}

const STAGE_TITLE_BY_CATEGORY: Record<string, string> = {
  LANGUAGE: 'Nền tảng & Ngôn ngữ cốt lõi',
  KNOWLEDGE: 'Kiến thức nền & Thiết kế hệ thống',
  FRAMEWORK_RUNTIME: 'Framework & Phát triển ứng dụng',
  DATABASE: 'Cơ sở dữ liệu & Lưu trữ',
  CLOUD_DEVOPS: 'Hạ tầng, Cloud & Vận hành',
  AI_DATA: 'Dữ liệu & AI / Machine Learning',
  TOOLS: 'Công cụ & Quy trình phát triển',
  OTHER: 'Kỹ năng bổ trợ',
};

const STAGE_CATEGORY_ORDER = new Map(Object.values(STAGE_TITLE_BY_CATEGORY).map((title, index) => [title, index]));
const CAREER_PRIORITY_ORDER: Record<CareerSkillSelection['priority'], number> = { MUST: 0, UNSPECIFIED: 1, NICE: 2 };
const CAREER_IMPORTANCE_ORDER = { REQUIRED: 0, RECOMMENDED: 1, OPTIONAL: 2 } as const;
const UNSUPPORTED_STAGE_TITLE = 'Kỹ năng cần bổ sung / Tự tìm hiểu';

function normalizeStageLookup(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/gu, ' ');
}

function resolveStageTitle(
  label: string,
  category: string,
  hasContent: boolean,
  suggestions: Array<{ title: string; skillLabels: string[] }> | undefined,
): string {
  if (!hasContent) return UNSUPPORTED_STAGE_TITLE;
  const normalizedLabel = normalizeStageLookup(label);
  const canonicalKey = careerSkillIdentity(label).skillKey;
  const matched = suggestions?.find((stage) =>
    stage.title.trim() && stage.skillLabels.some((candidate) => {
      const candidateNorm = normalizeStageLookup(candidate);
      return candidateNorm === normalizedLabel || careerSkillIdentity(candidate).skillKey === canonicalKey;
    }),
  );
  if (matched) return matched.title.trim().slice(0, 200);
  return STAGE_TITLE_BY_CATEGORY[category] ?? STAGE_TITLE_BY_CATEGORY.OTHER!;
}

export async function prepareCareerDraft(catalog: RoadmapCatalogSnapshot, actor: string, title: string, skills: CareerSkillSelection[], draft: CareerNativeDraft) {
  if (!careerNativeDraftSchema.safeParse(draft).success || !isCareerSkillSelections(skills) || !skills.length
    || !skills.every(({ label }) => validCareerSkillLabel(label))) fail('INVALID_INPUT', 400, 'Invalid reviewed skills');
  const skillIds = new Set(skills.map(({ id }) => id));
  const canonicalSkillKeys = new Set(skills.map(({ label }) => careerSkillIdentity(label).skillKey));
  if (canonicalSkillKeys.size !== skills.length || [...Object.keys(draft.itemPreferences ?? {}), ...Object.keys(draft.scopeReferences ?? {}),
    ...(draft.reviewSkillIds ?? [])].some((id) => !skillIds.has(id))) {
    fail('INVALID_INPUT', 400, 'Invalid reviewed skill references');
  }
  const dataset = catalog.dataset;
  const publicRoutes = dataset.roadmaps.filter(({ status }) => status === 'SUPPORTED' || status === 'PREVIEW')
    .sort((a, b) => Number(b.status === 'SUPPORTED') - Number(a.status === 'SUPPORTED') || a.id.localeCompare(b.id));
  const items = new Map(dataset.items.map((item) => [item.id, item]));
  const exposures = publicRoutes.flatMap((roadmap) => roadmap.placements.filter((placement) => !placement.branchId
    || roadmap.branches.some(({ id, status }) => id === placement.branchId && (status === 'SUPPORTED' || status === 'PREVIEW')))
    .map((placement) => ({ roadmap, placement })));
  const document: PersonalRoadmapDocument = {
    planNote: '', groups: [], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [], skillSources: [],
    careerSource: { version: 2, sourceKinds: [...draft.sourceKinds].sort() },
  };
  const stageGroups = new Map<string, { id: string; title: string; itemIds: Set<string>; order: number; priority: CareerSkillSelection['priority'] }>();
  const outcomes: CareerSkillComposition['outcomes'] = [];
  const canonical = new Map<string, CareerSkillComposition['canonicalItems'][number]>();
  const originFacts = new Map<string, unknown>();

  function ensureStageGroup(stageTitle: string, priority: CareerSkillSelection['priority']) {
    const normalizedKey = normalizeStageLookup(stageTitle);
    const existing = stageGroups.get(normalizedKey);
    if (existing) {
      if (CAREER_PRIORITY_ORDER[priority] < CAREER_PRIORITY_ORDER[existing.priority]) existing.priority = priority;
      return existing;
    }
    const id = `stage.${personalFingerprint(['career.stage', normalizedKey]).slice(0, 24)}`;
    const entry = { id, title: stageTitle.slice(0, 200), itemIds: new Set<string>(), order: document.groups.length, priority };
    document.groups.push({ id, title: entry.title, order: entry.order });
    stageGroups.set(normalizedKey, entry);
    return entry;
  }

  for (const skill of skills) {
    const identity = careerSkillIdentity(skill.label);
    const key = personalFingerprint(['career.skill', identity.skillKey]);
    const unscoped = resolveCareerSkillItems(dataset, skill.label);
    const allowed = resolveCareerSkillItems(dataset, skill.label, undefined, true);
    const scopeReferences = draft.scopeReferences?.[skill.id] ?? [];
    const scoped = scopeReferences.map((scope) => {
      const text = [scope.level?.toLowerCase(), ...scope.terms].filter(Boolean).join(' ');
      const current = careerScopeReference(dataset, skill.label, text);
      if (current.terms.length !== scope.terms.length) fail('SOURCE_CHANGED', 409, 'The reviewed scope changed');
      if (!text) return { status: 'UNSUPPORTED', itemIds: [] as string[] };
      const mapping = resolveCareerSkillItems(dataset, skill.label, text);
      return scope.unmapped && mapping.status === 'EXACT' ? { ...mapping, status: 'PARTIAL' } : mapping;
    });
    const mapping = scoped.length ? { status: scoped.every(({ status }) => status === 'EXACT') ? 'EXACT' : 'PARTIAL',
      itemIds: [...new Set(scoped.flatMap(({ itemIds }) => itemIds))] } : unscoped;
    const preferred = draft.itemPreferences?.[skill.id];
    const selectedRoute = skill.catalogRef?.kind === 'ROADMAP' ? publicRoutes.find(({ id }) => id === skill.catalogRef!.id) : undefined;
    if (skill.catalogRef?.kind === 'ROADMAP' && (!selectedRoute || selectedRoute.kind !== 'SKILL_BASED'
      || careerSkillIdentity(selectedRoute.title).skillKey !== identity.skillKey)) fail('SOURCE_CHANGED', 409, 'The reviewed skill roadmap changed');
    const explicitItem = skill.catalogRef?.kind === 'ITEM' ? skill.catalogRef.id : undefined;
    const itemIds = [...(preferred ?? (explicitItem ? [explicitItem] : mapping.itemIds))];
    if (itemIds.some((id) => !allowed.itemIds.includes(id) || scoped.length > 0 && !mapping.itemIds.includes(id)) || explicitItem && !allowed.itemIds.includes(explicitItem)) {
      fail('SOURCE_CHANGED', 409, 'The selected catalog item changed');
    }
    const coverage = itemIds.length === 0 ? 'UNSUPPORTED'
      : mapping.status === 'EXACT' && itemIds.every((id) => mapping.itemIds.includes(id)) && !preferred ? 'FULL' : 'PARTIAL';
    const status = itemIds.length ? 'ITEM_ONLY' : 'UNSUPPORTED';
    const importance = skill.priority === 'MUST' ? 'REQUIRED' : skill.priority === 'NICE' ? 'OPTIONAL' : 'RECOMMENDED';
    const context = draft.reviewSkillIds?.includes(skill.id) ? 'Ôn tập theo lựa chọn của bạn.' : '';
    outcomes.push({ skillId: skill.id, label: identity.label, priority: skill.priority, status, scopeCoverage: coverage, itemIds,
      ...(selectedRoute ? { roadmapId: selectedRoute.id } : {}),
      reason: coverage === 'FULL' ? 'Có nội dung cho kỹ năng này.' : coverage === 'PARTIAL' ? 'Có nội dung phù hợp một phần với lựa chọn.' : 'Chưa có nội dung phù hợp.' });
    document.skillSources!.push({ id: skill.id, label: identity.label, support: status, itemIds, ...(selectedRoute ? { roadmapId: selectedRoute.id } : {}) });

    const stageTitle = resolveStageTitle(identity.label, identity.category, itemIds.length > 0, draft.stageSuggestions);

    if (!itemIds.length) {
      const stageGroup = ensureStageGroup(stageTitle, skill.priority);
      const id = `${key.slice(0, 8)}-${key.slice(8, 12)}-5${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`;
      const ref = { kind: 'PRIVATE' as const, privateItemId: id };
      document.privateItems.push({ id, title: identity.label, description: '', purpose: 'UNSUPPORTED_SKILL' });
      document.placements.push({
        id: personalPlacementId(ref),
        ref,
        groupId: stageGroup.id,
        order: document.placements.filter((entry) => entry.groupId === stageGroup.id).length,
        importance,
        context: '',
      });
      continue;
    }

    const origins = itemIds.flatMap((itemId) => {
      const available = exposures.filter(({ placement }) => placement.itemId === itemId);
      const primary = available.find(({ roadmap }) => roadmap.id === selectedRoute?.id)
        ?? available.find(({ roadmap }) => roadmap.kind === 'SKILL_BASED' && careerSkillIdentity(roadmap.title).skillKey === identity.skillKey)
        ?? available[0];
      return primary ? [{ ...primary, itemId, available }] : [];
    }).sort((a, b) => (a.roadmap.groups.find(({ id }) => id === a.placement.groupId)?.order ?? 0)
      - (b.roadmap.groups.find(({ id }) => id === b.placement.groupId)?.order ?? 0) || a.placement.order - b.placement.order || a.itemId.localeCompare(b.itemId));

    for (const { roadmap, placement, itemId, available } of origins) {
      const sourceRoadmapIds = [...new Set(available.map((entry) => entry.roadmap.id))].sort();
      const prior = canonical.get(itemId);
      if (prior) {
        prior.sourceSkillIds.push(skill.id);
        if (!context && prior.intent === 'REVIEW') {
          prior.intent = 'LEARN';
          const shared = document.placements.find(({ ref }) => ref.kind === 'CANONICAL' && ref.itemId === itemId);
          if (shared) shared.context = '';
        }
        const priorGroup = [...stageGroups.values()].find(({ id }) => id === prior.groupId);
        if (priorGroup && CAREER_PRIORITY_ORDER[skill.priority] < CAREER_PRIORITY_ORDER[priorGroup.priority]) priorGroup.priority = skill.priority;
        if (CAREER_IMPORTANCE_ORDER[importance] < CAREER_IMPORTANCE_ORDER[prior.importance]) {
          prior.importance = importance;
          const priorPlacement = document.placements.find(({ ref }) => ref.kind === 'CANONICAL' && ref.itemId === itemId);
          if (priorPlacement) priorPlacement.importance = importance;
        }
        continue;
      }
      const sourceGroup = roadmap.groups.find(({ id }) => id === placement.groupId);
      const stageGroup = ensureStageGroup(stageTitle, skill.priority);
      stageGroup.itemIds.add(itemId);
      canonical.set(itemId, { itemId, groupId: stageGroup.id, importance, intent: context ? 'REVIEW' : 'LEARN', sourceSkillIds: [skill.id], sourceRoadmapIds });
      const ref = { kind: 'CANONICAL' as const, itemId };
      const origin = personalOrigin(roadmap, placement.id);
      document.placements.push({
        id: personalPlacementId(ref),
        ref,
        groupId: stageGroup.id,
        order: document.placements.filter((entry) => entry.groupId === stageGroup.id).length,
        importance,
        context,
        origin,
      });
      const mappings = dataset.itemResourceMappings.filter((mapping) => mapping.itemId === itemId && mapping.status === 'REVIEWED');
      const relevantResources = new Set(mappings.map(({ resourceId }) => resourceId));
      originFacts.set(itemId, { item: items.get(itemId), origin, sourceRoadmapIds, group: sourceGroup, mappings,
        resources: dataset.resources.filter(({ id }) => relevantResources.has(id)) });
    }
  }
  const groups: CareerSkillComposition['groups'] = [...stageGroups.values()].map((entry) => ({
    id: entry.id,
    title: entry.title,
    itemIds: [...entry.itemIds],
  }));

  const canonicalPlacements = new Map(document.placements.flatMap((entry) => entry.ref.kind === 'CANONICAL' ? [[entry.ref.itemId, entry]] : []));
  const outgoing = new Map<string, Set<string>>();
  function reaches(from: string, to: string, seen = new Set<string>()): boolean {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return [...(outgoing.get(from) ?? [])].some((id) => reaches(id, to, seen));
  }
  for (const entry of document.placements) {
    for (const prerequisite of entry.origin?.prerequisites ?? []) {
      const prior = canonicalPlacements.get(prerequisite.itemId);
      if (!prior || reaches(entry.id, prior.id) || outgoing.get(prior.id)?.has(entry.id)) continue;
      const next = outgoing.get(prior.id) ?? new Set<string>();
      next.add(entry.id);
      outgoing.set(prior.id, next);
      document.relations.push({ id: `career.edge.${personalFingerprint([prior.id, entry.id]).slice(0, 24)}`, type: 'RECOMMENDED_BEFORE',
        fromPlacementId: prior.id, toPlacementId: entry.id, reason: prerequisite.reason });
    }
  }
  const sourceFingerprint = personalFingerprint({ policy: 2, outcomes, origins: [...originFacts], relations: document.relations });
  const removed = new Set(draft.removedPlacements ?? []);
  const placementIds = new Set(document.placements.map(({ id }) => id));
  const groupIds = new Set(document.groups.map(({ id }) => id));
  if ([...removed, ...(draft.placementOrder ?? [])].some((id) => !placementIds.has(id)) || (draft.sectionOrder ?? []).some((id) => !groupIds.has(id))) {
    fail('SOURCE_CHANGED', 409, 'The reviewed roadmap items changed');
  }
  document.placements = document.placements.filter(({ id }) => !removed.has(id));
  const usedGroupIds = new Set(document.placements.map(({ groupId }) => groupId));
  document.groups = document.groups.filter((group) => usedGroupIds.has(group.id));
  document.relations = document.relations.filter((edge) => !removed.has(edge.fromPlacementId) && !removed.has(edge.toPlacementId));
  const privateIds = new Set(document.placements.flatMap(({ ref }) => ref.kind === 'PRIVATE' ? [ref.privateItemId] : []));
  document.privateItems = document.privateItems.filter(({ id }) => privateIds.has(id));
  for (const source of document.skillSources!) source.itemIds = source.itemIds.filter((id) => !removed.has(canonicalPlacements.get(id)?.id ?? ''));

  function orderBy<T extends { id: string; order: number }>(values: T[], manual: string[] = [], bucket: (value: T) => string) {
    const positions = new Map(manual.map((id, index) => [id, index]));
    values.sort((a, b) => (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER));
    const counts = new Map<string, number>();
    for (const entry of values) {
      const id = bucket(entry);
      entry.order = counts.get(id) ?? 0;
      counts.set(id, entry.order + 1);
    }
  }
  if (!draft.sectionOrder?.length) {
    document.groups.sort((a, b) => {
      const unsupportedOrder = Number(a.title === UNSUPPORTED_STAGE_TITLE) - Number(b.title === UNSUPPORTED_STAGE_TITLE);
      if (unsupportedOrder) return unsupportedOrder;
      if (draft.stageSuggestions?.length) {
        const order = (title: string) => {
          const index = draft.stageSuggestions!.findIndex((stage) => normalizeStageLookup(stage.title) === normalizeStageLookup(title));
          return index < 0 ? Number.MAX_SAFE_INTEGER : index;
        };
        return order(a.title) - order(b.title);
      }
      const priorityOrder = CAREER_PRIORITY_ORDER[stageGroups.get(normalizeStageLookup(a.title))!.priority]
        - CAREER_PRIORITY_ORDER[stageGroups.get(normalizeStageLookup(b.title))!.priority];
      return priorityOrder || (STAGE_CATEGORY_ORDER.get(a.title) ?? Number.MAX_SAFE_INTEGER)
        - (STAGE_CATEGORY_ORDER.get(b.title) ?? Number.MAX_SAFE_INTEGER);
    });
  }
  orderBy(document.groups, draft.sectionOrder, (entry) => entry.parentId ?? '');
  orderBy(document.placements, draft.placementOrder, () => '');
  const notes: Record<string, string> = {};
  const placeholders = new Set(document.placements.filter(({ ref }) => ref.kind === 'PRIVATE').map(({ id }) => id));
  for (const [id, note] of Object.entries(draft.placeholderNotes ?? {})) {
    if (!placeholders.has(id)) fail('SOURCE_CHANGED', 409, 'The skill placeholder changed');
    if (note.trim()) notes[id] = note.trim();
  }
  const validation = validatePersonalRoadmapDocument(document);
  if (validation.errors.length) fail(validation.errors.some((error) => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH', 400, validation.errors[0]!.reason);
  return { document, notes, sourceFingerprint, draftFingerprint: await careerNativeDraftFingerprint(actor, sourceFingerprint, title, document, notes),
    skillComposition: { fingerprint: sourceFingerprint, groups, outcomes, canonicalItems: [...canonical.values()] } satisfies CareerSkillComposition };
}

export function appendSkillRoadmapDocument(base: PersonalRoadmapDocument, addition: PersonalRoadmapDocument,
  dataset: RoadmapDataset, commandId: string): AppendedSkillRoadmapDocument {
  if (!PERSONAL_UUID.test(commandId)) fail('INVALID_INPUT', 400, 'Invalid append command');
  const document = structuredClone(base);
  const items = new Map(dataset.items.map(item => [item.id, item.title]));
  const sourceGroups = new Map(addition.groups.map(group => [group.id, group]));
  const existingItems = new Set(document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []));
  const kept = new Map<string, typeof addition.placements>();
  const addedItems: AppendedSkillRoadmapDocument['addedItems'] = [];
  let skippedExistingCount = 0;

  for (const placement of addition.placements) {
    if (placement.ref.kind !== 'CANONICAL') fail('OUTSIDE_SCOPE', 403, 'Only public Skill roadmap items can be appended');
    const itemId = placement.ref.itemId;
    if (existingItems.has(itemId)) { skippedExistingCount++; continue; }
    const title = items.get(itemId);
    const group = sourceGroups.get(placement.groupId);
    if (!title || !group) fail('SOURCE_CHANGED', 409, 'Selected Skill content is no longer available');
    existingItems.add(itemId);
    const rows = kept.get(group.id) ?? [];
    rows.push(placement);
    kept.set(group.id, rows);
    addedItems.push({ itemId, title, groupTitle: group.title });
  }

  const existingGroupIds = new Set(document.groups.map(group => group.id));
  const rootGroups = document.groups.filter(group => !group.parentId);
  const groupIds = new Map<string, string>();
  let nextGroupOrder = Math.max(-1, ...rootGroups.map(group => group.order)) + 1;
  for (const group of [...sourceGroups.values()].sort((a, b) => a.order - b.order)) {
    if (!kept.has(group.id)) continue;
    let suffix = groupIds.size;
    let id = `append.${commandId}.${suffix}`;
    while (existingGroupIds.has(id)) id = `append.${commandId}.${++suffix}`;
    existingGroupIds.add(id);
    groupIds.set(group.id, id);
    document.groups.push({ id, title: group.title, order: nextGroupOrder++ });
  }

  let nextPlacementOrder = Math.max(-1, ...document.placements.map(placement => placement.order)) + 1;
  for (const group of [...sourceGroups.values()].sort((a, b) => a.order - b.order)) {
    const destinationId = groupIds.get(group.id);
    if (!destinationId) continue;
    for (const placement of kept.get(group.id) ?? []) document.placements.push({ ...placement, groupId: destinationId, order: nextPlacementOrder++ });
  }

  const errors = validatePersonalRoadmapDocument(document).errors;
  if (errors.length) fail(errors.some(error => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH', 400, errors[0]!.reason);
  return { document, addedItems, skippedExistingCount };
}

export async function prepareSkillsCreate(catalog: RoadmapCatalogSnapshot, input: SkillsCreateDraftInput): Promise<PreparedSkillsCreate> {
  if (!PERSONAL_UUID.test(input.commandId) || !isCareerSkillSelections(input.skills)) fail('INVALID_INPUT', 400, 'Invalid skill composition');
  const title = typeof input.title === 'string' ? input.title.trim() : input.skills.length
    ? `Lộ trình ${input.skills.slice(0, 3).map(skill => skill.label).join(' · ')}`.slice(0, 200) : 'My Roadmap';
  if (!title || title.length > 200 || /[\u0000-\u001f\u007f]/u.test(title)) fail('INVALID_INPUT', 400, 'Plan title must contain 1 to 200 characters');
  const composition = await resolvePersonalSkills(catalog, input.skills);
  const excluded = [...new Set(input.excludedCanonicalItemIds ?? [])].sort();
  let pruning: PreparedSkillsCreate['pruning'];
  if (excluded.length) {
    const excludedIds = new Set(excluded);
    const selectedItems = new Set(composition.canonicalItems.map(item => item.itemId));
    if (excluded.length > 100 || excluded.some(id => !selectedItems.has(id))
      || composition.outcomes.some(outcome => outcome.itemIds.length && outcome.itemIds.every(id => excludedIds.has(id)))) {
      fail('INVALID_INPUT', 400, 'Exclusions must belong to the selected Skills and keep content in each Skill');
    }
    for (const { roadmapId } of composition.outcomes) {
      const roadmap = catalog.dataset.roadmaps.find(source => source.id === roadmapId);
      if (!roadmap) continue;
      const itemByPlacement = new Map(roadmap.placements.map(placement => [placement.id, placement.itemId]));
      if (roadmap.relations.some(edge => edge.type === 'PREREQUISITE'
        && excludedIds.has(itemByPlacement.get(edge.fromPlacementId) ?? '')
        && selectedItems.has(itemByPlacement.get(edge.toPlacementId) ?? '')
        && !excludedIds.has(itemByPlacement.get(edge.toPlacementId) ?? ''))) {
        fail('INVALID_INPUT', 400, 'A remaining Item requires an excluded prerequisite');
      }
    }
    pruning = { removedItems: excluded.map(itemId => ({
      itemId, title: catalog.dataset.items.find(item => item.id === itemId)!.title, reason: 'EXCLUDED_BY_REQUEST',
    })) };
    composition.canonicalItems = composition.canonicalItems.filter(item => !excludedIds.has(item.itemId));
    for (const outcome of composition.outcomes) outcome.itemIds = outcome.itemIds.filter(id => !excludedIds.has(id));
  }
  const document = composePersonalSkills(catalog, composition);
  if (!document.placements.length) fail('INVALID_INPUT', 400, 'Select at least one skill with NexEdu learning content');
  const validation = validatePersonalRoadmapDocument(document);
  if (validation.errors.length) fail(validation.errors.some(error => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH', 400, validation.errors[0]!.reason);
  const learningState: PreparedSkillsCreate['projection']['learningState'] = { cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [], notes: {}, privateStatuses: {} };
  const recipe: SkillsCreateRecipe = { commandId: input.commandId, title, mode: 'SKILLS', skills: structuredClone(input.skills),
    sourceFingerprint: composition.fingerprint, ...(excluded.length ? { excludedCanonicalItemIds: excluded } : {}) };
  const projection = { title, status: 'ACTIVE' as const, revision: 1 as const, sourceRoadmapId: null, document, learningState };
  const documentHash = personalFingerprint(document);
  const initStateHash = personalFingerprint(learningState);
  return {
    recipe, recipeHash: personalFingerprint(recipe), sourceFingerprint: composition.fingerprint, projection,
    effectiveHash: personalFingerprint({ sourceFingerprint: composition.fingerprint, projection }), documentHash, initStateHash,
    publicSources: { roadmapIds: [...new Set(composition.outcomes.flatMap(outcome => outcome.roadmapId ? [outcome.roadmapId] : []))].sort(),
      itemIds: [...new Set(composition.outcomes.flatMap(outcome => outcome.itemIds))].sort() },
    impacts: composition.outcomes, gaps: composition.outcomes.filter(outcome => outcome.status !== 'FULL_ROADMAP'),
    ...(pruning ? { pruning } : {}),
  };
}
