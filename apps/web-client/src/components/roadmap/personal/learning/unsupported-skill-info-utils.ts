import {
  normalizeSkillSupportLabel,
  personalPlacementId,
  personalRoadmapProgressSummary,
} from '@lms/types';
import type {
  PersonalPlacement,
  PersonalRoadmapDocument,
  PersonalRoadmapSaveInput,
  PersonalRoadmapView,
  RoadmapDataset,
  SkillSupportRequestView,
} from '@lms/types';
import { replacePersonalPlacement } from '../editor/personal-document-edit';

export type UnsupportedSkillRequestState = 'NONE' | 'OPEN' | 'CLOSED' | 'RESOLVED' | 'RESOLVED_WITHOUT_ITEMS';

export type UnsupportedRelinkSaveBody = PersonalRoadmapSaveInput & {
  placementReplacements: NonNullable<PersonalRoadmapSaveInput['placementReplacements']>;
};

export interface UnsupportedRelinkCommand {
  commandId: string;
  newPlacementId: string;
  body: UnsupportedRelinkSaveBody;
  requiredDelta: number;
  phase: 'confirm' | 'submitted';
}

export interface UnsupportedRelinkScope {
  actorId: string;
  planId: string;
  sourcePlacementId: string;
}

export interface UnsupportedRelinkRecovery extends UnsupportedRelinkScope {
  command: UnsupportedRelinkCommand;
}

export function skillSupportLookupPath(label: string): string {
  const query = new URLSearchParams({ skillLabel: normalizeSkillSupportLabel(label) });
  return `/api/skill-support-requests/lookup?${query.toString()}`;
}

export function unsupportedSkillRequestState(request: SkillSupportRequestView | null): UnsupportedSkillRequestState {
  if (!request) return 'NONE';
  if (request.status === 'OPEN') return 'OPEN';
  if (request.status === 'CLOSED') return 'CLOSED';
  return (request.resolvedCanonicalItemIds?.length ?? 0) > 0 ? 'RESOLVED' : 'RESOLVED_WITHOUT_ITEMS';
}

export function findExistingCanonicalPlacement(document: PersonalRoadmapDocument, itemId: string): string | null {
  return document.placements.find(placement => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === itemId)?.id ?? null;
}

function sourcePlacementForItem(dataset: RoadmapDataset, itemId: string): { roadmapId: string; sourcePlacementId: string } | undefined {
  const sourceByItem = new Map<string, { roadmapId: string; sourcePlacementId: string }>();
  for (const roadmap of dataset.roadmaps) {
    if (roadmap.status !== 'PREVIEW' && roadmap.status !== 'SUPPORTED') continue;
    for (const placement of roadmap.placements) sourceByItem.set(placement.itemId, { roadmapId: roadmap.id, sourcePlacementId: placement.id });
  }
  return sourceByItem.get(itemId);
}

export function buildUnsupportedRelinkCommand(
  plan: PersonalRoadmapView,
  sourcePlacementId: string,
  canonicalItemId: string,
  canonicalTitle: string,
  dataset: RoadmapDataset,
  commandId: string,
): UnsupportedRelinkCommand | null {
  const source = plan.document.placements.find(placement => placement.id === sourcePlacementId);
  const sourceRef = source?.ref;
  if (!source || sourceRef?.kind !== 'PRIVATE'
    || !plan.document.privateItems.some(item => item.id === sourceRef.privateItemId && item.purpose === 'UNSUPPORTED_SKILL')
    || !dataset.items.some(item => item.id === canonicalItemId)) return null;

  const newPlacementId = personalPlacementId({ kind: 'CANONICAL', itemId: canonicalItemId });
  if (findExistingCanonicalPlacement(plan.document, canonicalItemId)) return null;

  const replacement: PersonalPlacement = {
    ...source,
    id: newPlacementId,
    ref: { kind: 'CANONICAL', itemId: canonicalItemId },
    context: source.context || canonicalTitle,
  };
  delete replacement.origin;
  const document = replacePersonalPlacement(plan.document, sourcePlacementId, replacement);
  const sourceOrigin = sourcePlacementForItem(dataset, canonicalItemId);
  const originRequests = sourceOrigin ? [{ placementId: newPlacementId, ...sourceOrigin }] : [];
  const currentRequiredTotal = personalRoadmapProgressSummary(plan.document, plan.progress, plan.resolutions).requiredTotal;
  const nextRequiredTotal = personalRoadmapProgressSummary(document, plan.progress, plan.resolutions).requiredTotal;

  return {
    commandId,
    newPlacementId,
    requiredDelta: nextRequiredTotal - currentRequiredTotal,
    phase: 'confirm',
    body: {
      commandId,
      expectedRevision: plan.revision,
      title: plan.title,
      document,
      ...(originRequests.length ? { originRequests } : {}),
      placementReplacements: [{ fromPlacementId: sourcePlacementId, toPlacementId: newPlacementId }],
    },
  };
}

export function unsupportedRelinkStorageKey(actorId: string, planId: string, sourcePlacementId: string): string {
  return `nexedu:unsupported-relink:v1:${encodeURIComponent(actorId)}:${encodeURIComponent(planId)}:${encodeURIComponent(sourcePlacementId)}`;
}

export function parseUnsupportedRelinkRecovery(raw: string | null, scope: UnsupportedRelinkScope): UnsupportedRelinkRecovery | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const recovery = value as Partial<UnsupportedRelinkRecovery>;
    if (recovery.actorId !== scope.actorId || recovery.planId !== scope.planId || recovery.sourcePlacementId !== scope.sourcePlacementId) return null;
    const command = recovery.command;
    if (!command || typeof command !== 'object' || !command.body || typeof command.body !== 'object') return null;
    const body = command.body;
    if (typeof command.commandId !== 'string' || !command.commandId || typeof command.newPlacementId !== 'string'
      || (command.phase !== 'confirm' && command.phase !== 'submitted')
      || body.commandId !== command.commandId || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1
      || typeof body.title !== 'string' || !body.document || typeof body.document !== 'object'
      || !Array.isArray(body.document.placements) || !Array.isArray(body.placementReplacements)) return null;
    if (!body.document.placements.some(placement => placement.id === command.newPlacementId
      && placement.ref.kind === 'CANONICAL')) return null;
    return recovery as UnsupportedRelinkRecovery;
  } catch {
    return null;
  }
}
