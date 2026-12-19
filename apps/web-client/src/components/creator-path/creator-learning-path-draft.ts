import { parseCreatorLearningPathDocument, type CreatorLearningPathDocument } from '@lms/types';

export interface CreatorPathDraftSnapshot {
  version: 1;
  baseRevision: number;
  savedAt: string;
  document: CreatorLearningPathDocument;
}

export function creatorPathDraftKey(creatorId: string, pathId: string): string {
  return `nexedu:creator:path-draft:v1:${encodeURIComponent(creatorId)}:${encodeURIComponent(pathId)}`;
}

export function parseCreatorPathDraftSnapshot(value: unknown): CreatorPathDraftSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const snapshot = value as Partial<CreatorPathDraftSnapshot>;
  if (snapshot.version !== 1 || !Number.isSafeInteger(snapshot.baseRevision) || (snapshot.baseRevision ?? -1) < 0
    || typeof snapshot.savedAt !== 'string' || Number.isNaN(Date.parse(snapshot.savedAt))) return null;
  try {
    return { version: 1, baseRevision: snapshot.baseRevision!, savedAt: snapshot.savedAt, document: parseCreatorLearningPathDocument(snapshot.document, { draft: true }) };
  } catch {
    return null;
  }
}
