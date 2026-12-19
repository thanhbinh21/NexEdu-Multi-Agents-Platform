import {
  createCompanionClarificationReplyRequestSchema,
  type CreateCompanionClarificationReplyRequest,
} from '@lms/types';

export const storedClarificationReplySchema = createCompanionClarificationReplyRequestSchema;

export function parseStoredClarificationReply(value: string | null): CreateCompanionClarificationReplyRequest | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    const result = storedClarificationReplySchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function clarificationStorageKey(
  kind: 'draft' | 'pending',
  actorId: string,
  conversationId: string,
  questionTurnId: string,
  revision: number,
): string {
  return [
    'nexedu.companion.clarification',
    kind,
    actorId,
    conversationId,
    questionTurnId,
    String(revision),
  ].map(encodeURIComponent).join(':');
}

export function clarificationDraftStorageKey(
  actorId: string,
  conversationId: string,
  questionTurnId: string,
  revision: number,
): string {
  return clarificationStorageKey('draft', actorId, conversationId, questionTurnId, revision);
}

export function clarificationPendingStorageKey(
  actorId: string,
  conversationId: string,
  questionTurnId: string,
  revision: number,
): string {
  return clarificationStorageKey('pending', actorId, conversationId, questionTurnId, revision);
}
