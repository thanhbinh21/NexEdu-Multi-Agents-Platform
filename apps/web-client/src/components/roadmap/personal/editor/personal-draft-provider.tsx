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
  restorePersonalPendingCreate,
  startPersonalCommand,
  setPendingPersonalCreate,
  type PersonalPendingCreateCache,
  type PersonalPendingCommand,
  type PersonalDraftState,
} from './personal-draft-state';
import type { PersonalRoadmapView } from '@lms/types';
import { careerCreateStorageKey, parseCareerCreateRecovery, serializeCareerCreateRecovery, type PersonalCareerCreateRecovery } from '../intelligence/personal-career-draft';
import type { PersonalRoadmapRefreshNotice } from '../personal-client';

interface PersonalDraftContextValue {
  state: PersonalDraftState;
  pendingCareerCreate: PersonalCareerCreateRecovery | null;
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
  setPendingCareerCreate(recovery: PersonalCareerCreateRecovery | null, commandId?: string): boolean;
}

const Context = createContext<PersonalDraftContextValue | null>(null);

export function PersonalDraftProvider({ children }: { children: ReactNode }) {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  const [pendingCreatesByActor, setPendingCreatesByActor] = useState<PersonalPendingCreateCache>(() => new Map());
  const [careerRecovery, setCareerRecovery] = useState<PersonalCareerCreateRecovery | null>(null);
  const [state, setState] = useState(() => createPersonalDraftState(actorId));
  if (state.actorId !== actorId) {
    setState(restorePersonalPendingCreate(pendingCreatesByActor, state, actorId));
  }
  const visibleState = state.actorId === actorId ? state : createPersonalDraftState(actorId);
  const pendingCareerCreate = actorId && careerRecovery?.actorId === actorId ? careerRecovery : null;

  useEffect(() => {
    if (!actorId) { setCareerRecovery(null); return; }
    let recovery: PersonalCareerCreateRecovery | null = null;
    try {
      const key = careerCreateStorageKey(actorId);
      const raw = window.localStorage.getItem(key);
      recovery = parseCareerCreateRecovery(raw, actorId);
      if (raw && !recovery) window.localStorage.removeItem(key);
    } catch { /* Storage is unavailable; create requests remain blocked until persistence works. */ }
    setCareerRecovery(recovery);
    if (recovery) setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, recovery!.command) : current);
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
    setPendingCreatesByActor((current) => {
      const next = new Map(current);
      rememberPersonalPendingCreate(next, actorId, command);
      return next;
    });
    setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, command) : current);
  }, [actorId]);
  const setPendingCareerCreate = useCallback((recovery: PersonalCareerCreateRecovery | null, commandId?: string): boolean => {
    if (!actorId || recovery && recovery.actorId !== actorId) return false;
    const key = careerCreateStorageKey(actorId);
    if (recovery) {
      const serialized = serializeCareerCreateRecovery(actorId, recovery.command);
      if (!serialized) return false;
      try { window.localStorage.setItem(key, serialized); } catch { return false; }
      setCareerRecovery(recovery);
      setState((current) => current.actorId === actorId ? setPendingPersonalCreate(current, recovery.command) : current);
      return true;
    }
    let storedCommandId: string | undefined;
    try {
      const raw = window.localStorage.getItem(key);
      storedCommandId = parseCareerCreateRecovery(raw, actorId)?.command.commandId;
      if (commandId && storedCommandId && storedCommandId !== commandId) return false;
      window.localStorage.removeItem(key);
    } catch { /* Ack is authoritative; a later reload may replay the idempotent command. */ }
    const expectedId = commandId ?? storedCommandId;
    setCareerRecovery((current) => current?.actorId === actorId && (!expectedId || current.command.commandId === expectedId) ? null : current);
    setState((current) => current.actorId === actorId && current.pendingCreate?.commandId === expectedId
      ? setPendingPersonalCreate(current, null) : current);
    return true;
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
      const kind = value.kind as PersonalRoadmapRefreshNotice['kind'];
      // A hint only; private content never crosses tabs.
      window.dispatchEvent(new CustomEvent<PersonalRoadmapRefreshNotice>('personal-roadmap-refresh-hint', { detail: { planId: value.planId, kind } }));
    };
    channel.addEventListener('message', onMessage);
    return () => { channel.removeEventListener('message', onMessage); channel.close(); };
  }, [actorId]);

  const value = useMemo(() => ({ state: visibleState, pendingCareerCreate, load, edit, receiveRemote, newGeneration, start, setPendingCreate, setPendingCareerCreate, acknowledge, setMessage, reject, replace }), [visibleState, pendingCareerCreate, load, edit, receiveRemote, newGeneration, start, setPendingCreate, setPendingCareerCreate, acknowledge, setMessage, reject, replace]);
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
