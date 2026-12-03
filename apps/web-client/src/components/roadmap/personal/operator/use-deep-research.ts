'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RESEARCH_BOUNDS,
  researchCapabilityViewV1Schema,
  researchListViewV1Schema,
  researchViewV1Schema,
  startResearchInputV1Schema,
  type ProjectConstraintsV1,
  type ResearchCapabilityViewV1,
  type ResearchCustomFieldV1,
  type ResearchModeV1,
  type ResearchViewV1,
  type StartResearchInputV1,
} from '@lms/types';
import { newPersonalCommandId } from '../personal-client';
import { emitResearchTaskUpdate } from '@/components/research/research-background-bus';
import { useResearchActivity } from '@/components/research/use-research-activity';

const TERMINAL_STATUSES = new Set(['COMPLETED', 'PARTIAL', 'CANCELLED', 'EXPIRED', 'FAILED']);

export function mergeResearchHistory(previous: readonly ResearchViewV1[], incoming: readonly ResearchViewV1[]): ResearchViewV1[] {
  const rows = new Map(previous.map((task) => [task.id, task]));
  for (const task of incoming) {
    const current = rows.get(task.id);
    if (!current || task.revision >= current.revision) rows.set(task.id, task);
  }
  return [...rows.values()].sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt) || b.id.localeCompare(a.id));
}

export type StartDeepResearchParams = {
  goal: string;
  additionalContext?: string;
  seeds: string[];
  language: 'vi' | 'en';
  researchMode?: ResearchModeV1;
  constraints?: ProjectConstraintsV1;
  versionConstraint?: string;
  consentAccepted: boolean;
  backupConsentAccepted?: boolean;
};

export function sanitizeConstraints(constraints?: ProjectConstraintsV1): ProjectConstraintsV1 | undefined {
  if (!constraints) return undefined;
  const cleaned: ProjectConstraintsV1 = {};

  const assignTrimmed = (key: 'appType' | 'teamSize' | 'timeline' | 'budget' | 'scaleOrCompliance') => {
    const val = constraints[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      cleaned[key] = val.trim();
    }
  };

  assignTrimmed('appType');
  assignTrimmed('teamSize');
  if (constraints.skillLevel) {
    cleaned.skillLevel = constraints.skillLevel;
  }
  assignTrimmed('timeline');
  assignTrimmed('budget');
  assignTrimmed('scaleOrCompliance');

  if (Array.isArray(constraints.customFields)) {
    const validFields: ResearchCustomFieldV1[] = [];
    for (const field of constraints.customFields) {
      const label = typeof field?.label === 'string' ? field.label.trim() : '';
      const value = typeof field?.value === 'string' ? field.value.trim() : '';
      if (label.length > 0 && value.length > 0) {
        validFields.push({
          label: label.slice(0, RESEARCH_BOUNDS.maxCustomFieldLabelLength),
          value: value.slice(0, RESEARCH_BOUNDS.maxCustomFieldValueLength),
        });
      }
      if (validFields.length >= RESEARCH_BOUNDS.maxCustomFields) break;
    }
    if (validFields.length > 0) {
      cleaned.customFields = validFields;
    }
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function isResearchStartEligible(capabilities: ResearchCapabilityViewV1 | null): boolean {
  if (!capabilities) return false;
  if (capabilities.availabilityState === 'BLOCKED' || capabilities.availabilityState === 'CHECK_FAILED') {
    return false;
  }
  if (capabilities.availabilityState === 'READY' || capabilities.availabilityState === 'WAIT_CAPACITY') {
    return true;
  }
  return Boolean(capabilities.primary.available || capabilities.backup?.available);
}

export function buildStartResearchPayload({
  requestId,
  capabilities,
  params,
}: {
  requestId: string;
  capabilities: ResearchCapabilityViewV1 | null;
  params: StartDeepResearchParams;
}): { ok: true; payload: StartResearchInputV1 } | { ok: false; error: string } {
  if (!capabilities || !isResearchStartEligible(capabilities)) {
    return {
      ok: false,
      error: 'Tính năng nghiên cứu công nghệ hiện chưa sẵn sàng hoặc chưa tải được cấu hình cho phép. Vui lòng thử lại.',
    };
  }
  if (!params.consentAccepted) {
    return {
      ok: false,
      error: 'Vui lòng xác nhận đồng ý trước khi bắt đầu nghiên cứu công nghệ.',
    };
  }

  const cleanedConstraints = sanitizeConstraints(params.constraints);
  const cleanedSeeds = params.seeds
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, RESEARCH_BOUNDS.maxSeeds);

  const groqRoute = capabilities.routes?.find((route) => route.provider === 'groq'
    && route.profileVersion !== capabilities.primary.profileVersion);
  const backupTermsVersion = capabilities.backup.termsVersion ?? groqRoute?.termsVersion ?? null;
  const backupProfileVersion = capabilities.backup.profileVersion ?? groqRoute?.profileVersion ?? null;
  const includeBackupConsent =
    params.backupConsentAccepted === true &&
    Boolean(capabilities.backup.available || groqRoute) &&
    Boolean(backupProfileVersion) &&
    Boolean(backupTermsVersion);

  const candidate: StartResearchInputV1 = {
    requestId,
    goal: params.goal.trim(),
    ...(params.additionalContext?.trim() ? { additionalContext: params.additionalContext.trim() } : {}),
    seeds: cleanedSeeds,
    language: params.language,
    ...(params.researchMode ? { researchMode: params.researchMode } : {}),
    ...(cleanedConstraints ? { constraints: cleanedConstraints } : {}),
    ...(params.versionConstraint?.trim() ? { versionConstraint: params.versionConstraint.trim() } : {}),
    consent: {
      termsVersion: capabilities.primary.termsVersion,
      profileVersion: capabilities.primary.profileVersion,
      accepted: true,
    },
    ...(includeBackupConsent && backupTermsVersion && backupProfileVersion
      ? {
          backupConsent: {
            termsVersion: backupTermsVersion,
            profileVersion: backupProfileVersion,
            accepted: true,
          },
        }
      : {}),
  };

  const parsed = startResearchInputV1Schema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Thông tin cấu hình nghiên cứu công nghệ chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.',
    };
  }

  return { ok: true, payload: parsed.data };
}

