import { randomUUID } from 'node:crypto';
import { creatorSelectorKey } from '@lms/types';
import type { PersonalPlacementOrigin, PersonalRoadmapDocument, Roadmap, RoadmapCatalogSnapshot } from '@lms/types';
import { PersonalRoadmapError, personalFingerprint } from './personal-roadmap-command.js';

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
