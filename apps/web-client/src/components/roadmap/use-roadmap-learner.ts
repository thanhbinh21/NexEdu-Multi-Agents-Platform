'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ApiResponse, RoadmapProgressView } from '@lms/types';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { loadRoadmapProgress, saveRoadmapProgress } from './progress-client';
import {
  applyReadResult,
  preservePendingEdit,
  resetLearnerState,
  retryUpdateFromLatest,
  withLatestRevision,
  type LearnerState,
  type RoadmapProgressEdit,
} from './learner-state';

const emptyFailure = (message: string, code = 503): ApiResponse<RoadmapProgressView> => ({ success: false, code, message, data: null, trace_id: '' });

export interface RoadmapLearnerController {
  progress: RoadmapProgressView | null;
  phase: 'loading' | 'guest' | 'ready' | 'error';
  busy: boolean;
  message: string;
  pendingEdit: RoadmapProgressEdit | null;
  conflict: boolean;
  refresh: () => Promise<boolean>;
  save: (edit: RoadmapProgressEdit) => Promise<boolean>;
  retry: () => Promise<boolean>;
  discard: () => void;
  markDirty: (value: boolean) => void;
}

export function useRoadmapLearner(roadmapId: string): RoadmapLearnerController {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  const sessionLoading = useAppSelector((state) => state.auth.isLoading);
  // Auth bootstrap can settle before a streamed Item hydrates. Match its server loading state.
  const hydrated = useHydrated();
  const authLoading = !hydrated || sessionLoading;
  const [learner, setLearner] = useState<LearnerState>(() => resetLearnerState(roadmapId, null, 0));
  const learnerRef = useRef(learner);
  const progressRef = useRef<RoadmapProgressView | null>(null);
  const scopeRef = useRef({ roadmapId, actorId });
  const readVersion = useRef(0);
  const mutationBusy = useRef(false);
  const retryBusy = useRef(false);
  const localDirty = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);

  const scoped = useMemo(() => learner.roadmapId === roadmapId && learner.actorId === actorId
    ? learner
    : resetLearnerState(roadmapId, actorId, 0), [actorId, learner, roadmapId]);

  const refresh = useCallback(async (): Promise<boolean> => {
    if (authLoading || mutationBusy.current) return false;
    const requestVersion = ++readVersion.current;
    const scope = { roadmapId, actorId };
    setLearner((current) => current.roadmapId === scope.roadmapId && current.actorId === scope.actorId
      ? { ...current, requestVersion, phase: current.progress ? current.phase : 'loading' }
      : resetLearnerState(scope.roadmapId, scope.actorId, requestVersion));
    let result: ApiResponse<RoadmapProgressView>;
    try {
      result = await loadRoadmapProgress(scope.roadmapId, scope.actorId);
    } catch {
      result = emptyFailure('Không tải được tiến độ. Kiểm tra kết nối rồi thử lại.');
    }
    if (scopeRef.current.roadmapId !== scope.roadmapId || scopeRef.current.actorId !== scope.actorId) return false;
    if (result.success && result.data) progressRef.current = result.data;
    setLearner((current) => {
      if (current.roadmapId !== scope.roadmapId || current.actorId !== scope.actorId || current.requestVersion !== requestVersion) return current;
      if (!result.success && result.code === 401 && !scope.actorId) {
        return { ...current, phase: 'guest', progress: null, message: '' };
      }
      if (current.dirty || current.pendingEdit) {
        const latest = applyReadResult(current, { ...scope, requestVersion, result });
        return { ...latest, conflict: current.conflict || (result.success && current.pendingEdit !== null) };
      }
      return applyReadResult(current, { ...scope, requestVersion, result });
    });
    return result.success && result.data !== null;
  }, [actorId, authLoading, roadmapId]);

  useLayoutEffect(() => {
    scopeRef.current = { roadmapId, actorId };
    learnerRef.current = scoped;
    progressRef.current = scoped.progress;
  }, [actorId, roadmapId, scoped]);

  useEffect(() => {
    localDirty.current = false;
    setLearner(resetLearnerState(roadmapId, actorId, ++readVersion.current));
  }, [actorId, roadmapId]);

  useEffect(() => {
    if (authLoading) return;
    void refresh();
  }, [authLoading, refresh]);

  const markDirty = useCallback((value: boolean) => {
    localDirty.current = value;
    setLearner((current) => {
      if (current.roadmapId !== roadmapId || current.actorId !== actorId) return current;
      return { ...current, dirty: value };
    });
  }, [actorId, roadmapId]);

  const saveAtRevision = useCallback(async (edit: RoadmapProgressEdit, revisionOverride?: number): Promise<boolean> => {
    const current = learnerRef.current;
    if (authLoading || mutationBusy.current || retryBusy.current || current.roadmapId !== roadmapId || current.actorId !== actorId || (current.phase !== 'ready' && revisionOverride === undefined) || !progressRef.current) return false;
    mutationBusy.current = true;
    const scope = { roadmapId, actorId };
    const pendingEdit = { ...edit };
    const expectedRevision = revisionOverride ?? progressRef.current.revision;
    const requestVersion = ++readVersion.current;
    setLearner((current) => current.roadmapId === scope.roadmapId && current.actorId === scope.actorId
      ? { ...current, busy: true, message: '', conflict: false, dirty: current.dirty || localDirty.current, pendingEdit, requestVersion }
      : current);
    let result: ApiResponse<RoadmapProgressView>;
    try {
      result = await saveRoadmapProgress(scope.roadmapId, withLatestRevision(pendingEdit, expectedRevision), scope.actorId);
    } catch {
      result = emptyFailure('Lưu chưa thành công. Thay đổi vẫn được giữ để thử lại.');
    }
    mutationBusy.current = false;
    if (scopeRef.current.roadmapId !== scope.roadmapId || scopeRef.current.actorId !== scope.actorId) return false;
    if (result.success && result.data) {
      progressRef.current = result.data;
      try {
        const actorChannel = new BroadcastChannel(`roadmap-progress:${scope.actorId}`);
        actorChannel.postMessage({ type: 'changed', roadmapId: scope.roadmapId });
        actorChannel.close();
      } catch { /* Channel is only a refresh hint. */ }
    }
    setLearner((current) => {
      if (current.roadmapId !== scope.roadmapId || current.actorId !== scope.actorId || current.requestVersion !== requestVersion) return current;
      if (!result.success || !result.data) return preservePendingEdit(current, result);
      return { ...current, progress: result.data, phase: 'ready', busy: false, message: 'Đã lưu tiến độ.', pendingEdit: null, conflict: false, dirty: localDirty.current };
    });
    return result.success && result.data !== null;
  }, [actorId, authLoading, roadmapId]);

  const save = useCallback((edit: RoadmapProgressEdit) => saveAtRevision(edit), [saveAtRevision]);

  const retry = useCallback(async () => {
    if (!scoped.pendingEdit || !scoped.progress || mutationBusy.current || retryBusy.current || authLoading) return false;
    retryBusy.current = true;
    const scope = { roadmapId, actorId };
    let latest: ApiResponse<RoadmapProgressView>;
    try { latest = await loadRoadmapProgress(roadmapId, scope.actorId); }
    catch { latest = emptyFailure('Không cập nhật được tiến độ mới nhất. Thay đổi vẫn được giữ để thử lại.'); }
    if (scopeRef.current.roadmapId !== scope.roadmapId || scopeRef.current.actorId !== scope.actorId) { retryBusy.current = false; return false; }
    if (!latest.success || !latest.data) {
      retryBusy.current = false;
      setLearner((current) => current.roadmapId === scope.roadmapId && current.actorId === scope.actorId
        ? { ...current, phase: latest.code === 401 && !scope.actorId ? 'guest' : current.phase, message: latest.code === 409 ? 'Tiến độ đã thay đổi. Tải bản mới nhất rồi thử lại.' : 'Không cập nhật được tiến độ mới nhất. Thay đổi vẫn được giữ để thử lại.' }
        : current);
      return false;
    }
    progressRef.current = latest.data;
    setLearner((current) => current.roadmapId === scope.roadmapId && current.actorId === scope.actorId
      ? { ...current, progress: latest.data, phase: 'ready' }
      : current);
    retryBusy.current = false;
    const retryUpdate = retryUpdateFromLatest(scoped.pendingEdit, latest);
    if (!retryUpdate) return false;
    return saveAtRevision(scoped.pendingEdit, retryUpdate.expectedRevision);
  }, [actorId, authLoading, roadmapId, saveAtRevision, scoped.pendingEdit, scoped.progress]);

  const discard = useCallback(() => {
    localDirty.current = false;
    setLearner((current) => current.roadmapId === roadmapId && current.actorId === actorId
      ? { ...current, pendingEdit: null, conflict: false, dirty: false, message: '', busy: false }
      : current);
  }, [actorId, roadmapId]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined' || !actorId) return;
    const bc = new BroadcastChannel(`roadmap-progress:${actorId}`);
    channel.current = bc;
    bc.onmessage = (event: MessageEvent<{ type?: string; roadmapId?: string }>) => {
      if (event.data?.type !== 'changed') return;
      const current = learnerRef.current;
      if (current.roadmapId !== roadmapId || current.actorId !== actorId) return;
      if (current.dirty || current.pendingEdit || localDirty.current) {
        setLearner((state) => state.roadmapId === roadmapId && state.actorId === actorId
          ? { ...state, conflict: true, message: 'Tiến độ đã đổi ở tab khác. Thay đổi đang nhập được giữ lại.' }
          : state);
        return;
      }
      void refresh();
    };
    return () => { channel.current = null; bc.close(); };
  }, [actorId, refresh, roadmapId]);

  return {
    progress: scoped.progress,
    phase: authLoading ? 'loading' as const : scoped.phase,
    busy: scoped.busy,
    message: scoped.message,
    pendingEdit: scoped.pendingEdit,
    conflict: scoped.conflict,
    refresh,
    save,
    retry,
    discard,
    markDirty,
  };
}

export type { RoadmapProgressEdit };
