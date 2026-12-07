'use client';

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import {
  researchDelegationListV1Schema,
  researchDelegationViewV1Schema,
  researchListViewV1Schema,
  researchViewV1Schema,
  type AcceptResearchDelegationV1,
  type DeclineResearchDelegationV1,
  type ResearchDelegationViewV1,
  type ResearchViewV1,
} from '@lms/types';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import {
  emitResearchTaskUpdate,
  isActiveResearchStatus,
  RESEARCH_TASK_UPDATED_EVENT,
} from './research-background-bus';

const ACTIVE_VISIBLE_POLL_MS = 2_000;
const HIDDEN_POLL_MS = 30_000;
const ERROR_BACKOFF_MS = [5_000, 10_000, 30_000] as const;

export function isEligibleResearchActorRole(role?: string | null): boolean {
  const normalized = (role ?? '').trim().toUpperCase();
  return ['STUDENT', 'LEARNER', 'CREATOR', 'INSTRUCTOR', 'ADMIN'].includes(normalized);
}

export function isResearchSuppressedRoute(pathname: string | null): boolean {
  return Boolean(pathname && (pathname === '/admin' || pathname.startsWith('/admin/')));
}

export function mergeTaskMonotonic(
  current: ResearchViewV1 | undefined,
  incoming: ResearchViewV1,
): ResearchViewV1 {
  if (!current) return incoming;
  if (incoming.revision > current.revision) return incoming;
  if (incoming.revision < current.revision) return current;
  // Equal revision: prefer newer handoffRevision or richer result/progress payload
  const currentHandoffRev = current.handoffRevision ?? 0;
  const incomingHandoffRev = incoming.handoffRevision ?? 0;
  if (incomingHandoffRev > currentHandoffRev) return incoming;
  if (incomingHandoffRev < currentHandoffRev) return current;
  if (!current.result && incoming.result) return incoming;
  return incoming.updatedAt >= current.updatedAt ? incoming : current;
}

export function mergeDelegationMonotonic(
  current: ResearchDelegationViewV1 | undefined,
  incoming: ResearchDelegationViewV1,
): ResearchDelegationViewV1 {
  if (!current) return incoming;
  const delegation = incoming.revision >= current.revision ? incoming : current;
  const currentTask = current.taskSummary;
  const incomingTask = incoming.taskSummary;
  const taskSummary = !currentTask ? incomingTask
    : !incomingTask ? currentTask
      : incomingTask.revision > currentTask.revision ? incomingTask
        : incomingTask.revision < currentTask.revision ? currentTask
          : incomingTask.updatedAt >= currentTask.updatedAt ? incomingTask : currentTask;
  if (!current.payloadExpired && !incoming.payloadExpired) return { ...delegation, taskSummary };
  return {
    ...delegation,
    brief: null,
    consentPreview: null,
    payloadExpired: true,
    taskSummary: taskSummary ? {
      ...taskSummary,
      displayTitle: 'Nghiên cứu công nghệ',
      reportAvailable: false,
    } : null,
  };
}

export function pruneExpiredDelegationTasks(
  tasks: Map<string, ResearchViewV1>,
  delegations: readonly ResearchDelegationViewV1[],
): { tasks: Map<string, ResearchViewV1>; taskIds: Set<string> } {
  const taskIds = new Set<string>();
  for (const delegation of delegations) {
    if (!delegation.payloadExpired) continue;
    const taskId = delegation.taskSummary?.id ?? delegation.researchTaskId;
    if (taskId) taskIds.add(taskId);
  }
  if (taskIds.size === 0) return { tasks, taskIds };
  let next: Map<string, ResearchViewV1> | undefined;
  for (const taskId of taskIds) {
    if (!tasks.has(taskId)) continue;
    next ??= new Map(tasks);
    next.delete(taskId);
  }
  return { tasks: next ?? tasks, taskIds };
}

export function shouldPollResearchTask(
  task: Pick<ResearchViewV1, 'status' | 'handoffStatus' | 'payloadExpiresAt'>,
  nowMs = Date.now(),
): boolean {
  if (task.payloadExpiresAt && Date.parse(task.payloadExpiresAt) <= nowMs) return false;
  return (
    isActiveResearchStatus(task.status) ||
    ((task.status === 'COMPLETED' || task.status === 'PARTIAL') && task.handoffStatus === 'PENDING')
  );
}

