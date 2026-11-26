'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Link2, Loader2, Send, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type {
  PersonalRoadmapCommandAck,
  PersonalRoadmapView,
  SkillSupportRequestView,
} from '@lms/types';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { getTechTheme } from '../../reader/roadmap-tech-theme';
import {
  buildUnsupportedRelinkCommand,
  findExistingCanonicalPlacement,
  parseUnsupportedRelinkRecovery,
  skillSupportLookupPath,
  unsupportedRelinkStorageKey,
  unsupportedSkillRequestState,
  type UnsupportedRelinkCommand,
} from './unsupported-skill-info-utils';

export interface UnsupportedSkillInfoProps {
  label: string;
  actorId: string | null;
  plan?: PersonalRoadmapView | null;
  placementId?: string;
  onPlacementReplaced?: (newPlacementId: string) => void | Promise<void>;
  onPlanConflict?: () => void | Promise<void>;
}

export function UnsupportedSkillInfo({
  label,
  actorId,
  plan,
  placementId,
  onPlacementReplaced,
  onPlanConflict,
}: UnsupportedSkillInfoProps) {
  const requestScope = JSON.stringify([actorId, label]);
  const requestScopeRef = useRef(requestScope);
  const [requestLookup, setRequestLookup] = useState<{
    scope: string;
    request: SkillSupportRequestView | null;
    checking: boolean;
  }>({ scope: '', request: null, checking: true });
  const [pendingSupportState, setPendingSupportState] = useState<{
    scope: string;
    commandId: string;
    skillLabel: string;
  } | null>(null);
  const [supportMessage, setSupportMessage] = useState<{ scope: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [supportConfirmation, setSupportConfirmation] = useState<string | null>(null);
  const [linkingItemId, setLinkingItemId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState('');
  const relinkPlanId = plan?.id ?? '';
  const relinkStorageKey = actorId && relinkPlanId && placementId
    ? unsupportedRelinkStorageKey(actorId, relinkPlanId, placementId)
    : '';
  const relinkStorageKeyRef = useRef(relinkStorageKey);
  const [relinkRecovery, setRelinkRecovery] = useState<{
    key: string;
    command: UnsupportedRelinkCommand | null;
  }>({ key: '', command: null });
  const recoveryReady = !relinkStorageKey || relinkRecovery.key === relinkStorageKey;
  const pendingRelink = recoveryReady && relinkRecovery.key === relinkStorageKey
    ? relinkRecovery.command
    : null;
  const lookupMatchesCurrentScope = requestLookup.scope === requestScope;
  const existingRequest = lookupMatchesCurrentScope ? requestLookup.request : null;
  const checkingRequests = Boolean(actorId) && (!lookupMatchesCurrentScope || requestLookup.checking);
  const pendingSupport = pendingSupportState?.scope === requestScope ? pendingSupportState : null;
  const message = supportMessage?.scope === requestScope ? supportMessage.text : '';
  const active = useRef(true);
  const actorRef = useRef(actorId);
  const controller = useRef<AbortController | null>(null);
  const linkLock = useRef(false);
  useEffect(() => {
    active.current = true;
    actorRef.current = actorId;
    return () => { active.current = false; };
  }, [actorId]);

  useEffect(() => {
    active.current = true;
    requestScopeRef.current = requestScope;
    if (!actorId) return;

    const scope = requestScope;
    const requestController = new AbortController();
    controller.current = requestController;
    personalApi<SkillSupportRequestView | null>(
      skillSupportLookupPath(label),
      { signal: requestController.signal },
      actorId,
    )
      .then((res) => {
        if (!active.current || requestScopeRef.current !== scope) return;
        setRequestLookup({ scope, request: res.success ? res.data : null, checking: false });
      })
      .catch(() => {
        if (active.current && requestScopeRef.current === scope) {
          setRequestLookup({ scope, request: null, checking: false });
        }
      });

    return () => {
      active.current = false;
      requestController.abort();
    };
  }, [actorId, label, requestScope]);

  useEffect(() => {
    relinkStorageKeyRef.current = relinkStorageKey;
    if (!relinkStorageKey || !actorId || !relinkPlanId || !placementId || typeof window === 'undefined') return;
    const scope = { actorId, planId: relinkPlanId, sourcePlacementId: placementId };
    const key = relinkStorageKey;
    const timer = window.setTimeout(() => {
      let command: UnsupportedRelinkCommand | null = null;
      try {
        command = parseUnsupportedRelinkRecovery(window.sessionStorage.getItem(key), scope)?.command ?? null;
      } catch {
        command = null;
      }
      if (relinkStorageKeyRef.current === key) setRelinkRecovery({ key, command });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [actorId, relinkPlanId, placementId, relinkStorageKey]);

  function storeRelink(command: UnsupportedRelinkCommand): boolean {
    if (!actorId || !plan || !placementId || typeof window === 'undefined') return false;
    const scope = { actorId, planId: plan.id, sourcePlacementId: placementId };
    try {
      window.sessionStorage.setItem(unsupportedRelinkStorageKey(scope.actorId, scope.planId, scope.sourcePlacementId), JSON.stringify({ ...scope, command }));
    } catch {
      setLinkError('Trình duyệt không thể lưu yêu cầu đang chờ. Hãy giữ trang này để thử lại an toàn.');
      return false;
    }
    setRelinkRecovery({ key: relinkStorageKey, command });
    return true;
  }

  function clearRelink() {
    if (actorId && plan && placementId) {
      try { window.sessionStorage.removeItem(unsupportedRelinkStorageKey(actorId, plan.id, placementId)); } catch { /* best effort */ }
    }
    if (relinkStorageKey) setRelinkRecovery({ key: relinkStorageKey, command: null });
  }

  async function requestSupport() {
    if (!actorId || busy || existingRequest) return;
    const pending = pendingSupport ?? { scope: requestScope, commandId: newPersonalCommandId(), skillLabel: label.trim() };
    const command = { commandId: pending.commandId, skillLabel: pending.skillLabel };
    setPendingSupportState(pending);
    setBusy(true);
    setSupportMessage({ scope: requestScope, text: '' });
    controller.current = new AbortController();
    let result;
    try {
      result = await personalApi<SkillSupportRequestView>(
        '/api/skill-support-requests',
        {
          method: 'POST',
          body: JSON.stringify(command),
          signal: controller.current.signal,
        },
        actorId,
      );
    } catch {
      setBusy(false);
      if (active.current && actorRef.current === actorId && requestScopeRef.current === pending.scope) {
        setSupportMessage({ scope: pending.scope, text: 'Chưa xác nhận được kết quả. Thử lại để gửi đúng yêu cầu đang chờ.' });
      }
      return;
    }
    setBusy(false);
    if (!active.current || actorRef.current !== actorId || requestScopeRef.current !== pending.scope) return;
    if (result.success && result.data) {
      setPendingSupportState(current => current?.scope === pending.scope ? null : current);
      setRequestLookup({ scope: pending.scope, request: result.data, checking: false });
      setSupportMessage({ scope: pending.scope, text: result.data.status === 'OPEN'
        ? 'Đã ghi nhận yêu cầu đang chờ xem xét.'
        : result.data.status === 'CLOSED'
          ? 'Yêu cầu trước đó đang ở trạng thái đã đóng; thao tác này không mở lại yêu cầu.'
          : (result.data.resolvedCanonicalItemIds?.length ?? 0) > 0
            ? 'Yêu cầu đã được xử lý và có nội dung chuẩn liên quan.'
            : 'Yêu cầu đã được đánh dấu xử lý nhưng chưa có nội dung chuẩn được liên kết.' });
    } else {
      if (result.code >= 400 && result.code < 500) setPendingSupportState(current => current?.scope === pending.scope ? null : current);
      setSupportMessage({ scope: pending.scope, text: 'Chưa gửi được yêu cầu bổ sung. Hãy thử lại.' });
    }
  }

  async function finishRelink(command: UnsupportedRelinkCommand) {
    if (!actorId || !plan || !placementId || linkLock.current) return;
    linkLock.current = true;
    const target = command.body.document.placements.find(placement => placement.id === command.newPlacementId);
    setLinkingItemId(target?.ref.kind === 'CANONICAL' ? target.ref.itemId : null);
    setLinkError('');
    try {
      const submitted = { ...command, phase: 'submitted' as const };
      if (!storeRelink(submitted)) return;
      const result = await personalApi<PersonalRoadmapCommandAck>(
        `/api/my-roadmaps/${encodeURIComponent(plan.id)}`,
        { method: 'PUT', body: JSON.stringify(submitted.body) },
        actorId,
      );
      if (!active.current || actorRef.current !== actorId) return;
      if (result.success && result.data) {
        clearRelink();
        if (onPlacementReplaced) await onPlacementReplaced(submitted.newPlacementId);
        else window.location.assign(`/my-roadmaps/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(submitted.newPlacementId)}`);
      } else if (result.code === 409) {
        clearRelink();
        const latest = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(plan.id)}`, undefined, actorId);
        if (!active.current || actorRef.current !== actorId) return;
        const canonicalItemId = submitted.body.document.placements.find(placement => placement.id === submitted.newPlacementId)?.ref;
        const targetExists = latest.success && latest.data?.document.placements.some(placement => placement.id === submitted.newPlacementId
          && placement.ref.kind === 'CANONICAL' && canonicalItemId?.kind === 'CANONICAL' && placement.ref.itemId === canonicalItemId.itemId);
        if (targetExists) {
          if (onPlacementReplaced) await onPlacementReplaced(submitted.newPlacementId);
          else window.location.assign(`/my-roadmaps/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(submitted.newPlacementId)}`);
        } else {
          await onPlanConflict?.();
          setLinkError('Lộ trình đã thay đổi. Đã tải lại trạng thái hiện tại; hãy kiểm tra node trước khi liên kết lại.');
        }
      } else if (result.code >= 400 && result.code < 500) {
        clearRelink();
        setLinkError('Không thể liên kết mục học. Hãy kiểm tra rồi thử lại.');
      } else {
        setLinkError('Chưa xác nhận kết quả. Thử lại để gửi đúng yêu cầu đang chờ.');
      }
    } catch {
      if (active.current) setLinkError('Lỗi kết nối khi liên kết Node chuẩn. Yêu cầu đã được giữ để thử lại đúng bản.');
    } finally {
      linkLock.current = false;
      if (active.current) setLinkingItemId(null);
    }
  }

  async function linkCanonicalNode(canonicalItemId: string, canonicalTitle?: string) {
    if (!actorId || !plan || !placementId || linkLock.current || linkingItemId || plan.status === 'ARCHIVED') return;
    if (pendingRelink) {
      if (pendingRelink.newPlacementId === `canonical.${canonicalItemId}` && pendingRelink.phase === 'submitted') void finishRelink(pendingRelink);
      return;
    }
    const duplicate = findExistingCanonicalPlacement(plan.document, canonicalItemId);
    if (duplicate) return;
    linkLock.current = true;
    setLinkingItemId(canonicalItemId);
    setLinkError('');
    try {
      const catalog = await getRoadmapCatalog();
      if (!active.current || actorRef.current !== actorId || !catalog.success || !catalog.data) {
        setLinkError('Chưa tải được mục học công khai. Hãy thử lại.');
        return;
      }
      const catalogTitle = catalog.data.dataset.items.find(item => item.id === canonicalItemId)?.title ?? canonicalTitle ?? canonicalItemId;
      const command = buildUnsupportedRelinkCommand(plan, placementId, canonicalItemId, catalogTitle, catalog.data.dataset, newPersonalCommandId());
      if (!command) {
        setLinkError('Node chuẩn không còn trong catalog công khai hoặc placeholder đã thay đổi. Hãy tải lại lộ trình.');
        await onPlanConflict?.();
        return;
      }
      storeRelink(command);
    } catch {
      if (active.current) setLinkError('Chưa tải được catalog công khai hiện tại. Hãy thử lại.');
    } finally {
      linkLock.current = false;
      if (active.current) setLinkingItemId(null);
    }
  }

  const requestState = unsupportedSkillRequestState(existingRequest);
  const isResolved = requestState === 'RESOLVED';
  const isPendingOpen = requestState === 'OPEN';

  return (
    <Card className="border-border/80 bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
              <AlertCircle className="size-4" />
            </span>
            <h2 className="text-lg font-bold">Kỹ năng chưa có nội dung chính thức</h2>
          </div>
          {isResolved ? (
            <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 font-semibold">
              <CheckCircle2 className="mr-1 size-3" /> Đã có nội dung chuẩn
            </Badge>
          ) : isPendingOpen ? (
            <Badge variant="outline" className="text-amber-700 border-amber-500/30 font-medium">
              <Clock className="mr-1 size-3" /> Yêu cầu đang chờ duyệt
            </Badge>
          ) : requestState === 'CLOSED' ? (
            <Badge variant="secondary" className="font-normal">Yêu cầu đã đóng</Badge>
          ) : requestState === 'RESOLVED_WITHOUT_ITEMS' ? (
            <Badge variant="outline" className="font-normal text-amber-700">Đã xử lý, chưa liên kết Item</Badge>
          ) : (
            <Badge variant="secondary" className="font-normal">
              Placeholder Node
            </Badge>
          )}
        </div>
        <CardDescription className="text-sm leading-relaxed text-muted-foreground pt-1">
          Kỹ năng <span className="font-semibold text-foreground">“{label}”</span> được trích xuất từ CV/JD hoặc mục tiêu cá nhân nhưng chưa có bài học chính thức trong catalog NexEdu. Đây là node giữ chỗ để định hình mục tiêu và không làm gián đoạn tiến trình học các Node khác.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-1">
        {/* If Admin has resolved the request with canonical item(s) */}
        {isResolved && existingRequest?.resolvedCanonicalItemIds && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
              <Sparkles className="size-4 shrink-0 text-emerald-600" />
              <span>Admin đã liên kết nội dung chuẩn cho kỹ năng này:</span>
            </div>
            <div className="divide-y divide-emerald-200/60 rounded-lg border border-emerald-200 bg-white/80 overflow-hidden">
              {existingRequest.resolvedCanonicalItemIds.map((itemId) => {
                const resolution = plan?.resolutions?.find((r) => r.itemId === itemId);
                const itemTitle = resolution?.title ?? itemId;
                const theme = getTechTheme(itemId, itemTitle);
                const ThemeIcon = theme.icon;
                const isLinking = linkingItemId === itemId;
                const existingPlacement = plan ? findExistingCanonicalPlacement(plan.document, itemId) : null;

                return (
                  <div key={itemId} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${theme.iconStyles}`}>
                        <ThemeIcon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{itemTitle}</p>
                        <p className="text-xs text-muted-foreground">{theme.domainLabel}</p>
                      </div>
                    </div>
                    {plan && placementId && existingPlacement ? (
                      <Button asChild size="sm" variant="outline" className="rounded-lg font-medium">
                        <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(existingPlacement)}`}>Mở Item đã có</Link>
                      </Button>
                    ) : plan && placementId && (
                      <Button
                        size="sm"
                        disabled={!recoveryReady || Boolean(linkingItemId) || Boolean(pendingRelink)}
                        onClick={() => void linkCanonicalNode(itemId, itemTitle)}
                        className="rounded-lg shadow-2xs font-medium"
                      >
                        {isLinking ? (
                          <>
                            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                            Đang liên kết...
                          </>
                        ) : (
                          <>
                            <Link2 className="mr-1.5 size-3.5" />
                            Liên kết với Node này
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-emerald-700/80">
              Thao tác liên kết sẽ chuyển placeholder này thành Node chính thức của NexEdu, bảo toàn toàn bộ vị trí, nhánh học và mối liên hệ đã sắp xếp trong My Roadmap.
            </p>
          </div>
        )}

        {linkError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {linkError}
          </p>
        )}

        {pendingRelink?.phase === 'confirm' && (
          <ConfirmDialog
            isOpen
            onClose={clearRelink}
            title="Liên kết mục học công khai?"
            message="Mục kỹ năng này sẽ dùng bài học của NexEdu. Vị trí, nhánh học và quan hệ trong lộ trình được giữ."
            confirmLabel="Xác nhận và liên kết"
            onConfirm={async () => {
              await finishRelink(pendingRelink);
              return false;
            }}
          >
            {pendingRelink.requiredDelta !== 0 && <p className="text-sm text-muted-foreground">
              Sau khi liên kết, số mục bắt buộc sẽ đổi từ {plan?.summary.requiredTotal ?? 0} thành {(plan?.summary.requiredTotal ?? 0) + pendingRelink.requiredDelta}.
            </p>}
          </ConfirmDialog>
        )}
        {pendingRelink?.phase === 'submitted' && (
          <div role="group" aria-label="Yêu cầu liên kết đang chờ" className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-950">
            <p>{linkingItemId ? 'Đang lưu liên kết…' : 'Chưa xác nhận được lần liên kết trước. Bạn có thể thử lại cùng yêu cầu.'}</p>
            <Button type="button" disabled={Boolean(linkingItemId)} onClick={() => void finishRelink(pendingRelink)}>{linkingItemId ? 'Đang liên kết…' : 'Thử lại đúng yêu cầu'}</Button>
          </div>
        )}

        {/* Support Request Action */}
        {requestState === 'OPEN' && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-50 p-3 text-sm text-amber-900">NexEdu đã nhận yêu cầu và đang xem xét. Khi có nội dung chuẩn, bạn có thể quay lại để liên kết.</p>}
        {requestState === 'CLOSED' && <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">Yêu cầu này đã đóng. Hiện chưa hỗ trợ mở lại yêu cầu đã đóng.</p>}
        {requestState === 'RESOLVED_WITHOUT_ITEMS' && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-50 p-3 text-sm text-amber-900">Yêu cầu được đánh dấu đã xử lý nhưng chưa có Item công khai để liên kết.</p>}
        {requestState === 'NONE' && (
          <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">Bạn muốn NexEdu bổ sung bài học cho kỹ năng này?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Yêu cầu của bạn sẽ được gửi tới đội ngũ biên soạn nội dung NexEdu. Chúng tôi chỉ gửi tên kỹ năng “{label}”, hoàn toàn không đính kèm thông tin cá nhân hay nội dung CV/JD của bạn.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="default"
                disabled={!actorId || busy || checkingRequests}
                loading={busy}
                onClick={() => setSupportConfirmation(requestScope)}
                className="rounded-xl shadow-2xs"
              >
                {checkingRequests ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Đang kiểm tra...
                  </>
                ) : pendingSupport ? (
                  'Thử lại gửi yêu cầu'
                ) : (
                  <>
                    <Send className="mr-2 size-4" />
                    Gửi yêu cầu bổ sung nội dung
                  </>
                )}
              </Button>
            </div>
            <ConfirmDialog isOpen={supportConfirmation === requestScope} onClose={() => setSupportConfirmation(null)}
              title="Gửi yêu cầu bổ sung?" message={`NexEdu sẽ nhận tên kỹ năng “${label}” để xem xét bổ sung bài học.`}
              confirmLabel="Gửi yêu cầu" onConfirm={requestSupport} />
            {message && <p role="status" className="text-xs text-muted-foreground mt-1">{message}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
