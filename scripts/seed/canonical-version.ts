export type CanonicalPackVersionSnapshot = {
  id: string;
  version: number;
  status: string;
};

export type CanonicalDraftVersionSelection =
  | { kind: 'existing'; id: string; version: number }
  | { kind: 'new'; version: number };

export function resolveCanonicalDraftVersion(
  versions: readonly CanonicalPackVersionSnapshot[],
): CanonicalDraftVersionSelection {
  const draft = versions
    .filter((version) => version.status === 'DRAFT')
    .sort((left, right) => right.version - left.version)[0];

  if (draft) {
    return { kind: 'existing', id: draft.id, version: draft.version };
  }

  const highestVersion = versions.reduce((highest, version) => Math.max(highest, version.version), 0);
  return { kind: 'new', version: highestVersion + 1 };
}
