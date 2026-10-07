export interface PublicationVersionSummary {
  id: string;
  version: number;
  status: string;
}

export type NextPublication =
  | { kind: 'create' }
  | { kind: 'resume'; id: string }
  | { kind: 'published'; id: string };

/** Resolve a task-owned next version without skipping or rewriting publication history. */
export function resolveNextPublication(
  versions: readonly PublicationVersionSummary[],
  targetVersion: number,
): NextPublication {
  if (!Number.isSafeInteger(targetVersion) || targetVersion < 1) {
    throw new Error('Target publication version must be a positive integer.');
  }

  const byVersion = new Map<number, PublicationVersionSummary>();
  for (const entry of versions) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim()
      || !Number.isSafeInteger(entry.version) || entry.version < 1
      || typeof entry.status !== 'string' || !entry.status.trim()) {
      throw new Error('Publication history contains an invalid version summary.');
    }
    if (byVersion.has(entry.version)) {
      throw new Error(`Publication history contains duplicate version number ${entry.version}.`);
    }
    byVersion.set(entry.version, entry);
  }

  if ([...byVersion.keys()].some((version) => version > targetVersion)) {
    throw new Error(`Publication has later publication history after v${targetVersion}; refusing to mutate it.`);
  }
  for (let version = 1; version < targetVersion; version += 1) {
    if (!byVersion.has(version)) {
      throw new Error(`Publication history is missing predecessor v${version}.`);
    }
  }

  const target = byVersion.get(targetVersion);
  if (target?.status === 'PUBLISHED') return { kind: 'published', id: target.id };
  if (target && target.status !== 'DRAFT') {
    throw new Error(`Target v${targetVersion} cannot be resumed or rewritten from status ${target.status}.`);
  }

  if (targetVersion > 1 && byVersion.get(targetVersion - 1)?.status !== 'PUBLISHED') {
    throw new Error(`Publication predecessor v${targetVersion - 1} must remain published before creating or resuming v${targetVersion}.`);
  }

  return target ? { kind: 'resume', id: target.id } : { kind: 'create' };
}
