import { z } from 'zod';
import { personalRoadmapCloneProposalViewSchema, type AiPendingActionV1, type PersonalRoadmapCloneProposalView } from '@lms/types';
export { classifyPersonalRoadmapFailure as classifyCloneFailure } from '../personal-roadmap-title-suggestion';

const commandSchema = z.object({
  commandId: z.string().uuid(),
  title: z.string().max(200),
  mode: z.literal('CLONE'),
  sourceRoadmapId: z.string().min(1),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/i),
  proposalId: z.string().uuid().optional(),
  selectedChoices: z.record(z.string(), z.string()).optional(),
}).strict();

const pendingSchema = z.object({
  kind: z.literal('PENDING'),
  status: z.enum(['READY', 'UNKNOWN', 'CANCELLED', 'EXPIRED']),
  sourceTitle: z.string().min(1).optional(),
  itemCount: z.number().int().nonnegative().optional(),
  groupCount: z.number().int().nonnegative().optional(),
  titleConflict: z.boolean().optional(),
  proposalId: z.string().uuid().optional(),
  sourceRoadmapId: z.string().min(1).optional(),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  previewHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  commandId: z.string().uuid().optional(),
  lookupOnly: z.boolean().optional(),
  appliedThenChanged: z.boolean().optional(),
  command: commandSchema.optional(),
}).strict();

const legacyPendingSchema = z.object({
  ...pendingSchema.shape,
  status: z.enum(['READY', 'UNKNOWN', 'CANCELLED', 'EXPIRED', 'BLOCKED']),
}).strict();
const receiptSchema = z.object({
  kind: z.literal('RECEIPT'),
  planId: z.string().min(1),
  title: z.string().min(1),
  sourceTitle: z.string().min(1),
  itemCount: z.number().int().nonnegative().optional(),
  groupCount: z.number().int().nonnegative().optional(),
  commandId: z.string().uuid(),
  proposalId: z.string().uuid().optional(),
  sourceRoadmapId: z.string().min(1),
  command: commandSchema.optional(),
}).strict();

const flowsSchema = z.record(z.string().uuid(), z.union([legacyPendingSchema, receiptSchema]));

export type CompanionCloneCommand = z.infer<typeof commandSchema>;
export type CompanionClonePending = z.infer<typeof pendingSchema>;
export type CompanionCloneReceipt = z.infer<typeof receiptSchema>;
export type CompanionCloneFlow = CompanionClonePending | CompanionCloneReceipt;
export type CompanionCloneFlows = Record<string, CompanionCloneFlow>;
export type CloneProposalLookup =
  | { kind: 'FOUND'; proposal: PersonalRoadmapCloneProposalView }
  | { kind: 'ABSENT' }
  | { kind: 'UNKNOWN' };

export function classifyCloneProposalLookup(
  result: { success: boolean; code: number; data: unknown },
  byTurn: boolean,
): CloneProposalLookup {
  if (!result.success) return byTurn && result.code === 404 ? { kind: 'ABSENT' } : { kind: 'UNKNOWN' };
  const proposal = parseCloneProposalView(result.data);
  return proposal ? { kind: 'FOUND', proposal } : { kind: 'UNKNOWN' };
}

export function cloneFlowFromPendingAction(
  action: AiPendingActionV1 | undefined,
  conversationId: string,
  turnId: string,
): CompanionClonePending | null {
  if (!action || action.lane !== 'NATIVE_CLONE' || action.origin.conversationId !== conversationId
    || action.origin.turnId !== turnId || action.proposalRequestId !== turnId) return null;
  return {
    kind: 'PENDING', status: 'UNKNOWN', lookupOnly: true,
    proposalId: action.proposalId, commandId: action.commandId ?? action.proposalRequestId,
    sourceRoadmapId: action.sourceRoadmapId, sourceFingerprint: action.sourceFingerprint, previewHash: action.previewHash,
  };
}

export function isSafeCloneProposalAbsence(
  lookup: CloneProposalLookup,
  hasInitiatedFlow: boolean,
  previewInFlight: boolean,
): boolean {
  return lookup.kind === 'ABSENT' && !hasInitiatedFlow && !previewInFlight;
}

const noEffectClonePreviewRejectionCodes = new Set([400, 401, 403, 404, 413]);

