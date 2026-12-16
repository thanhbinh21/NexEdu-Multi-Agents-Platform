import type { PersonalRoadmapDocument, PersonalRoadmapView } from '@lms/types';
import { validatePersonalRoadmapDocument } from '@lms/types';

export interface PersonalRoadmapSnapshot {
  title: string;
  document: PersonalRoadmapDocument;
}

export interface PersonalPendingCommand {
  commandId: string;
  method: 'POST' | 'PUT';
  path: string;
  body: unknown;
}

export interface PersonalDraftState {
  actorId: string | null;
  planId: string | null;
  base: PersonalRoadmapView | null;
  draft: PersonalRoadmapSnapshot | null;
  pending: PersonalPendingCommand | null;
  pendingCreate: PersonalPendingCommand | null;
  remote: PersonalRoadmapView | null;
  undo: PersonalRoadmapSnapshot[];
  generation: number;
  message: string | null;
}

export interface PersonalPendingCreateRecovery<T> {
  command: PersonalPendingCommand;
  metadata: T | null;
}

export type PersonalPendingCreateCache<T = never> = Map<string, PersonalPendingCreateRecovery<T>>;

/** Keep only an actor's exact uncertain create command in provider memory across account switches. */
export function rememberPersonalPendingCreate<T>(cache: PersonalPendingCreateCache<T>, actorId: string | null, command: PersonalPendingCommand | null, metadata?: T): void {
  if (!actorId) return;
  if (command) {
    const previous = cache.get(actorId);
    const retainedMetadata = metadata === undefined && previous?.command.commandId === command.commandId ? previous.metadata : metadata ?? null;
    cache.set(actorId, { command: structuredClone(command), metadata: retainedMetadata === null ? null : structuredClone(retainedMetadata) });
  }
  else cache.delete(actorId);
}

export function getPersonalPendingCreateRecovery<T>(cache: PersonalPendingCreateCache<T>, actorId: string | null): PersonalPendingCreateRecovery<T> | null {
  const recovery = actorId ? cache.get(actorId) : null;
  return recovery ? structuredClone(recovery) : null;
}

export function restorePersonalPendingCreate<T>(cache: PersonalPendingCreateCache<T>, state: PersonalDraftState, actorId: string | null): PersonalDraftState {
  const next = resetPersonalDraftActor(state, actorId);
  const command = actorId ? cache.get(actorId)?.command : null;
  return command ? setPendingPersonalCreate(next, command) : next;
}

export const PERSONAL_UNDO_LIMIT = 50;

export function createPersonalDraftState(actorId: string | null, planId: string | null = null): PersonalDraftState {
  return { actorId, planId, base: null, draft: null, pending: null, pendingCreate: null, remote: null, undo: [], generation: 0, message: null };
}

export function setPendingPersonalCreate(state: PersonalDraftState, command: PersonalPendingCommand | null): PersonalDraftState {
  return { ...state, pendingCreate: command ? structuredClone(command) : null };
}

export function clonePersonalSnapshot(snapshot: PersonalRoadmapSnapshot): PersonalRoadmapSnapshot {
  return structuredClone(snapshot);
}

export function loadPersonalBase(state: PersonalDraftState, actorId: string, view: PersonalRoadmapView, generation = state.generation): PersonalDraftState {
  if (state.actorId !== actorId || generation !== state.generation) return state;
  if (state.planId && state.planId !== view.id) {
    // Keep an unsaved or uncertain draft attached to its original plan until it is recovered.
    if (state.pending || personalSnapshotDirty(state)) return state;
    state = createPersonalDraftState(actorId, view.id);
    state = { ...state, generation };
  }
  if (state.base && personalSnapshotDirty(state)) {
    const sameStructure = state.base.revision === view.revision
      && state.base.title === view.title
      && state.base.status === view.status
      && state.base.archivedAt === view.archivedAt
      && JSON.stringify(state.base.document) === JSON.stringify(view.document);
    if (sameStructure) {
      const withProgress = (current: PersonalRoadmapView): PersonalRoadmapView => ({
        ...current,
        progress: structuredClone(view.progress),
        summary: structuredClone(view.summary),
      });
      return {
        ...state,
        base: withProgress(state.base),
        remote: state.remote ? withProgress(state.remote) : null,
      };
    }
    return receivePersonalRemote(state, view, generation);
  }
  const base = structuredClone(view);
  return {
    ...state,
    planId: view.id,
    base,
    draft: state.pending || state.draft && personalSnapshotDirty(state) ? state.draft : { title: view.title, document: structuredClone(view.document) },
    remote: null,
    undo: [],
    message: null,
  };
}

