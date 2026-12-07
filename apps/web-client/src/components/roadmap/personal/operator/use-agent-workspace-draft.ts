'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { agentWorkspaceDraftViewSchema, type CompanionContextRef, type CompanionRoadmapActionRequest } from '@lms/types';
import { newPersonalCommandId, personalApi } from '../personal-client';

export type WorkspaceMode = 'COMPANION' | 'OPERATOR';
export type WorkspaceDraftContent =
  | { mode: 'COMPANION'; text: string; contextRefs?: CompanionContextRef[]; conversationId?: string; pendingSubmit?: { requestId: string; turnId?: string; taskId?: string; kind?: 'TURN' | 'ROADMAP_ACTION'; command?: CompanionRoadmapActionRequest } }
  | { mode: 'OPERATOR'; text: string; selectedSkillRoadmapIds?: string[]; taskId?: string; proposalEdit?: { taskId: string; taskRevision: number; operationId: string; proposalRevision: number; title: string; skillRoadmapIds: string[] }; pendingSubmit?: { requestId: string; turnId?: string; taskId?: string } };
export type WorkspaceDraftView = { id: string; mode: WorkspaceMode; revision: number; content: WorkspaceDraftContent | null; expiresAt: string };
type SaveDraftInput = { expectedDraftId: string | null; expectedRevision: number; requestId: string; content: WorkspaceDraftContent };
type DeleteDraftInput = { expectedDraftId: string | null; expectedRevision: number; requestId: string };

export function isDeepLinkWorkspaceDraftDetached(params: {
  loaded: boolean;
  targetId: string;
  draftTargetId?: string;
  hasSavedDraft?: boolean;
  hasLocalEdit: boolean;
}): boolean {
  if (!params.loaded || !params.targetId || params.hasLocalEdit) return false;
  if (params.draftTargetId) return params.draftTargetId !== params.targetId;
  return Boolean(params.hasSavedDraft);
}