export async function reconcileResearchAdmissionByRequestId({
  listUrl,
  requestId,
  actorId,
  fetchImpl = fetch,
}: {
  listUrl: string;
  requestId: string;
  actorId?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<ResearchViewV1 | null> {
  try {
    const res = await fetchImpl(listUrl, {
      cache: 'no-store',
      headers: actorId ? { 'x-expected-user-id': actorId } : {},
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) return null;
    const listParsed = researchListViewV1Schema.safeParse(json.data);
    if (!listParsed.success) return null;
    return listParsed.data.items.find((item) => item.requestId === requestId) ?? null;
  } catch {
    return null;
  }
}

export function useDeepResearch({
  enabled = true,
  mode = 'conversation',
  conversationId,
  actorId = null,
  initialTaskId = null,
  ensureConversation,
  onTerminalOrJoined,
}: {
  enabled?: boolean;
  mode?: 'conversation' | 'standalone';
  conversationId: string | null;
  actorId?: string | null;
  initialTaskId?: string | null;
  ensureConversation?: () => Promise<string | null>;
  onTerminalOrJoined?: () => void | Promise<unknown>;
}) {
  const isStandalone = mode === 'standalone';
  const researchActivity = useResearchActivity();
  const sharedProviderActive = Boolean(actorId && researchActivity.actorId === actorId);
  const [rawTasks, setRawTasks] = useState<ResearchViewV1[]>([]);
  const pendingAdmissionRef = useRef<{ signature: string; requestId: string } | null>(null);
  const [selectedState, setSelectedState] = useState<{ scopeKey: string; taskId: string | null }>({
    scopeKey: isStandalone ? '__standalone__' : (conversationId ?? ''),
    taskId: initialTaskId,
  });
  const [capabilities, setCapabilities] = useState<ResearchCapabilityViewV1 | null>(null);
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(true);
  const [capabilitiesError, setCapabilitiesError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const listScope = useRef(0);
  const loadedBeyondFirstPage = useRef(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollDelayRef = useRef(2_000);
  const lastTerminalNotifiedRef = useRef<string | null>(null);
  const onTerminalOrJoinedRef = useRef(onTerminalOrJoined);

  useEffect(() => {
    onTerminalOrJoinedRef.current = onTerminalOrJoined;
  }, [onTerminalOrJoined]);

  const scopeKey = isStandalone ? '__standalone__' : (conversationId ?? '');
  const tasks = useMemo(() => {
    if (!isStandalone && !conversationId) return [];
    if (!sharedProviderActive) return rawTasks;
    const sharedScoped = isStandalone
      ? researchActivity.tasks
      : researchActivity.tasks.filter((task) => task.conversationId === conversationId);
    return mergeResearchHistory(rawTasks, sharedScoped);
  }, [conversationId, isStandalone, rawTasks, researchActivity.tasks, sharedProviderActive]);
  const selectedTaskId =
    selectedState.scopeKey === scopeKey ? selectedState.taskId : null;
  const setSelectedTaskId = useCallback(
    (taskId: string | null) => {
      setSelectedState({ scopeKey, taskId });
    },
    [scopeKey],
  );

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchCapabilitiesData = useCallback(async () => {
    if (!enabled) {
      setCapabilities(null);
      setCapabilitiesError(null);
      setCapabilitiesLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/learning-companion/research/capabilities', {
        cache: 'no-store', headers: actorId ? { 'x-expected-user-id': actorId } : {},
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setCapabilities(null);
        setCapabilitiesError(
          typeof json?.message === 'string'
            ? json.message
            : 'Không thể tải cấu hình nghiên cứu công nghệ. Vui lòng thử lại.',
        );
        return;
      }
      const parsed = researchCapabilityViewV1Schema.safeParse(json.data);
      if (!parsed.success) {
        setCapabilities(null);
        setCapabilitiesError('Cấu hình nghiên cứu công nghệ tạm thời không khả dụng. Vui lòng thử lại.');
        return;
      }
      setCapabilities(parsed.data);
      setCapabilitiesError(null);
    } catch {
      setCapabilities(null);
      setCapabilitiesError('Không thể kết nối để tải cấu hình nghiên cứu công nghệ.');
    } finally {
      setCapabilitiesLoading(false);
    }
  }, [enabled, actorId]);

  const loadCapabilities = useCallback(async () => {
    setCapabilitiesLoading(true);
    setCapabilitiesError(null);
    await fetchCapabilitiesData();
  }, [fetchCapabilitiesData]);

  useEffect(() => {
    if (!enabled) {
      setCapabilities(null);
      setCapabilitiesError(null);
      setCapabilitiesLoading(false);
      return;
    }
    let cancelled = false;
    const refreshCapabilities = () => {
      if (!cancelled) void fetchCapabilitiesData();
    };
    void Promise.resolve().then(refreshCapabilities);
    if (typeof window === 'undefined') {
      return () => {
        cancelled = true;
      };
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshCapabilities();
    };
    window.addEventListener('focus', refreshCapabilities);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshCapabilities);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, fetchCapabilitiesData]);

  const upsertSharedTasks = researchActivity.upsertTasks;

  const fetchList = useCallback(async (convId: string | null, cursor?: string) => {
    const scope = listScope.current;
    if (!enabled) return;
    if (!isStandalone && !convId) return;
    try {
      const listUrl = isStandalone
        ? '/api/learning-research/tasks'
        : `/api/learning-companion/conversations/${encodeURIComponent(convId!)}/research`;
      const res = await fetch(listUrl + (cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''), { cache: 'no-store', headers: actorId ? { 'x-expected-user-id': actorId } : {} });
      const json = await res.json();
      if (scope !== listScope.current) return;
      if (!res.ok || !json?.success) {
        setError(typeof json?.message === 'string' ? json.message : 'Không thể tải danh sách nghiên cứu công nghệ.');
        return;
      }
      const parsed = researchListViewV1Schema.safeParse(json.data);
      if (parsed.success) {
        setRawTasks((previous) => mergeResearchHistory(previous, parsed.data.items));
        if (sharedProviderActive) {
          upsertSharedTasks(parsed.data.items);
        }
        if (cursor || !loadedBeyondFirstPage.current) setNextCursor(parsed.data.nextCursor);
        if (cursor) loadedBeyondFirstPage.current = true;
        setError(null);
      }
    } catch {
      if (scope === listScope.current) setError('Không thể kết nối để tải trạng thái nghiên cứu công nghệ.');
    } finally {
      if (scope === listScope.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [enabled, isStandalone, actorId, sharedProviderActive, upsertSharedTasks]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    await fetchList(conversationId, nextCursor);
  }, [nextCursor, loadingMore, fetchList, conversationId]);

  const refreshList = useCallback(async () => {
    if (!enabled) return;
    if (!isStandalone && !conversationId) return;
    setLoading(true);
    await fetchList(conversationId);
  }, [conversationId, enabled, fetchList, isStandalone]);

  useEffect(() => {
    clearPoll();
    listScope.current += 1;
    loadedBeyondFirstPage.current = false;
    setRawTasks([]);
    setNextCursor(null);
    if (!enabled || (!isStandalone && !conversationId)) {
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setLoading(true);
        void fetchList(conversationId);
      }
    });
    return () => {
      cancelled = true;
      clearPoll();
    };
  }, [clearPoll, conversationId, enabled, fetchList, isStandalone]);

  const activeTask = tasks.find((t) => !TERMINAL_STATUSES.has(t.status)) ?? null;
  const activeTaskId = activeTask?.id ?? null;
  const latestTask = tasks[0] ?? null;
  const displayedTask = (selectedTaskId ? tasks.find((task) => task.id === selectedTaskId) : null) ?? activeTask ?? latestTask;

  const selectedTaskMissing = Boolean(selectedTaskId && !tasks.some((task) => task.id === selectedTaskId));
  useEffect(() => {
    if (!enabled || !selectedTaskId || !selectedTaskMissing || !isStandalone && !conversationId) return;
    const controller = new AbortController();
    const url = isStandalone ? `/api/learning-research/tasks/${encodeURIComponent(selectedTaskId)}`
      : `/api/learning-companion/conversations/${encodeURIComponent(conversationId!)}/research/${encodeURIComponent(selectedTaskId)}`;
    void fetch(url, { signal: controller.signal, cache: 'no-store', headers: actorId ? { 'x-expected-user-id': actorId } : {} })
      .then(async (response) => {
        const json = await response.json();
        if (controller.signal.aborted) return;
        const parsed = response.ok && json?.success ? researchViewV1Schema.safeParse(json.data) : null;
        if (parsed?.success) setRawTasks((previous) => mergeResearchHistory(previous, [parsed.data]));
        else setError('Không thể mở báo cáo này. Vui lòng chọn lại từ lịch sử.');
      }).catch(() => { if (!controller.signal.aborted) setError('Không thể kết nối để mở báo cáo.'); });
    return () => controller.abort();
  }, [enabled, selectedTaskId, selectedTaskMissing, isStandalone, conversationId, actorId]);

  const awaitingHandoffTaskId =
    !isStandalone &&
    conversationId &&
    latestTask &&
    TERMINAL_STATUSES.has(latestTask.status) &&
    latestTask.status !== 'CANCELLED' &&
    latestTask.status !== 'FAILED' &&
    latestTask.handoffStatus === 'PENDING'
      ? latestTask.id
      : null;

  useEffect(() => {
    clearPoll();
    // When mounted under the root ResearchActivityProvider, delegate active polling to the single shared loop (§14.3).
    if (sharedProviderActive) {
      return;
    }
    const watchTaskId = activeTaskId ?? awaitingHandoffTaskId;
    if (!enabled || (!isStandalone && !conversationId) || !watchTaskId) {
      pollDelayRef.current = 2_000;
      return;
    }

    let cancelled = false;
    let handoffPolls = 0;
    const abortController = new AbortController();
    const schedule = () => {
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        try {
          const detailUrl = isStandalone
            ? `/api/learning-research/tasks/${encodeURIComponent(watchTaskId)}`
            : `/api/learning-companion/conversations/${encodeURIComponent(conversationId!)}/research/${encodeURIComponent(watchTaskId)}`;
          const res = await fetch(detailUrl, {
            cache: 'no-store',
            signal: abortController.signal,
            headers: actorId ? { 'x-expected-user-id': actorId } : {},
          });
          const json = await res.json();
          const parsed = json?.success ? researchViewV1Schema.safeParse(json.data) : null;
          if (parsed?.success && !cancelled) {
            const updated = parsed.data;
            if (TERMINAL_STATUSES.has(updated.status)) {
              const waitingHandoff =
                updated.handoffStatus === 'PENDING' &&
                updated.status !== 'CANCELLED' &&
                updated.status !== 'FAILED';
              if (waitingHandoff && handoffPolls < 4) {
                setRawTasks((prev) => [updated, ...prev.filter((item) => item.id !== updated.id)]);
                handoffPolls++;
                pollDelayRef.current = 900;
              } else {
                pollDelayRef.current = 2_000;
                if (lastTerminalNotifiedRef.current !== `${updated.id}:${updated.revision}:${updated.handoffStatus}`) {
                  lastTerminalNotifiedRef.current = `${updated.id}:${updated.revision}:${updated.handoffStatus}`;
                  await Promise.resolve(onTerminalOrJoinedRef.current?.()).catch(() => undefined);
                }
                if (!cancelled) {
                  setRawTasks((prev) => [updated, ...prev.filter((item) => item.id !== updated.id)]);
                  emitResearchTaskUpdate({ taskId: updated.id, status: updated.status, actorId });
                }
                return;
              }
            } else {
              setRawTasks((prev) => [updated, ...prev.filter((item) => item.id !== updated.id)]);
              emitResearchTaskUpdate({ taskId: updated.id, status: updated.status, actorId });
            }
          }
        } catch (err) {
          if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
          // Keep polling with backoff on transient network hiccups.
        }
        if (!cancelled) {
          pollDelayRef.current = Math.min(5_000, Math.round(pollDelayRef.current * 1.5));
          schedule();
        }
      }, pollDelayRef.current);
    };

    schedule();
    return () => {
      cancelled = true;
      abortController.abort();
      clearPoll();
    };
  }, [activeTaskId, actorId, awaitingHandoffTaskId, clearPoll, conversationId, enabled, isStandalone, sharedProviderActive]);

  const startResearch = useCallback(
    async (params: StartDeepResearchParams): Promise<ResearchViewV1 | null> => {
      const requestId = newPersonalCommandId();
      const built = buildStartResearchPayload({
        requestId,
        capabilities,
        params,
      });
      if (!built.ok) {
        setError(built.error);
        return null;
      }
      const signature = JSON.stringify({ actorId, scope: isStandalone ? 'standalone' : conversationId,
        payload: { ...built.payload, requestId: undefined } });
      // A lost admission response must reuse the same idempotency key on manual retry.
      if (pendingAdmissionRef.current?.signature === signature) {
        built.payload.requestId = pendingAdmissionRef.current.requestId;
      } else {
        pendingAdmissionRef.current = { signature, requestId };
      }

      setSubmitting(true);
      setError(null);
      try {
        let startUrl = '/api/learning-research/tasks';
        if (!isStandalone) {
          const convId = (conversationId && conversationId.trim()) || (await ensureConversation?.());
          if (!convId) {
            setError('Không thể tạo hội thoại để bắt đầu nghiên cứu công nghệ.');
            return null;
          }
          startUrl = `/api/learning-companion/conversations/${encodeURIComponent(convId)}/research`;
        }

        const res = await fetch(startUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(actorId ? { 'x-expected-user-id': actorId } : {}) },
          body: JSON.stringify(built.payload),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          setError(typeof json?.message === 'string' ? json.message : 'Không thể bắt đầu nghiên cứu công nghệ.');
          return null;
        }
        const parsed = researchViewV1Schema.safeParse(json.data);
        if (parsed.success) {
          pendingAdmissionRef.current = null;
          setRawTasks((prev) => [parsed.data, ...prev.filter((t) => t.id !== parsed.data.id)]);
          setSelectedTaskId(parsed.data.id);
          pollDelayRef.current = 2_000;
          emitResearchTaskUpdate({ taskId: parsed.data.id, status: parsed.data.status, actorId });
          return parsed.data;
        }
        const reconciled = await reconcileResearchAdmissionByRequestId({
          listUrl: startUrl,
          requestId: built.payload.requestId,
          actorId,
        });
        if (reconciled) {
          pendingAdmissionRef.current = null;
          setRawTasks((prev) => [reconciled, ...prev.filter((t) => t.id !== reconciled.id)]);
          setSelectedTaskId(reconciled.id);
          pollDelayRef.current = 2_000;
          emitResearchTaskUpdate({ taskId: reconciled.id, status: reconciled.status, actorId });
          return reconciled;
        }
        setError('Đã gửi yêu cầu nhưng phản hồi không hợp lệ; chưa xác nhận được tác vụ trong lịch sử.');
        return null;
      } catch {
        setError('Không thể gửi yêu cầu nghiên cứu công nghệ. Vui lòng thử lại.');
        return null;
      } finally {
        setSubmitting(false);
      }
    },
    [actorId, capabilities, conversationId, ensureConversation, isStandalone, setSelectedTaskId],
  );

  const cancelResearch = useCallback(
    async (task: ResearchViewV1) => {
      if (!task.canCancel) return;
      if (!isStandalone && !conversationId) return;
      setCancelling(true);
      setError(null);
      try {
        const cancelUrl = isStandalone
          ? `/api/learning-research/tasks/${encodeURIComponent(task.id)}/cancel`
          : `/api/learning-companion/conversations/${encodeURIComponent(conversationId!)}/research/${encodeURIComponent(task.id)}/cancel`;
        const res = await fetch(
          cancelUrl,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(actorId ? { 'x-expected-user-id': actorId } : {}) },
            body: JSON.stringify({ expectedRevision: task.revision }),
          },
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          setError(typeof json?.message === 'string' ? json.message : 'Không thể dừng tác vụ nghiên cứu công nghệ.');
          return;
        }
        const parsed = researchViewV1Schema.safeParse(json.data);
        if (parsed.success) {
          setRawTasks((prev) => [parsed.data, ...prev.filter((t) => t.id !== parsed.data.id)]);
          emitResearchTaskUpdate({ taskId: parsed.data.id, status: parsed.data.status, actorId });
        }
      } catch {
        setError('Không thể dừng tác vụ nghiên cứu công nghệ. Vui lòng tải lại trang.');
      } finally {
        setCancelling(false);
      }
    },
    [actorId, conversationId, isStandalone],
  );

  const downloadPdf = useCallback(
    async (task: ResearchViewV1) => {
      const convId = task.conversationId ?? conversationId;
      if (!task.result) return;
      if (!isStandalone && !convId) return;
      setDownloadingPdf(true);
      setError(null);
      try {
        const pdfUrl = isStandalone || !convId
          ? `/api/learning-research/tasks/${encodeURIComponent(task.id)}/report.pdf`
          : `/api/learning-companion/conversations/${encodeURIComponent(convId)}/research/${encodeURIComponent(task.id)}/report.pdf`;
        const res = await fetch(pdfUrl, { cache: 'no-store', headers: actorId ? { 'x-expected-user-id': actorId } : {} });
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          setError(
            typeof json?.message === 'string'
              ? json.message
              : 'Không thể tải báo cáo PDF lúc này. Vui lòng thử lại.',
          );
          return;
        }
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.toLowerCase().includes('application/pdf')) {
          setError('Báo cáo PDF tạm thời không khả dụng. Vui lòng thử lại.');
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        try {
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `nexedu-research-${task.id.slice(0, 8)}.pdf`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch {
        setError('Không thể kết nối để tải báo cáo PDF. Vui lòng thử lại.');
      } finally {
        setDownloadingPdf(false);
      }
    },
    [actorId, conversationId, isStandalone],
  );

  return {
    tasks,
    nextCursor, loadingMore, loadMore,
    activeTask,
    latestTask,
    displayedTask,
    selectedTaskId,
    setSelectedTaskId,
    capabilities,
    capabilitiesLoading,
    capabilitiesError,
    reloadCapabilities: loadCapabilities,
    loading,
    submitting,
    cancelling,
    downloadingPdf,
    error,
    setError,
    startResearch,
    cancelResearch,
    downloadPdf,
    refreshList,
  };
}