export function editPersonalDraft(state: PersonalDraftState, change: (current: PersonalRoadmapSnapshot) => PersonalRoadmapSnapshot): PersonalDraftState {
  if (!state.draft || state.pending) return state;
  const next = change(clonePersonalSnapshot(state.draft));
  if (JSON.stringify(next) === JSON.stringify(state.draft)) return state;
  return { ...state, draft: next, undo: [...state.undo, clonePersonalSnapshot(state.draft)].slice(-PERSONAL_UNDO_LIMIT), message: null };
}

export function undoPersonalDraft(state: PersonalDraftState): PersonalDraftState {
  if (state.pending || state.undo.length === 0) return state;
  const undo = [...state.undo];
  const draft = undo.pop()!;
  return { ...state, draft, undo, message: null };
}

export function discardPersonalDraft(state: PersonalDraftState): PersonalDraftState {
  if (!state.base || state.pending) return state;
  const base = state.remote ?? state.base;
  return { ...state, base: structuredClone(base), draft: { title: base.title, document: structuredClone(base.document) }, remote: null, undo: [], message: null };
}

export function startPersonalCommand(state: PersonalDraftState, command: PersonalPendingCommand): PersonalDraftState {
  if (state.pending) return state;
  return { ...state, pending: structuredClone(command), message: null };
}

export function retryPersonalCommand(state: PersonalDraftState): PersonalPendingCommand | null {
  return state.pending ? structuredClone(state.pending) : null;
}

export function acknowledgePersonalCommand(state: PersonalDraftState, commandId: string, revision?: number): PersonalDraftState {
  if (state.pending?.commandId !== commandId) return state;
  const savedRevision = revision ?? (state.pending.body as { expectedRevision?: number } | null)?.expectedRevision ?? state.base?.revision;
  const acknowledgedBase = state.base && state.draft ? {
    ...state.base,
    ...(typeof savedRevision === 'number' ? { revision: savedRevision } : {}),
    title: state.draft.title,
    document: structuredClone(state.draft.document),
  } : state.base;
  return { ...state, base: acknowledgedBase, pending: null, undo: [], remote: null, message: 'Đã lưu. Đang tải trạng thái mới nhất…' };
}

export function receivePersonalRemote(state: PersonalDraftState, view: PersonalRoadmapView, generation: number): PersonalDraftState {
  if (generation !== state.generation || view.id !== state.planId || state.actorId === null) return state;
  return { ...state, remote: structuredClone(view), message: 'Lộ trình đã được cập nhật ở nơi khác. Chọn cơ sở mới trước khi lưu.' };
}

export interface PersonalDraftCompare { changed: string[]; conflicts: string[] }

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIdentifiedArray = (value: unknown): value is Record<string, unknown>[] => Array.isArray(value) && value.every((item) => isRecord(item) && typeof item.id === 'string');

function compareValue(base: unknown, local: unknown, remote: unknown, path: string, changed: string[], conflicts: string[]) {
  if (same(base, local)) return;
  if (isIdentifiedArray(base) && isIdentifiedArray(local) && isIdentifiedArray(remote)) {
    const baseMap = new Map(base.map((item) => [item.id as string, item]));
    const localMap = new Map(local.map((item) => [item.id as string, item]));
    const remoteMap = new Map(remote.map((item) => [item.id as string, item]));
    for (const id of new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])) {
      compareValue(baseMap.get(id), localMap.get(id), remoteMap.get(id), `${path}:${id}`, changed, conflicts);
    }
    return;
  }
  if (isRecord(base) && isRecord(local) && isRecord(remote)) {
    for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
      compareValue(base[key], local[key], remote[key], path ? `${path}.${key}` : key, changed, conflicts);
    }
    return;
  }
  changed.push(path);
  if (!same(base, remote) && !same(local, remote)) conflicts.push(path);
}

