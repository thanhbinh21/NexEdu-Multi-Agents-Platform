import { companionContextRefSchema, type CompanionContextRef } from '@lms/types';

export type CompanionDraftSnapshot = { text: string; contextRefs?: CompanionContextRef[] };

export function companionDraftSnapshotKey(actorId: string, conversationId: string): string {
  return `nexedu.companion.draft:${encodeURIComponent(actorId)}:${encodeURIComponent(conversationId || 'new')}`;
}

export function readCompanionDraftSnapshot(storage: Pick<Storage, 'getItem'>, key: string): CompanionDraftSnapshot | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || typeof (parsed as { text?: unknown }).text !== 'string') return null;
    const contextRefs = (parsed as { contextRefs?: unknown }).contextRefs;
    if (contextRefs === undefined) return { text: (parsed as { text: string }).text };
    if (!Array.isArray(contextRefs) || contextRefs.length > 5 || !contextRefs.every((ref) => companionContextRefSchema.safeParse(ref).success)) return null;
    return { text: (parsed as { text: string }).text, contextRefs: contextRefs as CompanionContextRef[] };
  } catch {
    return null;
  }
}

export function writeCompanionDraftSnapshot(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  key: string,
  snapshot: CompanionDraftSnapshot,
): void {
  const contextRefs = snapshot.contextRefs ?? [];
  if (!snapshot.text && contextRefs.length === 0) {
    try { storage.removeItem(key); } catch { /* Session storage is a best-effort recovery aid. */ }
    return;
  }
  if (contextRefs.length > 5 || !contextRefs.every((ref) => companionContextRefSchema.safeParse(ref).success)) return;
  try { storage.setItem(key, JSON.stringify({ text: snapshot.text, ...(contextRefs.length ? { contextRefs } : {}) })); } catch { /* Session storage is a best-effort recovery aid. */ }
}

export function readBrowserCompanionDraftSnapshot(actorId: string, conversationId: string): CompanionDraftSnapshot | null {
  try {
    if (typeof window === 'undefined') return null;
    return readCompanionDraftSnapshot(window.sessionStorage, companionDraftSnapshotKey(actorId, conversationId));
  } catch {
    return null;
  }
}

export function writeBrowserCompanionDraftSnapshot(actorId: string, conversationId: string, snapshot: CompanionDraftSnapshot): void {
  try {
    if (typeof window === 'undefined') return;
    writeCompanionDraftSnapshot(window.sessionStorage, companionDraftSnapshotKey(actorId, conversationId), snapshot);
  } catch { /* Session storage may be disabled by the browser. */ }
}

export function clearBrowserCompanionDraftSnapshot(actorId: string, conversationId: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.sessionStorage.removeItem(companionDraftSnapshotKey(actorId, conversationId));
  } catch { /* Session storage may be disabled by the browser. */ }
}
