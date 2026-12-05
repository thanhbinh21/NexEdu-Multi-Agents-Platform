import { randomUUID } from 'node:crypto';
import { composedRoadmapSourcePayloadV3, creatorSelectorKey, ownerComposedRoadmapRecipeV3Schema, ownerStructureEditRecipeV3Schema, personalPlacementId, validatePersonalRoadmapDocument } from '@lms/types';
import type { OwnerComposedRoadmapRecipeV3, OwnerEditRecipeV1, OwnerItemActionV2, OwnerPreparedProposal, OwnerStructureEditRecipeV3, PersonalPlacementOrigin, PersonalRoadmapDocument,
  PersonalRoadmapEditPreviewOperationV1, Roadmap, RoadmapCatalogSnapshot } from '@lms/types';
import { PersonalRoadmapError, personalFingerprint, personalRecord } from './personal-roadmap-command.js';

export function blankPersonalDocument(): PersonalRoadmapDocument {
  return { planNote: '', groups: [{ id: randomUUID(), title: 'Chưa phân nhóm', order: 0 }], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };
}
export function personalOrigin(roadmap: Roadmap, placementId: string): PersonalPlacementOrigin {
  const placement = roadmap.placements.find(p => p.id === placementId);
  if (!placement) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Không có source placement');
  return { roadmapId: roadmap.id, placementId, prerequisites: roadmap.relations.filter(e => e.type === 'PREREQUISITE' && e.toPlacementId === placementId).map(e => ({
    itemId: roadmap.placements.find(p => p.id === e.fromPlacementId)!.itemId, reason: e.reason,
  })) };
}
export function clonePersonalTemplate(roadmap: Roadmap, selectedChoices: Record<string, string> = {}, identitySeed?: string) {
  if (roadmap.choiceSets.some(choice => choice.required && choice.candidates.length === 0)) {
    throw new PersonalRoadmapError('CHOICE_UNAVAILABLE', 409, 'Lộ trình chưa có nhánh bắt buộc được công bố. Hãy chọn lộ trình khác hoặc quay lại sau.');
  }
  for (const [id, candidate] of Object.entries(selectedChoices)) {
    if (!roadmap.choiceSets.some(c => c.id === id && c.candidates.some(v => v.id === candidate))) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Lựa chọn không thuộc template');
  }
  const ids = new Map<string, string>();
  const allocate = (kind: string, id: string) => {
    const key = `${kind}:${id}`;
    if (!ids.has(key)) {
      if (!identitySeed) ids.set(key, randomUUID());
      else {
        const digest = personalFingerprint({ purpose: 'personal-roadmap-clone-id-v1', identitySeed, kind, id });
        const variant = ((Number.parseInt(digest[16]!, 16) & 0x3) | 0x8).toString(16);
        ids.set(key, `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(13, 16)}-${variant}${digest.slice(17, 20)}-${digest.slice(20, 32)}`);
      }
    }
    return ids.get(key)!;
  };
  for (const row of roadmap.groups) allocate('group', row.id);
  for (const row of roadmap.branches) allocate('branch', row.id);
  for (const row of roadmap.choiceSets) allocate('choice', row.id);
  for (const row of roadmap.choiceSets.flatMap(c => c.candidates)) allocate('candidate', row.id);
  for (const row of roadmap.relations) allocate('relation', row.id);
  const sourcePlacements = [...roadmap.placements].sort((a, b) => a.order - b.order);
  const placementIds = new Map(sourcePlacements.map(p => [p.id, `canonical.${p.itemId}`]));
  const document: PersonalRoadmapDocument = {
    planNote: '', privateItems: [],
    groups: roadmap.groups.map(g => ({ ...g, id: allocate('group', g.id), ...(g.parentId ? { parentId: allocate('group', g.parentId) } : {}) })),
    branches: roadmap.branches.map(b => ({ id: allocate('branch', b.id), title: b.title, choiceSetId: allocate('choice', b.choiceSetId) })),
    choiceSets: roadmap.choiceSets.map(c => ({ id: allocate('choice', c.id), title: c.title, required: c.required, candidates: c.candidates.map(v => v.kind === 'ITEM'
      ? { id: allocate('candidate', v.id), kind: 'ITEM' as const, placementId: `canonical.${v.itemId}` }
      : { id: allocate('candidate', v.id), kind: 'BRANCH' as const, branchId: allocate('branch', v.branchId) }) })),
    placements: sourcePlacements.map((p, order) => ({ id: placementIds.get(p.id)!, ref: { kind: 'CANONICAL', itemId: p.itemId }, groupId: allocate('group', p.groupId), order,
      importance: p.importance, context: p.context, ...(p.branchId ? { branchId: allocate('branch', p.branchId) } : {}),
      ...(p.choiceMembership ? { choiceMembership: { choiceSetId: allocate('choice', p.choiceMembership.choiceSetId), candidateId: allocate('candidate', p.choiceMembership.candidateId) } } : {}),
      origin: personalOrigin(roadmap, p.id),
    })),
    relations: roadmap.relations.map(e => ({ ...e, id: allocate('relation', e.id), fromPlacementId: placementIds.get(e.fromPlacementId)!, toPlacementId: placementIds.get(e.toPlacementId)! })),
  };
  const initialSelectedChoices = Object.fromEntries(Object.entries(selectedChoices).map(([id, candidate]) => [allocate('choice', id), allocate('candidate', candidate)]));
  return { document, initialSelectedChoices };
}
/** Check retained identities against the locked aggregate, never a client allowlist. */
export function validateNewSelections(
  previous: PersonalRoadmapDocument,
  next: PersonalRoadmapDocument,
  catalog?: RoadmapCatalogSnapshot | null,
): void {
  const selections = next.resourceSelections;
  if (!selections || selections.length === 0) return;

  const prevMap = new Map((previous.resourceSelections ?? []).map(s => [s.id, s]));
  const nextPlacements = new Map(next.placements.map(p => [p.id, p]));

  for (const sel of selections) {
    const oldSel = prevMap.get(sel.id);
    if (oldSel) {
      if (
        oldSel.placementId !== sel.placementId ||
        oldSel.resourceId !== sel.resourceId ||
        oldSel.courseId !== sel.courseId ||
        creatorSelectorKey(oldSel.selector) !== creatorSelectorKey(sel.selector)
      ) {
        throw new PersonalRoadmapError('RETARGET_FORBIDDEN', 409, 'Saved resource selection is immutable');
      }
    } else {
      const placement = nextPlacements.get(sel.placementId);
      if (!placement) {
        throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Placement not found for selection');
      }
      if (placement.ref.kind !== 'CANONICAL') {
        throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Private items cannot have public creator resource selections');
      }
      const itemId = placement.ref.itemId;
      if (catalog) {
        const mapping = catalog.dataset.itemResourceMappings.find(
          m => m.itemId === itemId && m.resourceId === sel.resourceId && m.status === 'REVIEWED',
        );
        if (!mapping) {
          throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Resource is not mapped to this canonical item in published catalog');
        }
        const resource = catalog.dataset.resources.find(r => r.id === sel.resourceId);
        if (!resource) {
          throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Resource not found in published catalog');
        }
        const resSelector = resource.courseSelector ?? resource.premiumSelector;
        if (!resSelector || creatorSelectorKey(resSelector) !== creatorSelectorKey(sel.selector)) {
          throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Selector does not match catalog resource selector');
        }
      }
    }
  }
}

