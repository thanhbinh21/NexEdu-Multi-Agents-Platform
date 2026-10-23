import { buildCareerSkillComposition, isCareerSkillSelections, personalPlacementId, validatePersonalRoadmapDocument } from '@lms/types';
import type { CareerSkillComposition, CareerSkillSelection, PersonalRoadmapDocument, RoadmapCatalogSnapshot } from '@lms/types';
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
