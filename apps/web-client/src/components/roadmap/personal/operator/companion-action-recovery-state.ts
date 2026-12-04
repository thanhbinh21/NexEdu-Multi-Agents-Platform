import {
  companionRoadmapActionRequestSchema,
  companionTurnAcceptedSchema,
  type AgentWorkspaceDraftContent,
  type CompanionRoadmapActionRequest,
  type CompanionTurnView,
  type CreateCompanionRoadmapActionRequest,
  type PrepareCompanionItemEditActionRequest,
} from '@lms/types';

type SafeRoadmapPrepareCommand = CreateCompanionRoadmapActionRequest | PrepareCompanionItemEditActionRequest;
type CompanionPendingSubmit = Extract<AgentWorkspaceDraftContent, { mode: 'COMPANION' }>['pendingSubmit'];

export function pendingSubmitForConversation(
  draft: Pick<Extract<AgentWorkspaceDraftContent, { mode: 'COMPANION' }>, 'conversationId' | 'pendingSubmit'> | null | undefined,
  conversationId: string | undefined,
): CompanionPendingSubmit | undefined {
  return draft && draft.conversationId === conversationId ? draft.pendingSubmit : undefined;
}

export function isSafeRoadmapPrepareCommand(value: unknown): value is SafeRoadmapPrepareCommand {
  const parsed = companionRoadmapActionRequestSchema.safeParse(value);
  return parsed.success && ('goal' in parsed.data || 'action' in parsed.data && parsed.data.action === 'PREPARE_ITEM_EDIT');
}

export type PendingRoadmapActionLookup =
  | { kind: 'ACCEPTED'; turn: CompanionTurnView }
  | { kind: 'RECOVERABLE'; turn: CompanionTurnView }
  | { kind: 'NOT_FOUND' }
  | { kind: 'UNKNOWN' }
  | { kind: 'INVALID' }
  | { kind: 'UNREFRESHABLE_ACCEPTED' }
  | { kind: 'UNRESOLVED_ACCEPTED' }
  | { kind: 'CANCELLED' };

export async function inspectPendingRoadmapAction(params: {
  conversationId: string;
  requestId: string;
  lookup: () => Promise<{ success: boolean; code: number; data?: unknown | null }>;
  readTurn: (turnId: string) => Promise<CompanionTurnView | null>;
  signal?: AbortSignal;
  wait?: (milliseconds: number) => Promise<void>;
}): Promise<PendingRoadmapActionLookup> {
  const wait = params.wait ?? ((milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds)));
  let result: { success: boolean; code: number; data?: unknown | null } = { success: false, code: 503 };
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (params.signal?.aborted) return { kind: 'CANCELLED' };
      result = await params.lookup();
      if (result.success || ![404, 502, 503, 504].includes(result.code) || attempt === 2 || params.signal?.aborted) break;
      await wait(200 * (attempt + 1));
    }
  } catch {
    return params.signal?.aborted ? { kind: 'CANCELLED' } : { kind: 'UNKNOWN' };
  }
  if (params.signal?.aborted) return { kind: 'CANCELLED' };
  if (!result.success) return result.code === 404 ? { kind: 'NOT_FOUND' } : { kind: 'UNKNOWN' };

  const accepted = companionTurnAcceptedSchema.safeParse(result.data);
  if (!accepted.success || accepted.data.conversationId !== params.conversationId) return { kind: 'INVALID' };
  let turn: CompanionTurnView | null;
  try {
    turn = await params.readTurn(accepted.data.turnId);
  } catch {
    turn = null;
  }
  if (params.signal?.aborted) return { kind: 'CANCELLED' };
  if (!turn || turn.turnId !== accepted.data.turnId) return { kind: 'UNREFRESHABLE_ACCEPTED' };
  if (turn.actionRef) return { kind: 'ACCEPTED', turn };
  if (turn.actionRecovery?.requestId === params.requestId) return { kind: 'RECOVERABLE', turn };
  return { kind: 'UNRESOLVED_ACCEPTED' };
}
