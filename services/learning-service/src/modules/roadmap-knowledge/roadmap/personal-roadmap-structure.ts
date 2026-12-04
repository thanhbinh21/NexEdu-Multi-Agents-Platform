import { randomUUID } from 'node:crypto';
import { creatorSelectorKey, validatePersonalRoadmapDocument } from '@lms/types';
import type { OwnerEditRecipeV1, OwnerItemActionV2, PersonalPlacementOrigin, PersonalRoadmapDocument,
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
