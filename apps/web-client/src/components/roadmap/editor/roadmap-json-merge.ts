import type { RoadmapDataset } from '@lms/types';

export type RoadmapCollectionKey =
  | 'roadmaps'
  | 'items'
  | 'sources'
  | 'resources'
  | 'itemResourceMappings';

export interface RoadmapMergeConflict {
  id: string;
  collection: RoadmapCollectionKey;
  recordKey: string;
  label: string;
  baseRecord: unknown | null;
  localRecord: unknown | null;
  remoteRecord: unknown | null;
}

export interface RoadmapThreeWayMergeResult {
  merged: RoadmapDataset;
  conflicts: RoadmapMergeConflict[];
  autoAdoptedRemoteCount: number;
  autoKeptLocalCount: number;
}

function recordKeyOf(collection: RoadmapCollectionKey, record: unknown): string {
  if (!record || typeof record !== 'object') return JSON.stringify(record);
  const obj = record as Record<string, unknown>;
  if (collection === 'itemResourceMappings') {
    return `${String(obj.itemId ?? '')}::${String(obj.resourceId ?? '')}`;
  }
  return String(obj.id ?? JSON.stringify(obj));
}

function recordLabelOf(record: unknown, fallback: string): string {
  if (!record || typeof record !== 'object') return fallback;
  const obj = record as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : null;
  const supports = typeof obj.supports === 'string' && obj.supports.trim() ? obj.supports.trim() : null;
  return title ?? supports ?? fallback;
}

function canonicalString(value: unknown): string {
  return value === undefined ? 'null' : JSON.stringify(value);
}

export function computeRoadmapThreeWayMerge(
  base: RoadmapDataset,
  local: RoadmapDataset,
  remote: RoadmapDataset,
): RoadmapThreeWayMergeResult {
  const merged = structuredClone(remote);
  const conflicts: RoadmapMergeConflict[] = [];
  let autoAdoptedRemoteCount = 0;
  let autoKeptLocalCount = 0;

  const collections: RoadmapCollectionKey[] = [
    'roadmaps',
    'items',
    'sources',
    'resources',
    'itemResourceMappings',
  ];

  for (const collection of collections) {
    const baseList = (base[collection] as unknown[]) ?? [];
    const localList = (local[collection] as unknown[]) ?? [];
    const remoteList = (remote[collection] as unknown[]) ?? [];

    const baseMap = new Map<string, unknown>();
    const localMap = new Map<string, unknown>();
    const remoteMap = new Map<string, unknown>();
    const orderedKeys: string[] = [];
    const seen = new Set<string>();

    for (const r of remoteList) {
      const k = recordKeyOf(collection, r);
      remoteMap.set(k, r);
      if (!seen.has(k)) {
        seen.add(k);
        orderedKeys.push(k);
      }
    }
    for (const l of localList) {
      const k = recordKeyOf(collection, l);
      localMap.set(k, l);
      if (!seen.has(k)) {
        seen.add(k);
        orderedKeys.push(k);
      }
    }
    for (const b of baseList) {
      const k = recordKeyOf(collection, b);
      baseMap.set(k, b);
    }

    const nextList: unknown[] = [];

    for (const key of orderedKeys) {
      const baseRec = baseMap.get(key) ?? null;
      const localRec = localMap.get(key) ?? null;
      const remoteRec = remoteMap.get(key) ?? null;

      const bStr = canonicalString(baseRec);
      const lStr = canonicalString(localRec);
      const rStr = canonicalString(remoteRec);

      if (lStr === rStr) {
        if (remoteRec !== null) nextList.push(structuredClone(remoteRec));
        continue;
      }

      if (lStr === bStr) {
        // Unchanged locally, changed remotely -> keep remote
        autoAdoptedRemoteCount += 1;
        if (remoteRec !== null) nextList.push(structuredClone(remoteRec));
        continue;
      }

      if (rStr === bStr) {
        // Unchanged remotely, changed locally -> keep local
        autoKeptLocalCount += 1;
        if (localRec !== null) nextList.push(structuredClone(localRec));
        continue;
      }

      // True conflict on this entity key; tentatively keep remote until admin chooses
      if (remoteRec !== null) nextList.push(structuredClone(remoteRec));
      conflicts.push({
        id: `${collection}:${key}`,
        collection,
        recordKey: key,
        label: recordLabelOf(localRec ?? remoteRec ?? baseRec, key),
        baseRecord: baseRec ? structuredClone(baseRec) : null,
        localRecord: localRec ? structuredClone(localRec) : null,
        remoteRecord: remoteRec ? structuredClone(remoteRec) : null,
      });
    }

    (merged as unknown as Record<string, unknown[]>)[collection] = nextList;
  }

  return { merged, conflicts, autoAdoptedRemoteCount, autoKeptLocalCount };
}

export function applyRoadmapConflictResolutions(
  merged: RoadmapDataset,
  conflicts: RoadmapMergeConflict[],
  choices: Record<string, 'local' | 'remote'>,
): RoadmapDataset {
  const result = structuredClone(merged);

  for (const conflict of conflicts) {
    const choice = choices[conflict.id] ?? 'remote';
    const picked = choice === 'local' ? conflict.localRecord : conflict.remoteRecord;
    const list = ((result[conflict.collection] as unknown[]) ?? []).filter(
      (item) => recordKeyOf(conflict.collection, item) !== conflict.recordKey,
    );
    if (picked !== null) {
      list.push(structuredClone(picked));
    }
    (result as unknown as Record<string, unknown[]>)[conflict.collection] = list;
  }

  return result;
}