export function getNextResearchPollDelay(
  tasks: readonly Pick<ResearchViewV1, 'status' | 'handoffStatus' | 'payloadExpiresAt'>[],
  pollDelayMs: number,
  nowMs = Date.now(),
): number | null {
  const pollable = tasks.filter((task) => shouldPollResearchTask(task, nowMs));
  if (pollable.length === 0) return null;

  const nextExpiry = pollable.reduce((nearest, task) => {
    const expiresAt = task.payloadExpiresAt ? Date.parse(task.payloadExpiresAt) : Number.NaN;
    return Number.isFinite(expiresAt) && expiresAt > nowMs ? Math.min(nearest, expiresAt) : nearest;
  }, Number.POSITIVE_INFINITY);

  return Number.isFinite(nextExpiry) ? Math.min(pollDelayMs, nextExpiry - nowMs) : pollDelayMs;
}

export function computeIncomingTaskDiff(
  prevMap: ReadonlyMap<string, ResearchViewV1>,
  incoming: readonly ResearchViewV1[],
  announcedKeys: Set<string>,
): {
  nextMap: Map<string, ResearchViewV1>;
  changed: boolean;
  nextAnnouncement: string | null;
  conversationsToNotify: Set<string>;
} {
  const nextMap = new Map(prevMap);
  const conversationsToNotify = new Set<string>();
  const announcements: string[] = [];
  let changed = false;

  for (const task of incoming) {
    const existing = nextMap.get(task.id);
    const merged = mergeTaskMonotonic(existing, task);
    if (merged !== existing) {
      nextMap.set(task.id, merged);
      changed = true;

      const annKey = `${merged.id}:${merged.revision}:${merged.status}:${merged.handoffStatus ?? ''}`;
      if (!announcedKeys.has(annKey)) {
        const text = buildAnnouncementText(existing, merged);
        if (text) {
          announcedKeys.add(annKey);
          announcements.push(text);
        }
      }

      if (
        merged.conversationId &&
        existing &&
        (existing.handoffStatus !== merged.handoffStatus ||
          (existing.handoffRevision ?? 0) !== (merged.handoffRevision ?? 0) ||
          (isActiveResearchStatus(existing.status) && !isActiveResearchStatus(merged.status)))
      ) {
        conversationsToNotify.add(merged.conversationId);
      }
    }
  }

  return {
    nextMap,
    changed,
    nextAnnouncement: announcements.length > 0 ? announcements.join(' ') : null,
    conversationsToNotify,
  };
}