export function reconcilePersonalDocument(
  previous: PersonalRoadmapDocument,
  input: PersonalRoadmapDocument,
  visible: Set<string> | null,
  catalog?: RoadmapCatalogSnapshot | null,
): PersonalRoadmapDocument {
  const next = structuredClone(input);
  const oldPlacements = new Map(previous.placements.map(p => [p.id, p]));
  const oldPrivate = new Map(previous.privateItems.map(i => [i.id, i]));
  for (const old of previous.privateItems) {
    if (!next.privateItems.some(i => i.id === old.id)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Retained private definitions không được xóa');
  }
  for (const item of next.privateItems) {
    const old = oldPrivate.get(item.id);
    if (old && old.purpose !== item.purpose) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Private item purpose cannot change without a new identity');
    if ((item.link?.kind === 'HISTORICAL' || old?.link?.kind === 'HISTORICAL') && personalFingerprint(item.link ?? null) !== personalFingerprint(old?.link ?? null)) {
      throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Historical link chỉ được tạo qua import nguồn đã xác minh');
    }
  }
  if (personalFingerprint(next.legacyImport ?? null) !== personalFingerprint(previous.legacyImport ?? null)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Legacy provenance không được sửa');
  if (personalFingerprint(next.skillSources ?? null) !== personalFingerprint(previous.skillSources ?? null)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Skill provenance cannot be changed');
  for (const placement of next.placements) {
    const old = oldPlacements.get(placement.id);
    if (old) {
      if (personalFingerprint(old.ref) !== personalFingerprint(placement.ref)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Không được retarget identity');
      if (personalFingerprint(old.origin ?? null) !== personalFingerprint(placement.origin ?? null)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Retained origin không được sửa');
    } else {
      if (placement.origin) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'New origin phải do server tạo');
      if (placement.ref.kind === 'CANONICAL' && !visible?.has(placement.ref.itemId)) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Item mới không thuộc public catalog');
    }
  }
  if (next.resourceSelections !== undefined) {
    validateNewSelections(previous, next, catalog);
  }
  return next;
}

export function preparePersonalRoadmapEdit(document: PersonalRoadmapDocument, rawState: unknown, recipe: OwnerEditRecipeV1 | OwnerItemActionV2,
  currentTitle = '', catalog?: RoadmapCatalogSnapshot | null) {
  const currentValidation = validatePersonalRoadmapDocument(document);
  if (currentValidation.errors.length) throw new PersonalRoadmapError('INVALID_GRAPH', 409, 'The owned roadmap has invalid structure');
  const next = structuredClone(document);
  if ('schemaVersion' in recipe && recipe.mode === 'ITEM_ADD') {
    const source = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === recipe.sourceRoadmapId
      && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
    const sourcePlacement = source?.placements.find(placement => placement.id === recipe.sourcePlacementId && placement.itemId === recipe.itemId);
    const publicItem = catalog?.dataset.items.some(item => item.id === recipe.itemId);
    if (!source || !sourcePlacement || !publicItem || sourcePlacement.branchId || sourcePlacement.choiceMembership) {
      throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'The requested public source item is unavailable');
    }
    if (next.placements.some(placement => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === recipe.itemId)) {
      throw new PersonalRoadmapError('ALREADY_PRESENT', 409, 'The canonical item already exists in this roadmap');
    }
    if (next.placements.length >= 500) throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'The roadmap has reached its placement limit');
    const group = next.groups.find(candidate => candidate.id === recipe.groupId);
    if (!group) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'The target group does not exist');
    const prereqRelations = source.relations.filter(relation => relation.type === 'PREREQUISITE' && relation.toPlacementId === sourcePlacement.id);
    const prerequisites = prereqRelations.map(relation => source.placements.find(placement => placement.id === relation.fromPlacementId));
    if (prerequisites.some(placement => !placement || !next.placements.some(candidate => candidate.ref.kind === 'CANONICAL'
      && candidate.ref.itemId === placement.itemId))) {
      throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'The item requires a prerequisite that is not in the owned roadmap');
    }
    const placementId = `canonical.${recipe.itemId}`;
    const order = next.placements.length;
    next.placements.push({ id: placementId, ref: { kind: 'CANONICAL', itemId: recipe.itemId }, groupId: recipe.groupId, order,
      importance: recipe.importance, context: recipe.context ?? '', origin: personalOrigin(source, sourcePlacement.id) });
    for (const relation of prereqRelations) {
      const dependency = source.placements.find(placement => placement.id === relation.fromPlacementId)!;
      const existing = next.placements.find(placement => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === dependency.itemId)!;
      next.relations.push({ id: `item-action.${personalFingerprint({ commandId: recipe.commandId, relationId: relation.id }).slice(0, 40)}`,
        type: 'PREREQUISITE', fromPlacementId: existing.id, toPlacementId: placementId, reason: relation.reason });
    }
    const validation = validatePersonalRoadmapDocument(next);
    if (validation.errors.length || validation.warnings.some(warning => warning.reason === 'RELATION_REVERSES_ORDER')) {
      throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'The item cannot be added without breaking roadmap structure');
    }
    return { document: next, learningState: rawState,
      operation: { kind: 'ITEM_ADD' as const, noOp: false as const, addedPlacement: { placementId, itemId: recipe.itemId, groupId: recipe.groupId,
        order, importance: recipe.importance, context: recipe.context ?? '' } } };
  }
  if ('schemaVersion' in recipe && recipe.mode === 'ITEM_UPDATE') {
    const placement = next.placements.find(candidate => candidate.id === recipe.placementId);
    if (!placement) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'The exact target placement does not exist');
    const before = { importance: placement.importance, contextLength: placement.context.trim().length, privateTitleChanged: false,
      privateDescriptionLength: 0 };
    const priorImportance = placement.importance;
    const priorContext = placement.context;
    if (recipe.importance !== undefined) placement.importance = recipe.importance;
    if (recipe.context !== undefined) placement.context = recipe.context;
    if (recipe.privateOverride) {
      if (placement.ref.kind !== 'PRIVATE') throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Private overrides require an exact private placement');
      const privateItemId = placement.ref.privateItemId;
      const item = next.privateItems.find(candidate => candidate.id === privateItemId);
      if (!item || item.purpose === 'UNSUPPORTED_SKILL') throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'This private item cannot be retargeted');
      const beforeItemTitle = item.title;
      const beforeItemDescription = item.description;
      before.privateDescriptionLength = beforeItemDescription.length;
      if (recipe.privateOverride.title !== undefined) item.title = recipe.privateOverride.title;
      if (recipe.privateOverride.description !== undefined) item.description = recipe.privateOverride.description;
      const after = { importance: placement.importance, contextLength: placement.context.trim().length,
        privateTitleChanged: item.title !== beforeItemTitle, privateDescriptionLength: item.description.length,
        ...(recipe.context !== undefined ? { context: recipe.context } : {}),
        ...(recipe.privateOverride.title !== undefined ? { privateTitle: recipe.privateOverride.title } : {}),
        ...(recipe.privateOverride.description !== undefined ? { privateDescription: recipe.privateOverride.description } : {}) };
      const validation = validatePersonalRoadmapDocument(next);
      if (validation.errors.length) throw new PersonalRoadmapError('INVALID_GRAPH', 409, 'The requested item update is invalid');
      return { document: next, learningState: rawState,
        operation: { kind: 'ITEM_UPDATE' as const, noOp: placement.importance === priorImportance && placement.context === priorContext
          && item.title === beforeItemTitle && item.description === beforeItemDescription, placementId: placement.id,
        importanceChanged: placement.importance !== priorImportance, contextChanged: placement.context !== priorContext, before, after } };
    }
    const after = { importance: placement.importance, contextLength: placement.context.trim().length, privateTitleChanged: false, privateDescriptionLength: 0,
      ...(recipe.context !== undefined ? { context: recipe.context } : {}) };
    const validation = validatePersonalRoadmapDocument(next);
    if (validation.errors.length) throw new PersonalRoadmapError('INVALID_GRAPH', 409, 'The requested item update is invalid');
    return { document: next, learningState: rawState,
      operation: { kind: 'ITEM_UPDATE' as const, noOp: placement.importance === priorImportance && placement.context === priorContext,
        placementId: placement.id, importanceChanged: placement.importance !== priorImportance, contextChanged: placement.context !== priorContext, before, after } };
  }
  if (recipe.mode === 'RENAME_TITLE') return { document: next, learningState: rawState,
    operation: { kind: 'RENAME_TITLE', noOp: recipe.title === currentTitle, beforeTitle: currentTitle, afterTitle: recipe.title } satisfies PersonalRoadmapEditPreviewOperationV1 };
  if (recipe.mode === 'REORDER_PLACEMENTS' || 'schemaVersion' in recipe && recipe.mode === 'ITEM_REORDER') {
    const group = next.groups.find(candidate => candidate.id === recipe.groupId);
    const inGroup = next.placements.filter(placement => placement.groupId === recipe.groupId).sort((left, right) => left.order - right.order);
    const requested = recipe.placementIdsInOrder;
    if (!group || !inGroup.length || 'schemaVersion' in recipe && inGroup.length > 20 || requested.length !== inGroup.length
      || new Set(requested).size !== requested.length || requested.some(id => !inGroup.some(placement => placement.id === id))) {
      throw new PersonalRoadmapError('INVALID_INPUT', 400, 'The requested order must include every placement in one group');
    }
    const sorted = [...next.placements].sort((left, right) => left.order - right.order);
    const groupPositions = sorted.flatMap((placement, index) => placement.groupId === recipe.groupId ? [index] : []);
    const byId = new Map(inGroup.map(placement => [placement.id, placement]));
    for (let index = 0; index < groupPositions.length; index++) sorted[groupPositions[index]!] = byId.get(requested[index]!)!;
    const before = inGroup.map(({ id: placementId, order }) => ({ placementId, order }));
    next.placements = sorted.map((placement, order) => ({ ...placement, order }));
    const validation = validatePersonalRoadmapDocument(next);
    if (validation.errors.length || validation.warnings.some(warning => warning.reason === 'RELATION_REVERSES_ORDER')) {
      throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'The requested order would make the roadmap structure invalid');
    }
    const after = requested.map(placementId => ({ placementId, order: next.placements.find(placement => placement.id === placementId)!.order }));
    const noOp = before.every((row, index) => row.placementId === requested[index]);
    return { document: next, learningState: rawState, operation: { kind: 'schemaVersion' in recipe ? 'ITEM_REORDER' as const : 'REORDER_PLACEMENTS' as const, noOp,
      groupId: recipe.groupId, before, after } };
  }

  const removedIds = new Set(recipe.placementIds);
  const removed = document.placements.filter(placement => removedIds.has(placement.id)).sort((left, right) => left.order - right.order);
  const allowsPrivateRemoval = 'schemaVersion' in recipe && recipe.mode === 'ITEM_REMOVE';
  if (removed.length !== removedIds.size || !allowsPrivateRemoval && removed.some(placement => placement.ref.kind !== 'CANONICAL')) {
    throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Only exact canonical placements in the owned roadmap can be removed');
  }
  if (removed.length === document.placements.length) {
    throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'The roadmap must retain at least one placement');
  }
  if (document.relations.some(relation => relation.type === 'PREREQUISITE'
    && removedIds.has(relation.fromPlacementId) && !removedIds.has(relation.toPlacementId))) {
    throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'A retained placement requires a placement selected for removal');
  }
  for (const placement of removed) if (placement.branchId
    && !document.placements.some(candidate => candidate.branchId === placement.branchId && !removedIds.has(candidate.id))) {
    throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Removing the last placement in a branch is not supported');
  }

  const removedRelations = document.relations.filter(relation => removedIds.has(relation.fromPlacementId) || removedIds.has(relation.toPlacementId));
  const removedChoiceCandidates = removed.flatMap(placement => {
    if (!placement.choiceMembership) return [];
    const choice = document.choiceSets.find(candidate => candidate.id === placement.choiceMembership!.choiceSetId);
    const candidate = choice?.candidates.find(row => row.id === placement.choiceMembership!.candidateId);
    return candidate?.kind === 'ITEM' && candidate.placementId === placement.id
      ? [{ choiceSetId: choice!.id, candidateId: candidate.id }] : [];
  });
  const archivedResourceSelections = (document.resourceSelections ?? []).filter(selection => removedIds.has(selection.placementId))
    .map(({ id: selectionId, placementId, resourceId }) => ({ selectionId, placementId, resourceId }));
  const beforeOrders = new Map(document.placements.map(placement => [placement.id, placement.order]));
  next.placements = document.placements.filter(placement => !removedIds.has(placement.id)).sort((left, right) => left.order - right.order)
    .map((placement, order) => ({ ...placement, order }));
  next.relations = document.relations.filter(relation => !removedIds.has(relation.fromPlacementId) && !removedIds.has(relation.toPlacementId));
  next.choiceSets = document.choiceSets.map(choice => ({ ...choice, candidates: choice.candidates.filter(candidate =>
    !removedChoiceCandidates.some(removedCandidate => removedCandidate.choiceSetId === choice.id && removedCandidate.candidateId === candidate.id)) }));
  if (document.resourceSelections) next.resourceSelections = document.resourceSelections.filter(selection => !removedIds.has(selection.placementId));
  const validation = validatePersonalRoadmapDocument(next);
  if (validation.errors.length) throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Removing these placements would make the roadmap structure invalid');

  const sourceState = personalRecord(rawState) ? rawState : {};
  const originalNotes = personalRecord(sourceState.notes) ? sourceState.notes : {};
  const sourceCursor = typeof sourceState.cursorPlacementId === 'string' ? sourceState.cursorPlacementId : null;
  const sourceSelectedChoices = personalRecord(sourceState.selectedChoices) ? sourceState.selectedChoices : {};
  const sourceSkippedPlacements = Array.isArray(sourceState.skippedPlacementIds)
    ? sourceState.skippedPlacementIds.filter((id): id is string => typeof id === 'string') : [];
  const selectedChoicesWillBeFiltered = Object.entries(sourceSelectedChoices).filter(([choiceSetId, candidateId]) =>
    removedChoiceCandidates.some(removedCandidate => removedCandidate.choiceSetId === choiceSetId && removedCandidate.candidateId === candidateId)).length;
  const skippedPlacementsWillBeFiltered = sourceSkippedPlacements.filter(id => removedIds.has(id)).length;
  const cursorWillBeFiltered = sourceCursor !== null && removedIds.has(sourceCursor);
  const state = {
    ...sourceState,
    cursorPlacementId: cursorWillBeFiltered ? null : sourceCursor,
    selectedChoices: Object.fromEntries(Object.entries(sourceSelectedChoices).filter(([choiceSetId, candidateId]) =>
      !removedChoiceCandidates.some(removedCandidate => removedCandidate.choiceSetId === choiceSetId && removedCandidate.candidateId === candidateId))),
    skippedPlacementIds: sourceSkippedPlacements.filter(id => !removedIds.has(id)),
    notes: personalRecord(sourceState.notes) ? { ...sourceState.notes } : {},
    privateStatuses: personalRecord(sourceState.privateStatuses) ? sourceState.privateStatuses : {},
  };
  let learningState: unknown = rawState;
  let stateChanged = cursorWillBeFiltered || selectedChoicesWillBeFiltered > 0 || skippedPlacementsWillBeFiltered > 0;
  let contextNotesRetained = 0;
  for (const placement of removed) {
    const context = placement.context.trim();
    if (!context || context === placement.id) continue;
    contextNotesRetained++;
    const existingValue = state.notes[placement.id] || '';
    if (typeof existingValue !== 'string') throw new PersonalRoadmapError('INVALID_GRAPH', 409, 'The saved learning context is invalid');
    const existing = existingValue;
    if (existing.includes(context)) continue;
    const combined = existing ? `${existing}\n\n[Ghi chú bối cảnh]: ${context}` : context;
    if (typeof combined !== 'string' || combined.length > 5000) throw new PersonalRoadmapError('NOTE_TOO_LONG', 409, 'A retained placement note exceeds the allowed length');
    state.notes[placement.id] = combined;
    stateChanged = true;
  }
  if (stateChanged) {
    if (new TextEncoder().encode(JSON.stringify(state)).byteLength > 250_000) throw new PersonalRoadmapError('DOCUMENT_TOO_LARGE', 413, 'The retained learning context exceeds the allowed size');
    learningState = state;
  }
  const orderChanges = next.placements.flatMap(placement => {
    const beforeOrder = beforeOrders.get(placement.id)!;
    return beforeOrder === placement.order ? [] : [{ placementId: placement.id, beforeOrder, afterOrder: placement.order }];
  });
  const learningRetention = { contextNotesRetained, existingNotesRetained: removed.filter(placement => typeof originalNotes[placement.id] === 'string').length,
    cursorWillBeFiltered, skippedPlacementsWillBeFiltered, selectedChoicesWillBeFiltered, globalCanonicalProgressPreserved: true as const };
  const operationDetails = { removedRelations: removedRelations.map(({ id, type, fromPlacementId, toPlacementId }) => ({ id, type, fromPlacementId, toPlacementId })),
    removedChoiceCandidates, archivedResourceSelections, orderChanges, learningRetention };
  if (allowsPrivateRemoval) {
    return { document: next, learningState, operation: { kind: 'ITEM_REMOVE' as const, noOp: false as const,
      removedPlacements: removed.map(placement => ({ placementId: placement.id,
        ...(placement.ref.kind === 'CANONICAL' ? { itemId: placement.ref.itemId } : {}), private: placement.ref.kind === 'PRIVATE',
        groupId: placement.groupId, order: placement.order, importance: placement.importance, contextLength: placement.context.trim().length })),
      ...operationDetails } };
  }
  return { document: next, learningState, operation: { kind: 'REMOVE_PLACEMENTS' as const, noOp: false as const,
    removedPlacements: removed.map(placement => ({ placementId: placement.id, itemId: placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : '',
      groupId: placement.groupId, order: placement.order, importance: placement.importance, contextLength: placement.context.trim().length })),
    ...operationDetails } };
}

