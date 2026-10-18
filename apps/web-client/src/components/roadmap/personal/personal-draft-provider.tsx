'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  getPersonalPendingCreateRecovery,
  restorePersonalPendingCreate,
  startPersonalCommand,
  setPendingPersonalCreate,
  type PersonalPendingCreateCache,
  type PersonalPendingCommand,
  type PersonalDraftState,
} from './personal-draft-state';
import type { PersonalRoadmapView } from '@lms/types';
import type { CareerSetupDraft } from './personal-career-draft';

interface PersonalDraftContextValue {
  state: PersonalDraftState;
  careerSetup: PersonalCareerSetup | null;
  pendingCareerCreate: PersonalPendingCareerCreate | null;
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
  setPendingCareerCreate(recovery: PersonalPendingCareerCreate | null): void;
  setCareerSetup(setup: PersonalCareerSetup | null): void;
  clearCareerSetup(planId: string): void;
}

export interface PersonalCareerSetup extends CareerSetupDraft {
  actorId: string;
  planId: string;
}

export interface PersonalPendingCareerCreate {
  actorId: string;
  command: PersonalPendingCommand;
  setup: CareerSetupDraft;
}

const Context = createContext<PersonalDraftContextValue | null>(null);

export function PersonalDraftProvider({ children }: { children: ReactNode }) {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  const [pendingCreatesByActor, setPendingCreatesByActor] = useState<PersonalPendingCreateCache<{ setup: CareerSetupDraft }>>(() => new Map());
  const [careerSetupsByActor, setCareerSetupsByActor] = useState(() => new Map<string, PersonalCareerSetup>());
  const [state, setState] = useState(() => createPersonalDraftState(actorId));
  if (state.actorId !== actorId) {
    setState(restorePersonalPendingCreate(pendingCreatesByActor, state, actorId));
  }
  const visibleState = state.actorId === actorId ? state : createPersonalDraftState(actorId);
  const visibleCareerSetup = useMemo(() => actorId ? careerSetupsByActor.get(actorId) ?? null : null, [actorId, careerSetupsByActor]);
  const pendingCareerCreate = useMemo(() => {
    if (!actorId) return null;
    const recovery = getPersonalPendingCreateRecovery(pendingCreatesByActor, actorId);
    return recovery?.metadata ? { actorId, command: recovery.command, setup: recovery.metadata.setup } : null;
  }, [actorId, pendingCreatesByActor]);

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
    setPendingCreatesByActor((current) => {
      const next = new Map(current);
      rememberPersonalPendingCreate(next, actorId, command);
      return next;
    });
    setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, command) : current);
  }, [actorId]);
  const setPendingCareerCreate = useCallback((recovery: PersonalPendingCareerCreate | null) => {
    if (!actorId || recovery && recovery.actorId !== actorId) return;
    setPendingCreatesByActor((current) => {
      const next = new Map(current);
      rememberPersonalPendingCreate(next, actorId, recovery?.command ?? null, recovery ? { setup: recovery.setup } : undefined);
      return next;
    });
    setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, recovery?.command ?? null) : current);
  }, [actorId]);
  const acknowledge = useCallback((commandId: string, revision?: number) => setState((current) => current.actorId === actorId ? acknowledgePersonalCommand(current, commandId, revision) : current), [actorId]);
  const setMessage = useCallback((message: string | null) => setState((current) => current.actorId === actorId ? { ...current, message } : current), [actorId]);
  const reject = useCallback((commandId: string, message: string) => setState((current) => current.actorId === actorId && current.pending?.commandId === commandId ? { ...current, pending: null, message } : current), [actorId]);
  const replace = useCallback((next: PersonalDraftState) => { if (next.actorId === actorId) setState(next); }, [actorId]);
  const setCareerSetup = useCallback((setup: PersonalCareerSetup | null) => {
    if (!actorId || setup && setup.actorId !== actorId) return;
    setCareerSetupsByActor((current) => {
      const next = new Map(current);
      if (setup) next.set(actorId, structuredClone(setup));
      else next.delete(actorId);
      return next;
    });
  }, [actorId]);
  const clearCareerSetup = useCallback((planId: string) => {
    if (!actorId) return;
    setCareerSetupsByActor((current) => {
      if (current.get(actorId)?.planId !== planId) return current;
      const next = new Map(current);
      next.delete(actorId);
      return next;
    });
  }, [actorId]);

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

  const value = useMemo(() => ({ state: visibleState, careerSetup: visibleCareerSetup, pendingCareerCreate, load, edit, receiveRemote, newGeneration, start, setPendingCreate, setPendingCareerCreate, acknowledge, setMessage, reject, replace, setCareerSetup, clearCareerSetup }), [visibleState, visibleCareerSetup, pendingCareerCreate, load, edit, receiveRemote, newGeneration, start, setPendingCreate, setPendingCareerCreate, acknowledge, setMessage, reject, replace, setCareerSetup, clearCareerSetup]);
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