export function useAgentWorkspaceDraft<T extends WorkspaceDraftContent>(mode: T['mode'], actorId: string | null,
  onRestore: (content: T | null) => void) {
  const [view, setView] = useState<WorkspaceDraftView | null>(null);
  const [remoteView, setRemoteView] = useState<WorkspaceDraftView | null>(null);
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'unsaved' | 'conflict' | 'error'>(actorId ? 'loading' : 'saved');
  const [loaded, setLoaded] = useState(!actorId);
  const [editVersion, setEditVersion] = useState(0);
  const latestEditVersion = useRef(0);
  const latestView = useRef<WorkspaceDraftView | null>(null);
  const generation = useRef(0);
  const restore = useRef(onRestore);
  const retryCommand = useRef<{ body: SaveDraftInput; text: string } | null>(null);
  const deleteCommand = useRef<DeleteDraftInput | null>(null);
  const mutationChain = useRef<Promise<boolean>>(Promise.resolve(true));
  const suppressBeforeUnloadRef = useRef(false);

  const enqueueMutation = useCallback((fn: () => Promise<boolean>) => {
    const next = mutationChain.current.catch(() => false).then(fn);
    mutationChain.current = next;
    return next;
  }, []);

  useEffect(() => {
    if (!actorId || status === 'saved' || status === 'loading' || suppressBeforeUnloadRef.current) return;
    if (!['unsaved', 'saving', 'conflict'].includes(status)) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [actorId, status]);

  useEffect(() => { restore.current = onRestore; }, [onRestore]);

  const read = useCallback(async (signal?: AbortSignal) => {
    if (!actorId) return null;
    const path = `/api/agent-workspace/drafts/${mode.toLowerCase()}`;
    let result = await personalApi<WorkspaceDraftView | null>(path, { signal }, actorId);
    if (!result.success && [502, 503, 504].includes(result.code) && !signal?.aborted) {
      result = await personalApi<WorkspaceDraftView | null>(path, { signal }, actorId);
    }
    if (!result.success) throw new Error('draft-read');
    if (result.data === null) return null;
    const parsed = agentWorkspaceDraftViewSchema.safeParse(result.data);
    if (!parsed.success || parsed.data.mode !== mode || parsed.data.content && parsed.data.content.mode !== mode) throw new Error('draft-shape');
    return parsed.data;
  }, [actorId, mode]);

  useEffect(() => {
    const run = ++generation.current;
    if (!actorId) return;
    const request = new AbortController();
    void read(request.signal).then(current => {
      if (request.signal.aborted || generation.current !== run) return;
      latestView.current = current; setView(current); restore.current(current?.content as T | null ?? null); setLoaded(true); setStatus('saved');
    }).catch(() => {
      if (request.signal.aborted || generation.current !== run) return;
      setLoaded(true); setStatus('error');
    });
    return () => { request.abort(); generation.current += 1; };
  }, [actorId, read]);

  const save = useCallback((content: T, retry = false, expectedPendingRequestId?: string) => enqueueMutation(async () => {
    if (!actorId) return false;
    if (expectedPendingRequestId && latestView.current?.content?.pendingSubmit?.requestId !== expectedPendingRequestId) return false;
    suppressBeforeUnloadRef.current = false;
    const run = generation.current;
    const body: SaveDraftInput = retry && retryCommand.current
      ? retryCommand.current.body
      : { expectedDraftId: latestView.current?.id ?? null, expectedRevision: latestView.current?.revision ?? 0, requestId: newPersonalCommandId(), content };
    if (!retry) retryCommand.current = { body, text: JSON.stringify(content) };
    setStatus('saving');
    let result = await personalApi<WorkspaceDraftView>(`/api/agent-workspace/drafts/${mode.toLowerCase()}`, {
      method: 'POST', body: JSON.stringify(body),
    }, actorId);
    if (!result.success && [502, 503, 504].includes(result.code) && generation.current === run) {
      result = await personalApi<WorkspaceDraftView>(`/api/agent-workspace/drafts/${mode.toLowerCase()}`, {
        method: 'POST', body: JSON.stringify(body),
      }, actorId);
    }
    if (generation.current !== run) return false;
    const savedView = result.success ? agentWorkspaceDraftViewSchema.safeParse(result.data) : null;
    if (savedView?.success && savedView.data.mode === mode && savedView.data.content?.mode === mode) {
      retryCommand.current = null; latestView.current = savedView.data; setView(savedView.data); setRemoteView(null); setStatus('saved'); return true;
    }
    if (result.code === 409) {
      retryCommand.current = null;
      try {
        const current = await read();
        if (generation.current !== run) return false;
        setRemoteView(current);
      } catch {
        if (generation.current !== run) return false;
        setRemoteView(null);
      }
      setStatus('conflict'); return false;
    }
    setStatus('error'); return false;
  }), [actorId, enqueueMutation, mode, read]);

  const useRemote = useCallback(() => {
    if (!remoteView) return;
    latestView.current = remoteView; setView(remoteView); restore.current(remoteView.content as T | null); setRemoteView(null); setStatus('saved');
  }, [remoteView]);

  const overwriteRemote = useCallback(() => {
    latestView.current = remoteView; setView(remoteView); setRemoteView(null);
    latestEditVersion.current += 1; setEditVersion(latestEditVersion.current); setStatus('unsaved');
  }, [remoteView]);

  const retrySave = useCallback((content: T) => save(content, true), [save]);

  const clear = useCallback((expectedEditVersion: number | null = editVersion, acceptedRequestId?: string,
    expectedView?: Pick<WorkspaceDraftView, 'id' | 'revision'>) => {
    const manualDiscard = expectedEditVersion === null;
    if (manualDiscard) {
      suppressBeforeUnloadRef.current = true;
      latestEditVersion.current += 1;
      setEditVersion(latestEditVersion.current);
    }
    return enqueueMutation(async () => {
      if (!actorId) return false;
      const run = generation.current;
      if (!manualDiscard && (latestEditVersion.current !== expectedEditVersion
        || acceptedRequestId && latestView.current?.content?.pendingSubmit?.requestId !== acceptedRequestId
        || expectedView && (latestView.current?.id !== expectedView.id || latestView.current.revision !== expectedView.revision))) {
        return false;
      }
      if (manualDiscard && (!latestView.current || latestView.current.content === null)) {
        retryCommand.current = null;
        deleteCommand.current = null;
        setRemoteView(null);
        restore.current(null);
        setStatus('saved');
        return true;
      }
      const makeBody = () => ({
        expectedDraftId: latestView.current?.id ?? null,
        expectedRevision: latestView.current?.revision ?? 0,
        requestId: newPersonalCommandId(),
      });
      const body = !manualDiscard && deleteCommand.current ? deleteCommand.current : makeBody();
      deleteCommand.current = body;
      setStatus('saving');
      let result = await personalApi<WorkspaceDraftView>(`/api/agent-workspace/drafts/${mode.toLowerCase()}`, {
        method: 'DELETE', body: JSON.stringify(body),
      }, actorId);
      if (!result.success && [502, 503, 504].includes(result.code) && generation.current === run) {
        result = await personalApi<WorkspaceDraftView>(`/api/agent-workspace/drafts/${mode.toLowerCase()}`, {
          method: 'DELETE', body: JSON.stringify(body),
        }, actorId);
      }
      if (generation.current !== run) return false;
      if (manualDiscard && result.code === 409) {
        deleteCommand.current = null;
        try {
          const latest = await read();
          if (generation.current !== run) return false;
          latestView.current = latest;
          if (!latest || latest.content === null) {
            setView(latest);
            setRemoteView(null);
            restore.current(null);
            setStatus('saved');
            return true;
          }
          const retryBody = { expectedDraftId: latest.id, expectedRevision: latest.revision, requestId: newPersonalCommandId() };
          result = await personalApi<WorkspaceDraftView>(`/api/agent-workspace/drafts/${mode.toLowerCase()}`, {
            method: 'DELETE', body: JSON.stringify(retryBody),
          }, actorId);
          if (generation.current !== run) return false;
        } catch {
          if (generation.current !== run) return false;
        }
      }
      const deletedView = result.success ? agentWorkspaceDraftViewSchema.safeParse(result.data) : null;
      if (!deletedView?.success || deletedView.data.mode !== mode || deletedView.data.content !== null) {
        if (result.code === 409) {
          deleteCommand.current = null;
          try {
            const current = await read();
            if (generation.current !== run) return false;
            setRemoteView(current);
          } catch {
            if (generation.current !== run) return false;
            setRemoteView(null);
          }
          setStatus('conflict');
        } else setStatus('error');
        return false;
      }
      deleteCommand.current = null;
      latestView.current = deletedView.data; setView(deletedView.data); setRemoteView(null); retryCommand.current = null;
      if (manualDiscard || latestEditVersion.current === expectedEditVersion) {
        restore.current(null);
        setStatus('saved');
      } else {
        setStatus('unsaved');
      }
      return true;
    });
  }, [actorId, editVersion, enqueueMutation, mode, read]);

  const markEdited = useCallback(() => {
    suppressBeforeUnloadRef.current = false;
    latestEditVersion.current += 1;
    setEditVersion(latestEditVersion.current);
    setStatus('unsaved');
    return latestEditVersion.current;
  }, []);

  return { status, loaded, view, remoteView, editVersion, markEdited, save, read, useRemote, overwriteRemote, retrySave, clear };
}