function deterministicComposedUuid(purpose: string, seed: string, key: string): string {
  const digest = personalFingerprint({ purpose, seed, key });
  const variant = ((Number.parseInt(digest[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(13, 16)}-${variant}${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
}

export interface PreparedComposedCreate {
  recipe: OwnerComposedRoadmapRecipeV3;
  recipeHash: string;
  sourceFingerprint: string;
  projection: {
    title: string;
    status: 'ACTIVE';
    revision: 1;
    sourceRoadmapId: null;
    document: PersonalRoadmapDocument;
    learningState: {
      cursorPlacementId: null;
      selectedChoices: Record<string, string>;
      skippedPlacementIds: string[];
      notes: Record<string, string>;
      privateStatuses: Record<string, never>;
    };
  };
  effectiveHash: string;
  documentHash: string;
  initStateHash: string;
  preview: Extract<OwnerPreparedProposal['preview'], { kind: 'COMPOSED_ROADMAP' }>;
}

export function prepareComposedRoadmapCreate(catalog: RoadmapCatalogSnapshot, rawRecipe: OwnerComposedRoadmapRecipeV3): PreparedComposedCreate {
  const recipe = ownerComposedRoadmapRecipeV3Schema.parse(rawRecipe);
  const title = recipe.title.trim();
  if (!title || title.length > 200 || /[\u0000-\u001f\u007f]/u.test(title)) {
    throw new PersonalRoadmapError('INVALID_INPUT', 400, 'Plan title must contain 1 to 200 characters');
  }
  const publicRoadmaps = new Map(
    catalog.dataset.roadmaps
      .filter((roadmap) => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
      .map((roadmap) => [roadmap.id, roadmap]),
  );
  const itemsById = new Map(catalog.dataset.items.map((item) => [item.id, item]));
  const recipeItemById = new Map(recipe.items.map((entry) => [entry.itemId, entry]));

  for (const item of recipe.items) {
    const source = publicRoadmaps.get(item.sourceRoadmapId);
    const placement = source?.placements.find((candidate) => candidate.id === item.sourcePlacementId && candidate.itemId === item.itemId);
    if (!source || !placement) {
      throw new PersonalRoadmapError('SOURCE_CHANGED', 409, 'Selected source roadmap or placement is no longer publicly available');
    }
    if (!itemsById.has(item.itemId)) {
      throw new PersonalRoadmapError('ITEM_UNAVAILABLE', 409, 'Selected canonical item is unavailable');
    }
  }

  const sourceFingerprint = personalFingerprint(composedRoadmapSourcePayloadV3(catalog.dataset, recipe.items));
  if (sourceFingerprint !== recipe.sourceFingerprint) {
    throw new PersonalRoadmapError('STALE_PROPOSAL', 409, 'Selected catalog sources changed; review the preview and retry');
  }

  const groups: PersonalRoadmapDocument['groups'] = [];
  const placements: PersonalRoadmapDocument['placements'] = [];
  const warnings: Array<{ code: string; reason: string; placementId?: string; relatedId?: string }> = [];
  let placementOrder = 0;

  for (const [groupOrder, groupInput] of recipe.groups.entries()) {
    const groupId = deterministicComposedUuid('composed-group-v3', recipe.commandId, groupInput.key);
    groups.push({ id: groupId, title: groupInput.title, order: groupOrder });
    for (const itemId of groupInput.itemIds) {
      const itemInput = recipeItemById.get(itemId)!;
      const sourceRoadmap = publicRoadmaps.get(itemInput.sourceRoadmapId)!;
      const sourcePlacement = sourceRoadmap.placements.find((candidate) => candidate.id === itemInput.sourcePlacementId && candidate.itemId === itemId)!;
      const ref = { kind: 'CANONICAL' as const, itemId };
      const placementId = personalPlacementId(ref);
      const origin = personalOrigin(sourceRoadmap, sourcePlacement.id);
      if (sourcePlacement.choiceMembership || sourcePlacement.branchId) {
        warnings.push({
          code: 'PARTIAL_CHOICE_SOURCE',
          reason: 'Mục này thuộc một nhánh lựa chọn ở lộ trình gốc và được đưa vào lộ trình ghép dưới dạng mục đơn lẻ.',
          placementId,
          relatedId: sourcePlacement.choiceMembership?.choiceSetId ?? sourcePlacement.branchId,
        });
      }
      placements.push({
        id: placementId,
        ref,
        groupId,
        order: placementOrder++,
        importance: itemInput.importance,
        context: itemInput.context ?? '',
        origin,
      });
    }
  }

  const document: PersonalRoadmapDocument = {
    planNote: recipe.planNote,
    groups,
    placements,
    relations: [],
    branches: [],
    choiceSets: [],
    privateItems: [],
  };

  const canonicalPlacements = new Map(placements.map((entry) => [
    entry.ref.kind === 'CANONICAL' ? entry.ref.itemId : '',
    entry,
  ]));
  const outgoing = new Map<string, Set<string>>();
  function reaches(from: string, to: string, seen = new Set<string>()): boolean {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return [...(outgoing.get(from) ?? [])].some((id) => reaches(id, to, seen));
  }

  for (const entry of placements) {
    for (const prerequisite of entry.origin?.prerequisites ?? []) {
      const prior = canonicalPlacements.get(prerequisite.itemId);
      if (!prior) {
        warnings.push({
          code: 'MISSING_PREREQUISITE',
          reason: 'Một kiến thức tiên quyết từ lộ trình gốc chưa có mặt trong lộ trình ghép này.',
          placementId: entry.id,
          relatedId: prerequisite.itemId,
        });
        continue;
      }
      if (prior.order >= entry.order) {
        warnings.push({
          code: 'PREREQUISITE_ORDER_WARNING',
          reason: 'Thứ tự giai đoạn hiện tại đặt mục này trước một kiến thức tiên quyết gợi ý.',
          placementId: entry.id,
          relatedId: prior.id,
        });
        continue;
      }
      if (reaches(entry.id, prior.id) || outgoing.get(prior.id)?.has(entry.id)) continue;
      const next = outgoing.get(prior.id) ?? new Set<string>();
      next.add(entry.id);
      outgoing.set(prior.id, next);
      document.relations.push({
        id: `composed.edge.${personalFingerprint([prior.id, entry.id]).slice(0, 24)}`,
        type: 'RECOMMENDED_BEFORE',
        fromPlacementId: prior.id,
        toPlacementId: entry.id,
        reason: prerequisite.reason,
      });
    }
  }

  const validation = validatePersonalRoadmapDocument(document);
  if (validation.errors.length) {
    throw new PersonalRoadmapError(
      validation.errors.some((error) => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH',
      validation.errors.some((error) => error.reason === 'DOCUMENT_TOO_LARGE') ? 413 : 400,
      validation.errors[0]!.reason,
    );
  }

  const learningState: PreparedComposedCreate['projection']['learningState'] = {
    cursorPlacementId: null,
    selectedChoices: {},
    skippedPlacementIds: [],
    notes: {},
    privateStatuses: {},
  };
  const projection: PreparedComposedCreate['projection'] = {
    title,
    status: 'ACTIVE',
    revision: 1,
    sourceRoadmapId: null,
    document,
    learningState,
  };
  const publicSources = {
    roadmapIds: [...new Set(recipe.items.map((item) => item.sourceRoadmapId))].sort(),
    itemIds: [...new Set(recipe.items.map((item) => item.itemId))].sort(),
  };
  return {
    recipe,
    recipeHash: personalFingerprint(recipe),
    sourceFingerprint,
    projection,
    effectiveHash: personalFingerprint({ sourceFingerprint, projection }),
    documentHash: personalFingerprint(document),
    initStateHash: personalFingerprint(learningState),
    preview: {
      kind: 'COMPOSED_ROADMAP',
      title,
      document,
      publicSources,
      warnings: warnings.slice(0, 100),
      coverage: {
        requestedItems: recipe.items.length,
        includedItems: placements.length,
        sourceRoadmapCount: publicSources.roadmapIds.length,
        preservedRelations: document.relations.length,
      },
    },
  };
}

export function prepareStructureEditDocument(
  document: PersonalRoadmapDocument,
  rawState: unknown,
  rawRecipe: OwnerStructureEditRecipeV3,
) {
  const recipe = ownerStructureEditRecipeV3Schema.parse(rawRecipe);
  const initialValidation = validatePersonalRoadmapDocument(document);
  if (initialValidation.errors.length) {
    throw new PersonalRoadmapError('INVALID_GRAPH', 409, 'The owned roadmap has invalid structure');
  }
  const sourceDocumentHash = personalFingerprint(document);
  if (sourceDocumentHash !== recipe.sourceDocumentHash) {
    throw new PersonalRoadmapError('REVISION_CONFLICT', 409, 'The roadmap structure changed before applying this edit');
  }

  const next = structuredClone(document);
  const newGroupIds = new Map<string, string>();

  const renumberGroups = (parentId?: string) => {
    const siblings = next.groups
      .filter((group) => (group.parentId ?? undefined) === parentId)
      .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
    siblings.forEach((group, index) => { group.order = index; });
  };

  for (const change of recipe.changes) {
    if (change.kind === 'GROUP_ADD') {
      if (next.groups.length >= 100) {
        throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Roadmap has reached maximum group count');
      }
      const groupId = deterministicComposedUuid('composed-edit-group-v3', recipe.commandId, change.key);
      if (next.groups.some((group) => group.id === groupId)) {
        throw new PersonalRoadmapError('INVALID_INPUT', 400, 'Group already exists');
      }
      const roots = next.groups
        .filter((group) => !group.parentId)
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
      let insertIndex = roots.length;
      if (change.afterGroupId === null) {
        insertIndex = 0;
      } else if (typeof change.afterGroupId === 'string') {
        const idx = roots.findIndex((group) => group.id === change.afterGroupId);
        if (idx < 0) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target afterGroupId does not exist');
        insertIndex = idx + 1;
      }
      const added = { id: groupId, title: change.title, order: 0 };
      roots.splice(insertIndex, 0, added);
      roots.forEach((group, index) => { group.order = index; });
      const nonRoots = next.groups.filter((group) => Boolean(group.parentId));
      next.groups = [...roots, ...nonRoots];
      newGroupIds.set(change.key, groupId);
    } else if (change.kind === 'GROUP_RENAME') {
      const target = next.groups.find((group) => group.id === change.groupId);
      if (!target) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target group does not exist');
      target.title = change.title;
    } else if (change.kind === 'GROUP_MOVE') {
      const target = next.groups.find((group) => group.id === change.groupId);
      if (!target) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target group does not exist');
      if (change.afterGroupId === change.groupId) {
        throw new PersonalRoadmapError('INVALID_INPUT', 400, 'A group cannot follow itself');
      }
      const parentKey = target.parentId ?? undefined;
      const siblings = next.groups
        .filter((group) => (group.parentId ?? undefined) === parentKey && group.id !== target.id)
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
      let insertIndex = 0;
      if (change.afterGroupId !== null) {
        const idx = siblings.findIndex((group) => group.id === change.afterGroupId);
        if (idx < 0) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target afterGroupId does not exist in sibling scope');
        insertIndex = idx + 1;
      }
      siblings.splice(insertIndex, 0, target);
      siblings.forEach((group, index) => { group.order = index; });
    } else if (change.kind === 'PLACEMENT_MOVE') {
      const placement = next.placements.find((candidate) => candidate.id === change.placementId);
      if (!placement) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target placement does not exist');
      const targetGroupId = change.groupRef.kind === 'EXISTING'
        ? change.groupRef.id
        : newGroupIds.get(change.groupRef.id);
      const targetGroup = targetGroupId ? next.groups.find((group) => group.id === targetGroupId) : undefined;
      if (!targetGroup || !targetGroupId) {
        throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target destination group does not exist');
      }
      if (change.afterPlacementId === placement.id) {
        throw new PersonalRoadmapError('INVALID_INPUT', 400, 'A placement cannot follow itself');
      }
      const sorted = [...next.placements]
        .filter((candidate) => candidate.id !== placement.id)
        .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
      placement.groupId = targetGroupId;
      let insertIndex = sorted.length;
      if (typeof change.afterPlacementId === 'string') {
        const idx = sorted.findIndex((candidate) => candidate.id === change.afterPlacementId && candidate.groupId === targetGroupId);
        if (idx < 0) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target afterPlacementId does not exist in destination group');
        insertIndex = idx + 1;
      } else if (change.afterPlacementId === null) {
        const firstInGroup = sorted.findIndex((candidate) => candidate.groupId === targetGroupId);
        if (firstInGroup >= 0) {
          insertIndex = firstInGroup;
        } else {
          const groupOrderById = new Map(next.groups.map((group) => [group.id, group.order]));
          const targetOrder = targetGroup.order;
          const nextGroupIdx = sorted.findIndex((candidate) => (groupOrderById.get(candidate.groupId) ?? Number.MAX_SAFE_INTEGER) > targetOrder);
          insertIndex = nextGroupIdx >= 0 ? nextGroupIdx : sorted.length;
        }
      } else {
        const lastInGroup = [...sorted].reverse().findIndex((candidate) => candidate.groupId === targetGroupId);
        if (lastInGroup >= 0) {
          insertIndex = sorted.length - lastInGroup;
        } else {
          const groupOrderById = new Map(next.groups.map((group) => [group.id, group.order]));
          const targetOrder = targetGroup.order;
          const nextGroupIdx = sorted.findIndex((candidate) => (groupOrderById.get(candidate.groupId) ?? Number.MAX_SAFE_INTEGER) > targetOrder);
          insertIndex = nextGroupIdx >= 0 ? nextGroupIdx : sorted.length;
        }
      }
      sorted.splice(insertIndex, 0, placement);
      next.placements = sorted.map((entry, order) => ({ ...entry, order }));
    } else if (change.kind === 'GROUP_REMOVE_EMPTY') {
      const target = next.groups.find((group) => group.id === change.groupId);
      if (!target) throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Target group does not exist');
      if (next.groups.length <= 1) {
        throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Roadmap must retain at least one group');
      }
      if (next.placements.some((placement) => placement.groupId === target.id)
        || next.groups.some((group) => group.parentId === target.id)) {
        throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Only empty groups without placements or subgroups can be removed');
      }
      const parentId = target.parentId ?? undefined;
      next.groups = next.groups.filter((group) => group.id !== target.id);
      renumberGroups(parentId);
    }
  }

  const validation = validatePersonalRoadmapDocument(next);
  if (validation.errors.length) {
    throw new PersonalRoadmapError(
      validation.errors.some((error) => error.reason === 'DOCUMENT_TOO_LARGE') ? 'DOCUMENT_TOO_LARGE' : 'INVALID_GRAPH',
      validation.errors.some((error) => error.reason === 'DOCUMENT_TOO_LARGE') ? 413 : 400,
      validation.errors[0]!.reason,
    );
  }
  const orderByPlacement = new Map(next.placements.map((placement) => [placement.id, placement.order]));
  if (next.relations.some((relation) => relation.type === 'PREREQUISITE'
    && (orderByPlacement.get(relation.fromPlacementId) ?? 0) >= (orderByPlacement.get(relation.toPlacementId) ?? 0))) {
    throw new PersonalRoadmapError('UNSUPPORTED_COVERAGE', 409, 'Structural move would violate a hard prerequisite ordering relation');
  }
  const warnings = validation.warnings.slice(0, 50).map((warning) => ({
    code: warning.reason,
    reason: warning.placementId ? `${warning.reason}:${warning.placementId}` : warning.reason,
  }));
  return {
    document: next,
    learningState: rawState,
    sourceDocumentHash,
    resultingDocumentHash: personalFingerprint(next),
    warnings,
  };
}
