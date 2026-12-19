import { z } from 'zod';
import { createCompanionTextTurnRequestSchema, type CreateCompanionTextTurnRequest } from '@lms/types';

export type PendingImageTurn = CreateCompanionTextTurnRequest & {
  imageRefs: [{ attachmentId: string }];
  imageConsent: { termsVersion: string; profileVersion: string; accepted: true };
};

export type CompanionSessionHint = {
  conversationId: string;
  acceptedTurnId?: string;
  pendingImageTurn?: PendingImageTurn;
};

const uuid = z.string().uuid();
const pendingImageTurnSchema = createCompanionTextTurnRequestSchema.refine(value => !!value.imageRefs && !!value.imageConsent);

export function readCompanionSessionHint(raw: string | null): CompanionSessionHint | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || !('conversationId' in value)) return null;
    const conversationId = uuid.safeParse(value.conversationId);
    if (!conversationId.success) return null;
    const hint: CompanionSessionHint = { conversationId: conversationId.data };
    if ('acceptedTurnId' in value) {
      const acceptedTurnId = uuid.safeParse(value.acceptedTurnId);
      if (acceptedTurnId.success) hint.acceptedTurnId = acceptedTurnId.data;
    }
    if ('pendingImageTurn' in value) {
      const pendingImageTurn = pendingImageTurnSchema.safeParse(value.pendingImageTurn);
      if (pendingImageTurn.success) hint.pendingImageTurn = pendingImageTurn.data as PendingImageTurn;
    }
    return hint;
  } catch { return null; }
}

export function serializeCompanionSessionHint(hint: CompanionSessionHint): string {
  return JSON.stringify(hint);
}

export function clearPendingImageTurn(hint: CompanionSessionHint): CompanionSessionHint {
  const next = { ...hint };
  delete next.pendingImageTurn;
  return next;
}
