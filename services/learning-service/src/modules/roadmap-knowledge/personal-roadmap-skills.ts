import { buildCareerSkillComposition, isCareerSkillSelections, personalPlacementId, validatePersonalRoadmapDocument } from '@lms/types';
import type { CareerSkillComposition, CareerSkillSelection, PersonalRoadmapDocument, RoadmapCatalogSnapshot, RoadmapDataset } from '@lms/types';
import { PersonalRoadmapError, personalFingerprint, PERSONAL_UUID } from './personal-roadmap-command.js';
import { personalOrigin } from './personal-roadmap-structure.js';

export interface SkillsCreateDraftInput { commandId: string; title?: string; skills: CareerSkillSelection[] }
export interface SkillsCreateRecipe { commandId: string; title: string; mode: 'SKILLS'; skills: CareerSkillSelection[]; sourceFingerprint: string }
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
  const document = composePersonalSkills(catalog, composition);
  if (!document.placements.length) fail('INVALID_INPUT', 400, 'Select at least one skill with NexEdu learning content');
  const validation = validatePersonalRoadmapDocument(document);
  if (validation.errors.length) fail(validation.errors.some(error => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH', 400, validation.errors[0]!.reason);
  const learningState: PreparedSkillsCreate['projection']['learningState'] = { cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [], notes: {}, privateStatuses: {} };
  const recipe: SkillsCreateRecipe = { commandId: input.commandId, title, mode: 'SKILLS', skills: structuredClone(input.skills), sourceFingerprint: composition.fingerprint };
  const projection = { title, status: 'ACTIVE' as const, revision: 1 as const, sourceRoadmapId: null, document, learningState };
  const documentHash = personalFingerprint(document);
  const initStateHash = personalFingerprint(learningState);
  return {
    recipe, recipeHash: personalFingerprint(recipe), sourceFingerprint: composition.fingerprint, projection,
    effectiveHash: personalFingerprint({ sourceFingerprint: composition.fingerprint, projection }), documentHash, initStateHash,
    publicSources: { roadmapIds: [...new Set(composition.outcomes.flatMap(outcome => outcome.roadmapId ? [outcome.roadmapId] : []))].sort(),
      itemIds: [...new Set(composition.outcomes.flatMap(outcome => outcome.itemIds))].sort() },
    impacts: composition.outcomes, gaps: composition.outcomes.filter(outcome => outcome.status !== 'FULL_ROADMAP'),
  };
}
