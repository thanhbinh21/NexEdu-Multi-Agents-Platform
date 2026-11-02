import { z } from 'zod';
import { personalRoadmapCloneProposalViewSchema, type PersonalRoadmapCloneProposalView } from '@lms/types';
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
  sourceTitle: z.string().min(1),
  itemCount: z.number().int().nonnegative().optional(),
  groupCount: z.number().int().nonnegative().optional(),
  titleConflict: z.boolean().optional(),
  proposalId: z.string().uuid().optional(),
  sourceRoadmapId: z.string().min(1).optional(),
  commandId: z.string().uuid().optional(),
  lookupOnly: z.boolean().optional(),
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

export function parseCloneProposalView(value: unknown): PersonalRoadmapCloneProposalView | null {
  const parsed = personalRoadmapCloneProposalViewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function cloneProposalResolution(view: PersonalRoadmapCloneProposalView): 'READY' | 'TERMINAL' | 'READBACK' | 'UNKNOWN' {
  if (view.status === 'CANCELLED' || view.status === 'EXPIRED') return 'TERMINAL';
  if (view.status === 'READY') return 'READY';
  return view.receipt.status === 'COMMITTED' && !!view.planId ? 'READBACK' : 'UNKNOWN';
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
    && proposal.proposalId === command.proposalId && proposal.originatingTurnId === turnId
    && command.commandId === turnId && (!flow.proposalId || flow.proposalId === proposal.proposalId)
    && (!flow.commandId || flow.commandId === command.commandId)
    && (!flow.sourceRoadmapId || flow.sourceRoadmapId === command.sourceRoadmapId)
    && /^[a-f0-9]{64}$/iu.test(command.sourceFingerprint);
}

export function claimCloneProposalLookup(lookups: Set<string>, conversationId: string, turnId: string): boolean {
  const key = `${conversationId}:${turnId}`;
  if (lookups.has(key)) return false;
  lookups.add(key);
  return true;
}

export function companionClonePersistenceMessage(flow: CompanionCloneFlow | undefined): string {
  if (flow?.kind === 'RECEIPT') return 'Đã lưu và xác minh bản sao trong My Roadmap.';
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
    return Object.fromEntries(Object.entries(parsed.data).map(([turnId, flow]) => [turnId, flow.kind === 'PENDING'
      ? { ...flow, status: flow.status === 'BLOCKED' || flow.status === 'READY' && !flow.command ? 'UNKNOWN' : flow.status }
      : flow]));
  } catch {
    return {};
  }
}

export function serializeCompanionCloneFlows(flows: CompanionCloneFlows): string {
  const pending = Object.fromEntries(Object.entries(flows).map(([turnId, flow]) => [turnId, flow.kind === 'RECEIPT'
    ? { kind: 'PENDING', status: 'UNKNOWN', sourceTitle: flow.sourceTitle, itemCount: flow.itemCount, groupCount: flow.groupCount,
      proposalId: flow.proposalId ?? flow.command?.proposalId, sourceRoadmapId: flow.sourceRoadmapId ?? flow.command?.sourceRoadmapId,
      commandId: flow.commandId ?? flow.command?.commandId,
      lookupOnly: true, command: flow.command }
    : flow]));
  return JSON.stringify(pending);
}

export function isCompanionAssent(value: string): boolean {
  return /^(?:đồng ý|đồng ý nhé|đồng ý và tiếp tục|ok(?:ay)?|yes|tiếp tục|được rồi|làm đi)[.!\s]*$/iu.test(value.trim());
}

export function cloneReadbackMatches(
  view: { id: string; title: string; sourceRoadmapId: string | null } | null | undefined,
  expected: { planId: string; title?: string; sourceRoadmapId: string },
): boolean {
  return !!view && view.id === expected.planId && (expected.title === undefined || view.title === expected.title) && view.sourceRoadmapId === expected.sourceRoadmapId;
}

