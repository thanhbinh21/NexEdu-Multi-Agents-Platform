'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppSelector } from '@/lib/redux/hooks';
import {
  createPersonalDraftState,
  acknowledgePersonalCommand,
  editPersonalDraft,
  loadPersonalBase,
  nextPersonalDraftGeneration,
  personalSnapshotDirty,
  receivePersonalRemote,
  rememberPersonalPendingCreate,
  restorePersonalPendingCreate,
  startPersonalCommand,
  setPendingPersonalCreate,
  type PersonalPendingCommand,
  type PersonalDraftState,
} from './personal-draft-state';
import type { PersonalRoadmapView } from '@lms/types';

interface PersonalDraftContextValue {
  state: PersonalDraftState;
  load(view: PersonalRoadmapView): number;
  edit(change: Parameters<typeof editPersonalDraft>[1]): void;
  receiveRemote(view: PersonalRoadmapView): void;
  newGeneration(): void;
  start(command: Parameters<typeof startPersonalCommand>[1]): void;
  setPendingCreate(command: Parameters<typeof setPendingPersonalCreate>[1]): void;
  acknowledge(commandId: string, revision?: number): void;
  setMessage(message: string | null): void;
  reject(commandId: string, message: string): void;
  replace(state: PersonalDraftState): void;
}

const Context = createContext<PersonalDraftContextValue | null>(null);

export function PersonalDraftProvider({ children }: { children: ReactNode }) {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  const pendingCreatesByActor = useRef(new Map<string, PersonalPendingCommand>());
  const [state, setState] = useState(() => createPersonalDraftState(actorId));
  const visibleState = state.actorId === actorId ? state : createPersonalDraftState(actorId);
  useEffect(() => {
    setState((current) => {
      if (current.actorId === actorId) return current;
      rememberPersonalPendingCreate(pendingCreatesByActor.current, current.actorId, current.pendingCreate);
      return restorePersonalPendingCreate(pendingCreatesByActor.current, current, actorId);
    });
  }, [actorId]);

  const load = useCallback((view: PersonalRoadmapView) => {
    let generation = 0;
    setState((current) => {
      generation = current.generation;
      return loadPersonalBase(current, actorId ?? '', view, generation);
    });
    return generation;
  }, [actorId]);
  const edit = useCallback((change: Parameters<typeof editPersonalDraft>[1]) => setState((current) => current.actorId === actorId ? editPersonalDraft(current, change) : current), [actorId]);
  const receiveRemote = useCallback((view: PersonalRoadmapView) => setState((current) => current.actorId === actorId ? receivePersonalRemote(current, view, current.generation) : current), [actorId]);
  const newGeneration = useCallback(() => setState((current) => current.actorId === actorId ? nextPersonalDraftGeneration(current) : current), [actorId]);
  const start = useCallback((command: Parameters<typeof startPersonalCommand>[1]) => setState((current) => current.actorId === actorId ? startPersonalCommand(current, command) : current), [actorId]);
  const setPendingCreate = useCallback((command: Parameters<typeof setPendingPersonalCreate>[1]) => {
    rememberPersonalPendingCreate(pendingCreatesByActor.current, actorId, command);
    setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, command) : current);
  }, [actorId]);
  const acknowledge = useCallback((commandId: string, revision?: number) => setState((current) => current.actorId === actorId ? acknowledgePersonalCommand(current, commandId, revision) : current), [actorId]);
  const setMessage = useCallback((message: string | null) => setState((current) => current.actorId === actorId ? { ...current, message } : current), [actorId]);
  const reject = useCallback((commandId: string, message: string) => setState((current) => current.actorId === actorId && current.pending?.commandId === commandId ? { ...current, pending: null, message } : current), [actorId]);
  const replace = useCallback((next: PersonalDraftState) => { if (next.actorId === actorId) setState(next); }, [actorId]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!personalSnapshotDirty(visibleState) && !visibleState.pending && !visibleState.pendingCreate) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [visibleState]);

  useEffect(() => {
    if (!actorId || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`nexedu-personal-roadmaps:${actorId}`);
    const onMessage = (event: MessageEvent<unknown>) => {
      const value = event.data as { planId?: unknown; kind?: unknown } | null;
      if (!value || typeof value.planId !== 'string' || !['structure', 'progress', 'lifecycle'].includes(String(value.kind))) return;
      if (value.planId !== visibleState.planId) return;
      // A hint only; private content never crosses tabs.
      window.dispatchEvent(new CustomEvent('personal-roadmap-refresh-hint', { detail: { planId: value.planId } }));
    };
    channel.addEventListener('message', onMessage);
    return () => { channel.removeEventListener('message', onMessage); channel.close(); };
  }, [actorId, visibleState.planId]);

  const value = useMemo(() => ({ state: visibleState, load, edit, receiveRemote, newGeneration, start, setPendingCreate, acknowledge, setMessage, reject, replace }), [visibleState, load, edit, receiveRemote, newGeneration, start, setPendingCreate, acknowledge, setMessage, reject, replace]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function usePersonalDraft(): PersonalDraftContextValue {
  const value = useContext(Context);
  if (!value) throw new Error('PersonalDraftProvider is required inside /my-roadmaps.');
  return value;
}

export function usePersonalActorId(): string | null {
  return useAppSelector((state) => state.auth.user?.id ?? null);
}