export function canClearClonePreviewMarker(code: number, markerMatches: boolean, previewInFlight: boolean): boolean {
  return noEffectClonePreviewRejectionCodes.has(code) && markerMatches && !previewInFlight;
}

export function parseCloneProposalView(value: unknown): PersonalRoadmapCloneProposalView | null {
  const parsed = personalRoadmapCloneProposalViewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function cloneProposalResolution(view: PersonalRoadmapCloneProposalView): 'READY' | 'TERMINAL' | 'READBACK' | 'UNKNOWN' {
  if (view.status === 'CANCELLED' || view.status === 'EXPIRED') return 'TERMINAL';
  if (view.status === 'READY') return 'READY';
  if (view.readback && view.readback.kind !== 'COMPLETE') return 'UNKNOWN';
  return view.receipt.status === 'COMMITTED' && !!view.planId ? 'READBACK' : 'UNKNOWN';
}

export function shouldIgnoreCloneProposalView(
  flow: CompanionCloneFlow,
  proposal: PersonalRoadmapCloneProposalView,
): boolean {
  if (flow.kind === 'RECEIPT') return true;
  return (flow.status === 'CANCELLED' || flow.status === 'EXPIRED') && proposal.status !== 'CONFIRMED';
}

export function markCloneLookupOnly(flow: CompanionClonePending): CompanionClonePending {
  return { ...flow, status: 'UNKNOWN', lookupOnly: true };
}

export function canRestoreCloneProposalCommand(
  flow: CompanionClonePending,
  proposal: PersonalRoadmapCloneProposalView,
  turnId: string,
): boolean {
  const command = flow.command;
  return proposal.status === 'READY' && flow.lookupOnly === true && !!command
    && (proposal.previewStatus === undefined || proposal.previewStatus === 'CURRENT' && !!proposal.preview
      && sameChoices(proposal.selectedChoices ?? {}, command.selectedChoices ?? {}))
    && proposal.proposalId === command.proposalId && proposal.originatingTurnId === turnId
    && command.commandId === turnId && (!flow.proposalId || flow.proposalId === proposal.proposalId)
    && (!flow.commandId || flow.commandId === command.commandId)
    && (!flow.sourceRoadmapId || flow.sourceRoadmapId === command.sourceRoadmapId)
    && /^[a-f0-9]{64}$/iu.test(command.sourceFingerprint)
    && (!proposal.sourceRoadmapId || proposal.sourceRoadmapId === command.sourceRoadmapId)
    && (!proposal.sourceFingerprint || proposal.sourceFingerprint === command.sourceFingerprint)
    && (!flow.previewHash || proposal.preview?.previewHash === flow.previewHash);
}

function sameChoices(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftEntries = Object.entries(left).sort(([a], [b]) => a.localeCompare(b));
  const rightEntries = Object.entries(right).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(leftEntries) === JSON.stringify(rightEntries);
}

export function restoreCloneProposalPreview(
  flow: CompanionClonePending,
  proposal: PersonalRoadmapCloneProposalView,
  turnId: string,
): CompanionClonePending | null {
  if (proposal.status !== 'READY' || proposal.previewStatus !== 'CURRENT' || !proposal.preview
    || flow.status !== 'UNKNOWN' || flow.lookupOnly !== true || Date.parse(proposal.expiresAt) <= Date.now()
    || proposal.originatingTurnId !== turnId || flow.proposalId && flow.proposalId !== proposal.proposalId
    || flow.sourceRoadmapId && flow.sourceRoadmapId !== proposal.sourceRoadmapId
    || flow.sourceFingerprint && flow.sourceFingerprint !== proposal.sourceFingerprint
    || flow.previewHash && flow.previewHash !== proposal.preview.previewHash
    || proposal.preview.initialSelectedChoices === undefined
    || !proposal.selectedChoices || !sameChoices(proposal.selectedChoices, proposal.preview.initialSelectedChoices)) return null;

  const { preview } = proposal;
  return {
    kind: 'PENDING', status: 'READY', lookupOnly: false,
    sourceTitle: preview.title,
    itemCount: preview.document.placements.length,
    groupCount: preview.document.groups.length,
    proposalId: proposal.proposalId,
    sourceRoadmapId: proposal.sourceRoadmapId,
    sourceFingerprint: proposal.sourceFingerprint,
    previewHash: preview.previewHash,
    command: {
      commandId: turnId, title: '', mode: 'CLONE',
      sourceRoadmapId: proposal.sourceRoadmapId!, sourceFingerprint: proposal.sourceFingerprint!,
      proposalId: proposal.proposalId, selectedChoices: preview.initialSelectedChoices,
    },
  };
}

export function claimCloneProposalLookup(lookups: Set<string>, conversationId: string, turnId: string, storageHydrated: boolean): boolean {
  if (!storageHydrated) return false;
  const key = `${conversationId}:${turnId}`;
  if (lookups.has(key)) return false;
  lookups.add(key);
  return true;
}

export function companionClonePersistenceMessage(flow: CompanionCloneFlow | undefined): string {
  if (flow?.kind === 'RECEIPT') return 'Đã lưu và xác minh bản sao trong My Roadmap.';
  if (flow?.kind === 'PENDING' && flow.appliedThenChanged) return 'Bản sao đã được lưu, nhưng lộ trình đã thay đổi sau đó. Hãy kiểm tra lộ trình hiện tại.';
  if (flow?.kind === 'PENDING' && flow.status !== 'READY') return 'Chưa xác minh được kết quả sao chép. Hãy kiểm tra trạng thái trước khi thử lại.';
  return 'Đề xuất cập nhật My Roadmap; chưa có thay đổi nào được lưu.';
}

export function isTerminalCloneProposalStatus(status: PersonalRoadmapCloneProposalView['status']): boolean {
  return status === 'CANCELLED' || status === 'EXPIRED';
}

export function hasActiveCompanionClone(flows: CompanionCloneFlows, originatingTurnIds: readonly string[] = []): boolean {
  return Object.values(flows).some(flow => flow.kind === 'PENDING' && flow.status !== 'CANCELLED' && flow.status !== 'EXPIRED')
    || originatingTurnIds.some(turnId => !flows[turnId]);
}

export function conversationAfterCloneCancellation<T extends { conversationId: string; revision: number }>(
  current: T,
  refreshed: T | null,
): T | null {
  if (!refreshed || refreshed.conversationId !== current.conversationId || refreshed.revision < current.revision) return null;
  return refreshed;
}

export function readCompanionCloneFlows(raw: string | null): CompanionCloneFlows {
  if (!raw) return {};
  try {
    const parsed = flowsSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return {};
    return Object.fromEntries(Object.entries(parsed.data).map(([turnId, flow]) => [turnId, {
      kind: 'PENDING' as const,
      status: 'UNKNOWN' as const,
      ...(flow.proposalId ? { proposalId: flow.proposalId } : {}),
      ...(flow.sourceRoadmapId ? { sourceRoadmapId: flow.sourceRoadmapId } : {}),
      ...(flow.commandId ? { commandId: flow.commandId } : {}),
      lookupOnly: true,
    }]));
  } catch {
    return {};
  }
}

export function serializeCompanionCloneFlows(flows: CompanionCloneFlows): string {
  const pending = Object.fromEntries(Object.entries(flows).map(([turnId, flow]) => [turnId, {
    kind: 'PENDING', status: 'UNKNOWN', lookupOnly: true,
    ...((flow.proposalId ?? flow.command?.proposalId) ? { proposalId: flow.proposalId ?? flow.command?.proposalId } : {}),
    ...((flow.sourceRoadmapId ?? flow.command?.sourceRoadmapId) ? { sourceRoadmapId: flow.sourceRoadmapId ?? flow.command?.sourceRoadmapId } : {}),
    ...((flow.commandId ?? flow.command?.commandId) ? { commandId: flow.commandId ?? flow.command?.commandId } : {}),
  }]));
  return JSON.stringify(pending);
}

export function isCompanionAssent(value: string): boolean {
  return /^(?:đồng ý|đồng ý nhé|đồng ý và tiếp tục|ok(?:ay)?|yes|tiếp tục|được rồi|làm đi)[.!\s]*$/iu.test(value.trim());
}

export function cloneReadbackMatches(
  view: { id: string; title: string; sourceRoadmapId: string | null; revision?: number; status?: string } | null | undefined,
  expected: { planId: string; title?: string; sourceRoadmapId: string; revision?: number },
): boolean {
  return !!view && view.id === expected.planId && (expected.title === undefined || view.title === expected.title)
    && view.sourceRoadmapId === expected.sourceRoadmapId
    && (expected.revision === undefined || view.revision === expected.revision && view.status === 'ACTIVE');
}