export function synthesizeTaskFromDelegation(
  delegation: ResearchDelegationViewV1,
  fallbackRequestId: string,
): ResearchViewV1 | null {
  const summary = delegation.taskSummary;
  const taskId = summary?.id ?? delegation.researchTaskId;
  if (!taskId) return null;
  const status = summary?.status ?? 'QUEUED';
  const phase: ResearchViewV1['phase'] =
    status === 'QUEUED' ||
    status === 'PLANNING' ||
    status === 'COLLECTING' ||
    status === 'VERIFYING' ||
    status === 'SYNTHESIZING'
      ? status
      : 'TERMINAL';
  const acceptedAt = summary?.acceptedAt ?? delegation.createdAt;
  const updatedAt = summary?.updatedAt ?? acceptedAt;
  const candidate: ResearchViewV1 = {
    id: taskId,
    requestId: fallbackRequestId,
    conversationId: summary?.conversationId ?? delegation.conversationId,
    status,
    phase,
    revision: summary?.revision ?? 1,
    workflowEpoch: summary?.workflowEpoch ?? 1,
    handoffStatus: summary?.deliveryState ?? 'PENDING',
    handoffRevision: 0,
    goal: delegation.brief?.goal ?? summary?.displayTitle ?? 'Nghiên cứu công nghệ',
    language: delegation.brief?.language ?? 'vi',
    canCancel: summary?.canCancel ?? isActiveResearchStatus(status),
    stale: false,
    ...(summary?.executionState ? { executionState: summary.executionState } : {}),
    limitations: [],
    result: null,
    handoff: null,
    delegationId: summary?.delegationId ?? delegation.id,
    originTurnId: summary?.originTurnId ?? delegation.originTurnId,
    ...(summary?.displayTitle ? { displayTitle: summary.displayTitle } : {}),
    ...(summary?.displayState ? { displayState: summary.displayState } : {}),
    payloadExpiresAt: summary?.payloadExpiresAt ?? delegation.payloadExpiresAt,
    reportAvailable: summary?.reportAvailable ?? false,
    acceptedAt,
    updatedAt,
    deadlineAt: delegation.expiresAt,
  };
  const parsed = researchViewV1Schema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export interface DelegationLoadState {
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

const DEFAULT_DELEGATION_LOAD_STATE: DelegationLoadState = Object.freeze({
  loading: false,
  loaded: false,
  error: null,
});

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

function buildAnnouncementText(prev: ResearchViewV1 | undefined, next: ResearchViewV1): string | null {
  if (!prev) return null;
  const title = (next.goal || 'Yêu cầu nghiên cứu').slice(0, 72);
  if (prev.status !== next.status) {
    if (next.status === 'COMPLETED') {
      return next.handoffStatus === 'JOINED'
        ? `Báo cáo nghiên cứu "${title}" đã được gửi vào hội thoại.`
        : `Nghiên cứu "${title}" đã hoàn tất.`;
    }
    if (next.status === 'PARTIAL') {
      return `Nghiên cứu "${title}" đã có kết quả một phần.`;
    }
    if (next.status === 'CANCELLED') {
      return `Nghiên cứu "${title}" đã dừng.`;
    }
    if (next.status === 'EXPIRED') {
      return `Nghiên cứu "${title}" đã hết thời gian xử lý.`;
    }
    if (next.status === 'FAILED') {
      return `Nghiên cứu "${title}" chưa thể hoàn tất.`;
    }
    if (next.status === 'PLANNING' && prev.status === 'QUEUED') {
      return `Nghiên cứu "${title}" đã bắt đầu xử lý.`;
    }
  }
  if (prev.handoffStatus !== 'JOINED' && next.handoffStatus === 'JOINED') {
    return `Kết quả nghiên cứu "${title}" đã sẵn sàng trong hội thoại.`;
  }
  if (prev.executionState !== 'WAIT_CAPACITY' && next.executionState === 'WAIT_CAPACITY') {
    return `Nghiên cứu "${title}" đang chờ đến lượt xử lý.`;
  }
  return null;
}

export interface AcceptDelegationResult {
  ok: boolean;
  delegation?: ResearchDelegationViewV1;
  task?: ResearchViewV1;
  error?: string;
  code?: number;
}

export interface DeclineDelegationResult {
  ok: boolean;
  delegation?: ResearchDelegationViewV1;
  error?: string;
  code?: number;
}

export interface CancelResearchTaskResult {
  ok: boolean;
  task?: ResearchViewV1;
  error?: string;
  code?: number;
}

export interface ResearchActivityContextValue {
  actorId: string | null;
  tasks: ResearchViewV1[];
  activeTasks: ResearchViewV1[];
  recentTasks: ResearchViewV1[];
  loading: boolean;
  error: string | null;
  getTask: (taskId: string) => ResearchViewV1 | undefined;
  getTasksForConversation: (conversationId: string) => ResearchViewV1[];
  getActiveCountForConversation: (conversationId: string) => number;
  getDelegationsForConversation: (conversationId: string) => ResearchDelegationViewV1[];
  getDelegationById: (conversationId: string, delegationId: string) => ResearchDelegationViewV1 | undefined;
  getDelegationLoadState: (conversationId: string) => DelegationLoadState;
  upsertTasks: (incoming: readonly ResearchViewV1[]) => void;
  upsertDelegations: (conversationId: string, incoming: readonly ResearchDelegationViewV1[]) => void;
  refreshNow: (options?: { scope?: 'active' | 'all' }) => Promise<void>;
  refreshTaskDetail: (taskId: string, conversationId?: string | null) => Promise<ResearchViewV1 | null>;
  loadConversationDelegations: (conversationId: string) => Promise<ResearchDelegationViewV1[]>;
  acceptDelegation: (
    conversationId: string,
    delegation: ResearchDelegationViewV1,
    requestId?: string,
  ) => Promise<AcceptDelegationResult>;
  declineDelegation: (
    conversationId: string,
    delegation: ResearchDelegationViewV1,
    requestId?: string,
  ) => Promise<DeclineDelegationResult>;
  cancelTask: (taskId: string, conversationId?: string | null) => Promise<CancelResearchTaskResult>;
  registerConversationRefreshListener: (conversationId: string, listener: () => void) => () => void;
}

const NOOP_CONTEXT: ResearchActivityContextValue = {
  actorId: null,
  tasks: [],
  activeTasks: [],
  recentTasks: [],
  loading: false,
  error: null,
  getTask: () => undefined,
  getTasksForConversation: () => [],
  getActiveCountForConversation: () => 0,
  getDelegationsForConversation: () => [],
  getDelegationById: () => undefined,
  getDelegationLoadState: () => DEFAULT_DELEGATION_LOAD_STATE,
  upsertTasks: () => undefined,
  upsertDelegations: () => undefined,
  refreshNow: async () => undefined,
  refreshTaskDetail: async () => null,
  loadConversationDelegations: async () => [],
  acceptDelegation: async () => ({ ok: false, error: 'Chưa sẵn sàng.' }),
  declineDelegation: async () => ({ ok: false, error: 'Chưa sẵn sàng.' }),
  cancelTask: async () => ({ ok: false, error: 'Chưa sẵn sàng.' }),
  registerConversationRefreshListener: () => () => undefined,
};

export const ResearchActivityContext = createContext<ResearchActivityContextValue>(NOOP_CONTEXT);

export function ResearchActivityProvider({
  children,
  overrideActorId,
}: {
  children: ReactNode;
  /** Optional test/harness override; production reads hydrated Redux auth state. */
  overrideActorId?: string | null;
}) {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const authUser = useAppSelector((state) => state.auth.user);
  const suppressedRoute = isResearchSuppressedRoute(pathname);

  const actorId = overrideActorId !== undefined
    ? overrideActorId
    : hydrated && !suppressedRoute && authUser?.id && isEligibleResearchActorRole(authUser.role)
      ? authUser.id
      : null;

  return (
    <ResearchActivityCacheProvider key={actorId ?? ''} actorId={actorId}>
      {children}
    </ResearchActivityCacheProvider>
  );
}

function ResearchActivityCacheProvider({
  children,
  actorId,
}: {
  children: ReactNode;
  actorId: string | null;
}) {
  // Actor-scoped caches; reset atomically on actor change / logout
  const [tasksMap, setTasksMap] = useState<Map<string, ResearchViewV1>>(() => new Map());
  const [delegationsByConv, setDelegationsByConv] = useState<Map<string, Map<string, ResearchDelegationViewV1>>>(
    () => new Map(),
  );
  const [delegationLoadByConv, setDelegationLoadByConv] = useState<Map<string, DelegationLoadState>>(
    () => new Map(),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const actorEpochRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const announcedKeysRef = useRef<Set<string>>(new Set());
  const tasksMapRef = useRef(tasksMap);
  const expiredDelegationTaskIdsRef = useRef(new Set<string>());
  const convListenersRef = useRef<Map<string, Set<() => void>>>(new Map());

  useEffect(() => {
    tasksMapRef.current = tasksMap;
  }, [tasksMap]);

  const notifyConversationListeners = useCallback((conversationId: string | null | undefined) => {
    if (!conversationId) return;
    const listeners = convListenersRef.current.get(conversationId);
    if (!listeners) return;
    for (const cb of listeners) {
      try {
        cb();
      } catch {
        // Listener errors must never disrupt provider polling
      }
    }
  }, []);

  const registerConversationRefreshListener = useCallback(
    (conversationId: string, listener: () => void) => {
      if (!conversationId) return () => undefined;
      let set = convListenersRef.current.get(conversationId);
      if (!set) {
        set = new Set();
        convListenersRef.current.set(conversationId, set);
      }
      set.add(listener);
      return () => {
        const current = convListenersRef.current.get(conversationId);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) convListenersRef.current.delete(conversationId);
      };
    },
    [],
  );

  const applyIncomingTasks = useCallback(
    (incoming: readonly ResearchViewV1[], expectedEpoch: number) => {
      if (expectedEpoch !== actorEpochRef.current) return;
      const retained = incoming.filter((task) => !expiredDelegationTaskIdsRef.current.has(task.id));
      if (retained.length === 0) return;

      const diff = computeIncomingTaskDiff(tasksMapRef.current, retained, announcedKeysRef.current);

      if (diff.changed) {
        tasksMapRef.current = diff.nextMap;
        setTasksMap((prev) => {
          let changed = false;
          const next = new Map(prev);
          for (const task of retained) {
            const existing = next.get(task.id);
            const merged = mergeTaskMonotonic(existing, task);
            if (merged !== existing) {
              next.set(task.id, merged);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }

      if (diff.nextAnnouncement) {
        setAnnouncement(diff.nextAnnouncement);
      }
      for (const convId of diff.conversationsToNotify) {
        notifyConversationListeners(convId);
      }
    },
    [notifyConversationListeners],
  );

  const upsertTasks = useCallback(
    (incoming: readonly ResearchViewV1[]) => {
      applyIncomingTasks(incoming, actorEpochRef.current);
    },
    [applyIncomingTasks],
  );

  const upsertDelegations = useCallback(
    (conversationId: string, incoming: readonly ResearchDelegationViewV1[]) => {
      if (!conversationId || incoming.length === 0) return;
      const scoped = incoming.filter((delegation) => delegation.conversationId === conversationId);
      const pruned = pruneExpiredDelegationTasks(tasksMapRef.current, scoped);
      if (pruned.taskIds.size > 0) {
        for (const taskId of pruned.taskIds) expiredDelegationTaskIdsRef.current.add(taskId);
      }
      if (pruned.tasks !== tasksMapRef.current) {
        tasksMapRef.current = pruned.tasks;
        setTasksMap((prev) => {
          const next = new Map(prev);
          for (const taskId of pruned.taskIds) next.delete(taskId);
          return next.size === prev.size ? prev : next;
        });
      }
      if (scoped.length === 0) return;
      setDelegationsByConv((prev) => {
        const nextOuter = new Map(prev);
        const existingInner = nextOuter.get(conversationId) ?? new Map<string, ResearchDelegationViewV1>();
        const nextInner = new Map(existingInner);
        let changed = false;
        for (const del of scoped) {
          const merged = mergeDelegationMonotonic(existingInner.get(del.id), del);
          if (merged !== existingInner.get(del.id)) {
            nextInner.set(del.id, merged);
            changed = true;
          }
        }
        if (!changed) return prev;
        nextOuter.set(conversationId, nextInner);
        return nextOuter;
      });
    },
    [],
  );

  const refreshNow = useCallback(
    async (options?: { scope?: 'active' | 'all' }) => {
      if (!actorId) return;
      const epoch = actorEpochRef.current;
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      const scope = options?.scope ?? 'all';
      const url = scope === 'active'
        ? '/api/learning-research/tasks?scope=active'
        : '/api/learning-research/tasks';

      try {
        setLoading(true);
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'x-expected-user-id': actorId },
          signal: controller.signal,
        });
        if (epoch !== actorEpochRef.current || controller.signal.aborted) return;

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          consecutiveErrorsRef.current = Math.min(consecutiveErrorsRef.current + 1, ERROR_BACKOFF_MS.length);
          setError(
            typeof json?.message === 'string'
              ? json.message
              : 'Không thể cập nhật trạng thái nghiên cứu lúc này.',
          );
          return;
        }

        const parsed = researchListViewV1Schema.safeParse(json.data);
        if (!parsed.success) {
          consecutiveErrorsRef.current = Math.min(consecutiveErrorsRef.current + 1, ERROR_BACKOFF_MS.length);
          return;
        }

        consecutiveErrorsRef.current = 0;
        setError(null);
        applyIncomingTasks(parsed.data.items, epoch);
      } catch {
        if (epoch !== actorEpochRef.current || controller.signal.aborted) return;
        consecutiveErrorsRef.current = Math.min(consecutiveErrorsRef.current + 1, ERROR_BACKOFF_MS.length);
        setError('Kết nối tạm gián đoạn. Hệ thống sẽ tự động thử lại.');
      } finally {
        if (epoch === actorEpochRef.current) {
          setLoading(false);
        }
      }
    },
    [actorId, applyIncomingTasks],
  );

  const refreshTaskDetail = useCallback(
    async (taskId: string, conversationId?: string | null): Promise<ResearchViewV1 | null> => {
      if (!actorId || !taskId) return null;
      const epoch = actorEpochRef.current;
      const url = conversationId
        ? `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/research/${encodeURIComponent(taskId)}`
        : `/api/learning-research/tasks/${encodeURIComponent(taskId)}`;
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'x-expected-user-id': actorId },
        });
        if (epoch !== actorEpochRef.current) return null;
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) return null;
        const parsed = researchViewV1Schema.safeParse(json.data);
        if (!parsed.success) return null;
        applyIncomingTasks([parsed.data], epoch);
        return parsed.data;
      } catch {
        return null;
      }
    },
    [actorId, applyIncomingTasks],
  );

  const setConversationDelegationLoadState = useCallback(
    (conversationId: string, updater: (prev: DelegationLoadState) => DelegationLoadState) => {
      setDelegationLoadByConv((prev) => {
        const current = prev.get(conversationId) ?? DEFAULT_DELEGATION_LOAD_STATE;
        const nextState = updater(current);
        if (
          current.loading === nextState.loading &&
          current.loaded === nextState.loaded &&
          current.error === nextState.error
        ) {
          return prev;
        }
        const next = new Map(prev);
        next.set(conversationId, nextState);
        return next;
      });
    },
    [],
  );

  const loadConversationDelegations = useCallback(
    async (conversationId: string): Promise<ResearchDelegationViewV1[]> => {
      if (!actorId || !conversationId) return [];
      const epoch = actorEpochRef.current;
      setConversationDelegationLoadState(conversationId, (prev) => ({
        loading: true,
        loaded: prev.loaded,
        error: null,
      }));
      try {
        const res = await fetch(
          `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/delegations`,
          {
            cache: 'no-store',
            headers: { 'x-expected-user-id': actorId },
          },
        );
        if (epoch !== actorEpochRef.current) return [];
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          const message =
            typeof json?.message === 'string' && json.message.trim().length > 0
              ? json.message
              : 'Không thể tải thông tin đề xuất nghiên cứu. Vui lòng thử lại.';
          setConversationDelegationLoadState(conversationId, (prev) => ({
            loading: false,
            loaded: prev.loaded,
            error: message,
          }));
          return [];
        }
        const parsed = researchDelegationListV1Schema.safeParse(json.data);
        if (!parsed.success) {
          setConversationDelegationLoadState(conversationId, (prev) => ({
            loading: false,
            loaded: prev.loaded,
            error: 'Không thể tải thông tin đề xuất nghiên cứu. Vui lòng thử lại.',
          }));
          return [];
        }
        if (epoch !== actorEpochRef.current) return [];
        upsertDelegations(conversationId, parsed.data.items);
        setConversationDelegationLoadState(conversationId, () => ({
          loading: false,
          loaded: true,
          error: null,
        }));
        return parsed.data.items;
      } catch {
        if (epoch !== actorEpochRef.current) return [];
        setConversationDelegationLoadState(conversationId, (prev) => ({
          loading: false,
          loaded: prev.loaded,
          error: 'Kết nối gián đoạn khi tải đề xuất nghiên cứu. Vui lòng thử lại.',
        }));
        return [];
      }
    },
    [actorId, setConversationDelegationLoadState, upsertDelegations],
  );

  const acceptDelegation = useCallback(
    async (
      conversationId: string,
      delegation: ResearchDelegationViewV1,
      explicitRequestId?: string,
    ): Promise<AcceptDelegationResult> => {
      if (!actorId) {
        return { ok: false, error: 'Vui lòng đăng nhập lại để tiếp tục.', code: 401 };
      }
      if (!delegation.consentPreview) {
        return { ok: false, error: 'Không có thông tin đồng ý hợp lệ cho đề xuất này.', code: 400 };
      }
      const epoch = actorEpochRef.current;
      const body: AcceptResearchDelegationV1 = {
        version: 1,
        requestId: explicitRequestId ?? generateRequestId(),
        expectedRevision: delegation.revision,
        proposalHash: delegation.proposalHash,
        consent: {
          accepted: true,
          purpose: 'research-text',
          profileVersion: delegation.consentPreview.profileVersion,
          termsVersion: delegation.consentPreview.termsVersion,
          packetHash: delegation.packetHash,
        },
      };
      try {
        const res = await fetch(
          `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/delegations/${encodeURIComponent(delegation.id)}/accept`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-expected-user-id': actorId,
            },
            body: JSON.stringify(body),
          },
        );
        if (epoch !== actorEpochRef.current) {
          return { ok: false, error: 'Phiên làm việc đã thay đổi.' };
        }
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          return {
            ok: false,
            code: res.status,
            error:
              typeof json?.message === 'string'
                ? json.message
                : 'Không thể bắt đầu nghiên cứu lúc này. Vui lòng thử lại.',
          };
        }
        const data = json.data as Record<string, unknown> | null;
        const parsedDel = researchDelegationViewV1Schema.safeParse(data?.delegation ?? json.data);
        const parsedTask = researchViewV1Schema.safeParse(data?.task ?? data?.researchTask);
        if (parsedDel.success) {
          upsertDelegations(conversationId, [parsedDel.data]);
        }
        const resolvedTask = parsedTask.success
          ? parsedTask.data
          : parsedDel.success
            ? synthesizeTaskFromDelegation(parsedDel.data, body.requestId)
            : null;
        if (resolvedTask) {
          applyIncomingTasks([resolvedTask], epoch);
          emitResearchTaskUpdate({
            taskId: resolvedTask.id,
            status: resolvedTask.status,
            actorId,
          });
        }
        if (!parsedTask.success) {
          void refreshNow({ scope: 'all' });
        }
        return {
          ok: true,
          code: res.status,
          delegation: parsedDel.success ? parsedDel.data : undefined,
          task: resolvedTask ?? undefined,
        };
      } catch {
        return {
          ok: false,
          error: 'Kết nối gián đoạn khi gửi yêu cầu. Vui lòng kiểm tra trạng thái trước khi thử lại.',
        };
      }
    },
    [actorId, applyIncomingTasks, refreshNow, upsertDelegations],
  );

  const declineDelegation = useCallback(
    async (
      conversationId: string,
      delegation: ResearchDelegationViewV1,
      explicitRequestId?: string,
    ): Promise<DeclineDelegationResult> => {
      if (!actorId) {
        return { ok: false, error: 'Vui lòng đăng nhập lại để tiếp tục.', code: 401 };
      }
      const epoch = actorEpochRef.current;
      const body: DeclineResearchDelegationV1 = {
        requestId: explicitRequestId ?? generateRequestId(),
        expectedRevision: delegation.revision,
        proposalHash: delegation.proposalHash,
      };
      try {
        const res = await fetch(
          `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/delegations/${encodeURIComponent(delegation.id)}/decline`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-expected-user-id': actorId,
            },
            body: JSON.stringify(body),
          },
        );
        if (epoch !== actorEpochRef.current) {
          return { ok: false, error: 'Phiên làm việc đã thay đổi.' };
        }
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          return {
            ok: false,
            code: res.status,
            error:
              typeof json?.message === 'string'
                ? json.message
                : 'Không thể cập nhật trạng thái đề xuất. Vui lòng thử lại.',
          };
        }
        const parsedDel = researchDelegationViewV1Schema.safeParse(json.data);
        if (parsedDel.success) {
          upsertDelegations(conversationId, [parsedDel.data]);
        }
        return {
          ok: true,
          code: res.status,
          delegation: parsedDel.success ? parsedDel.data : undefined,
        };
      } catch {
        return { ok: false, error: 'Kết nối gián đoạn khi gửi yêu cầu.' };
      }
    },
    [actorId, upsertDelegations],
  );

  const cancelTask = useCallback(
    async (taskId: string, conversationId?: string | null): Promise<CancelResearchTaskResult> => {
      if (!actorId || !taskId) {
        return { ok: false, error: 'Không xác định được tác vụ nghiên cứu cần dừng.', code: 400 };
      }
      const epoch = actorEpochRef.current;
      const url = conversationId
        ? `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/research/${encodeURIComponent(taskId)}/cancel`
        : `/api/learning-research/tasks/${encodeURIComponent(taskId)}/cancel`;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-expected-user-id': actorId,
          },
          body: JSON.stringify({}),
        });
        if (epoch !== actorEpochRef.current) {
          return { ok: false, error: 'Phiên làm việc đã thay đổi.' };
        }
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          return {
            ok: false,
            code: res.status,
            error:
              typeof json?.message === 'string'
                ? json.message
                : 'Không thể dừng tác vụ nghiên cứu lúc này. Vui lòng thử lại.',
          };
        }
        const parsed = researchViewV1Schema.safeParse(json.data);
        if (parsed.success) {
          applyIncomingTasks([parsed.data], epoch);
          emitResearchTaskUpdate({
            taskId: parsed.data.id,
            status: parsed.data.status,
            actorId,
          });
          return { ok: true, code: res.status, task: parsed.data };
        }
        await refreshNow({ scope: 'all' });
        return { ok: true, code: res.status };
      } catch {
        return {
          ok: false,
          error: 'Kết nối gián đoạn khi yêu cầu dừng tác vụ. Vui lòng tải lại trạng thái.',
        };
      }
    },
    [actorId, applyIncomingTasks, refreshNow],
  );

  // A new actor key mounts fresh caches; invalidate outstanding work when that actor leaves.
  useEffect(() => {
    if (!actorId) return;
    const initialRefresh = setTimeout(() => void refreshNow({ scope: 'all' }), 0);

    return () => {
      clearTimeout(initialRefresh);
      actorEpochRef.current += 1;
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
    };
  }, [actorId, refreshNow]);

  const tasks = useMemo(
    () =>
      [...tasksMap.values()].sort(
        (a, b) => b.acceptedAt.localeCompare(a.acceptedAt) || b.id.localeCompare(a.id),
      ),
    [tasksMap],
  );

  const activeTasks = useMemo(
    () => tasks.filter((task) => isActiveResearchStatus(task.status)),
    [tasks],
  );

  const recentTasks = useMemo(
    () => tasks.filter((task) => !isActiveResearchStatus(task.status)),
    [tasks],
  );

  // Single bounded poll loop across the entire app (§14.3)
  useEffect(() => {
    if (!actorId) return;

    let cancelled = false;
    const clearTimer = () => {
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (cancelled) return;
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const errIdx = consecutiveErrorsRef.current;
      const pollDelay = hidden
        ? HIDDEN_POLL_MS
        : errIdx > 0
          ? ERROR_BACKOFF_MS[Math.min(errIdx - 1, ERROR_BACKOFF_MS.length - 1)]!
          : ACTIVE_VISIBLE_POLL_MS;
      const delay = getNextResearchPollDelay(tasks, pollDelay);
      if (delay === null) return;
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        await refreshNow({ scope: 'all' });
        if (!cancelled) scheduleNext();
      }, delay);
    };

    scheduleNext();

    const onRevalidate = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void refreshNow({ scope: 'all' }).then(() => {
        if (!cancelled) scheduleNext();
      });
    };

    const onTaskHint = (event: Event) => {
      const detail = (event as CustomEvent<{ actorId?: string }>).detail;
      if (detail?.actorId && detail.actorId !== actorId) return;
      onRevalidate();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onRevalidate);
      window.addEventListener('online', onRevalidate);
      window.addEventListener(RESEARCH_TASK_UPDATED_EVENT, onTaskHint);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onRevalidate);
    }

    return () => {
      cancelled = true;
      clearTimer();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onRevalidate);
        window.removeEventListener('online', onRevalidate);
        window.removeEventListener(RESEARCH_TASK_UPDATED_EVENT, onTaskHint);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onRevalidate);
      }
    };
  }, [actorId, refreshNow, tasks]);

  const getTask = useCallback(
    (taskId: string) => tasksMap.get(taskId),
    [tasksMap],
  );

  const getTasksForConversation = useCallback(
    (conversationId: string) =>
      tasks.filter((task) => task.conversationId === conversationId),
    [tasks],
  );

  const getActiveCountForConversation = useCallback(
    (conversationId: string) =>
      activeTasks.filter((task) => task.conversationId === conversationId).length,
    [activeTasks],
  );

  const getDelegationsForConversation = useCallback(
    (conversationId: string) => {
      const map = delegationsByConv.get(conversationId);
      if (!map) return [];
      return [...map.values()].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
      );
    },
    [delegationsByConv],
  );

  const getDelegationById = useCallback(
    (conversationId: string, delegationId: string) =>
      delegationsByConv.get(conversationId)?.get(delegationId),
    [delegationsByConv],
  );

  const getDelegationLoadState = useCallback(
    (conversationId: string) =>
      delegationLoadByConv.get(conversationId) ?? DEFAULT_DELEGATION_LOAD_STATE,
    [delegationLoadByConv],
  );

  const value = useMemo<ResearchActivityContextValue>(
    () => ({
      actorId,
      tasks,
      activeTasks,
      recentTasks,
      loading,
      error,
      getTask,
      getTasksForConversation,
      getActiveCountForConversation,
      getDelegationsForConversation,
      getDelegationById,
      getDelegationLoadState,
      upsertTasks,
      upsertDelegations,
      refreshNow,
      refreshTaskDetail,
      loadConversationDelegations,
      acceptDelegation,
      declineDelegation,
      cancelTask,
      registerConversationRefreshListener,
    }),
    [
      actorId,
      tasks,
      activeTasks,
      recentTasks,
      loading,
      error,
      getTask,
      getTasksForConversation,
      getActiveCountForConversation,
      getDelegationsForConversation,
      getDelegationById,
      getDelegationLoadState,
      upsertTasks,
      upsertDelegations,
      refreshNow,
      refreshTaskDetail,
      loadConversationDelegations,
      acceptDelegation,
      declineDelegation,
      cancelTask,
      registerConversationRefreshListener,
    ],
  );

  return (
    <ResearchActivityContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="research-activity-announcer"
        className="sr-only"
      >
        {announcement}
      </div>
    </ResearchActivityContext.Provider>
  );
}