export function comparePersonalDraft(base: PersonalRoadmapSnapshot, draft: PersonalRoadmapSnapshot, remote: PersonalRoadmapView): PersonalDraftCompare {
  const changed: string[] = [];
  const conflicts: string[] = [];
  compareValue(base.title, draft.title, remote.title, 'title', changed, conflicts);
  compareValue(base.document, draft.document, remote.document, 'document', changed, conflicts);
  return { changed, conflicts };
}

function mergeValue(base: unknown, local: unknown, remote: unknown, path: string, keep: ReadonlySet<string>): unknown {
  if (same(base, local)) return structuredClone(remote);
  if (same(base, remote) || same(local, remote)) return structuredClone(local);
  if (isRecord(base) && isRecord(local) && isRecord(remote)) {
    const output: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
      const value = mergeValue(base[key], local[key], remote[key], path ? `${path}.${key}` : key, keep);
      if (value !== undefined) output[key] = value;
    }
    return output;
  }
  if (isIdentifiedArray(base) && isIdentifiedArray(local) && isIdentifiedArray(remote)) {
    const baseMap = new Map(base.map((item) => [item.id as string, item]));
    const localMap = new Map(local.map((item) => [item.id as string, item]));
    const remoteMap = new Map(remote.map((item) => [item.id as string, item]));
    const output: Record<string, unknown>[] = [];
    for (const id of new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])) {
      const rowPath = `${path}:${id}`;
      const b = baseMap.get(id); const l = localMap.get(id); const r = remoteMap.get(id);
      if (b && !l) { if (r && !same(b, r) && !keep.has(rowPath)) output.push(structuredClone(r)); continue; }
      if (b && l && !r) { if (keep.has(rowPath)) output.push(structuredClone(l)); continue; }
      if (!b && l && r) { output.push(structuredClone(keep.has(rowPath) ? l : r)); continue; }
      const value = mergeValue(b, l, r, rowPath, keep);
      if (isRecord(value)) output.push(value);
    }
    if (output.every((item) => typeof item.order === 'number')) output.sort((a, b) => Number(a.order) - Number(b.order));
    return output;
  }
  return structuredClone(keep.has(path) ? local : remote);
}

/** Reapply only locally changed fields and stable-ID entities onto a fresh server snapshot. */
export function reapplyPersonalDraft(state: PersonalDraftState, conflictKeysToKeep: ReadonlySet<string> = new Set()): PersonalDraftState {
  if (!state.base || !state.draft || !state.remote || state.pending) return state;
  const compare = comparePersonalDraft({ title: state.base.title, document: state.base.document }, state.draft, state.remote);
  const title = mergeValue(state.base.title, state.draft.title, state.remote.title, 'title', conflictKeysToKeep) as string;
  const document = mergeValue(state.base.document, state.draft.document, state.remote.document, 'document', conflictKeysToKeep) as PersonalRoadmapDocument;
  if (validatePersonalRoadmapDocument(document).errors.length) {
    return { ...state, message: 'Không thể ghép các thay đổi vì cấu trúc lộ trình không hợp lệ. Bản nháp và xung đột vẫn được giữ.' };
  }
  return {
    ...state,
    base: structuredClone(state.remote),
    draft: { title, document },
    remote: null,
    undo: [],
    message: compare.conflicts.length ? 'Đã áp dụng lựa chọn lên phiên bản mới. Kiểm tra rồi lưu lại.' : 'Đã ghép các thay đổi không xung đột. Kiểm tra rồi lưu lại.',
  };
}

export function resetPersonalDraftActor(state: PersonalDraftState, actorId: string | null): PersonalDraftState {
  return state.actorId === actorId ? state : createPersonalDraftState(actorId);
}

export function nextPersonalDraftGeneration(state: PersonalDraftState): PersonalDraftState {
  return { ...state, generation: state.generation + 1 };
}

export function personalSnapshotDirty(state: PersonalDraftState): boolean {
  return !!state.base && !!state.draft && (state.base.title !== state.draft.title || JSON.stringify(state.base.document) !== JSON.stringify(state.draft.document));
}

export function hasUnresolvedPersonalDraft(state: PersonalDraftState): boolean {
  return !!state.pendingCreate || !!state.pending || !!state.planId && personalSnapshotDirty(state);
}
