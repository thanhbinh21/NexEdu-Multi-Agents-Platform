export const DRY_RUN_FOUNDATION_VERSION_ID = '00000000-0000-4000-8000-000000000001';

export interface FoundationPackVersionSummary {
  id?: string;
  version: number;
  status: string;
}

export interface FoundationPackSummary<TVersion extends FoundationPackVersionSummary = FoundationPackVersionSummary> {
  versions?: TVersion[];
}

export interface PublishedVersionCheckpoint {
  key: string;
  id: string;
  version: number;
  contentSha256?: string | null;
  [field: string]: unknown;
}

/** Resolve an exact draft without treating an absent pack as conflicting history. */
export function findJavaFoundationDraft<TVersion extends FoundationPackVersionSummary>(pack: FoundationPackSummary<TVersion> | null | undefined) {
  const versions = pack?.versions;
  const draft = versions?.find((version) => version.version === 1 && version.status === 'DRAFT');
  const canCreate = pack === null || pack === undefined || (Array.isArray(versions) && versions.length === 0);
  const canResumeDraft = Boolean(draft) && Array.isArray(versions) && versions.length === 1;
  return {
    draft: canResumeDraft ? draft : undefined,
    canCreate,
    canResumeDraft,
  };
}

/** Retain earlier immutable version IDs and reject any conflicting local checkpoint. */
export function mergePublishedVersionCheckpoints<T extends PublishedVersionCheckpoint>(previous: readonly T[], current: readonly T[]): T[] {
  const byVersion = new Map<string, T>();
  for (const entry of [...previous, ...current]) {
    const versionKey = `${entry.key}:${entry.version}`;
    const existing = byVersion.get(versionKey);
    if (existing && (existing.id !== entry.id || existing.contentSha256 !== entry.contentSha256)) {
      throw new Error(`Conflicting immutable publication checkpoint for ${versionKey}`);
    }
    if (!existing) byVersion.set(versionKey, entry);
  }
  return [...byVersion.values()].sort((left, right) => left.key.localeCompare(right.key) || left.version - right.version);
}
