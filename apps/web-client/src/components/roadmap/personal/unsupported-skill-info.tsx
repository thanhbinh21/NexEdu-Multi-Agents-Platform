'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Link2, Loader2, Send, Sparkles } from 'lucide-react';
import type {
  PersonalItemRef,
  PersonalPlacement,
  PersonalRoadmapCommandAck,
  PersonalRoadmapView,
  SkillSupportRequestView,
} from '@lms/types';
import { personalPlacementId } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { newPersonalCommandId, personalApi } from './personal-client';
import { replacePersonalPlacement } from './personal-document-edit';
import { getTechTheme } from '../roadmap-tech-theme';

export interface UnsupportedSkillInfoProps {
  label: string;
  actorId: string | null;
  plan?: PersonalRoadmapView | null;
  placementId?: string;
  onPlacementReplaced?: (newPlacementId: string) => void | Promise<void>;
}

export function UnsupportedSkillInfo({
  label,
  actorId,
  plan,
  placementId,
  onPlacementReplaced,
}: UnsupportedSkillInfoProps) {
  const [existingRequest, setExistingRequest] = useState<SkillSupportRequestView | null>(null);
  const [checkingRequests, setCheckingRequests] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [linkingItemId, setLinkingItemId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState('');
  const active = useRef(true);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    active.current = true;
    if (!actorId) {
      setCheckingRequests(false);
      return;
    }

    controller.current = new AbortController();
    personalApi<SkillSupportRequestView[]>(
      '/api/skill-support-requests',
      { signal: controller.current.signal },
      actorId,
    )
      .then((res) => {
        if (!active.current) return;
        setCheckingRequests(false);
        if (res.success && res.data) {
          const normalized = label.trim().toLowerCase();
          const match = res.data.find((item) => item.label.trim().toLowerCase() === normalized);
          if (match) {
            setExistingRequest(match);
            if (match.status === 'OPEN') setSent(true);
          }
        }
      })
      .catch(() => {
        if (active.current) setCheckingRequests(false);
      });

    return () => {
      active.current = false;
      controller.current?.abort();
    };
  }, [actorId, label]);

  async function requestSupport() {
    if (!actorId || busy || sent) return;
    const commandId = pending ?? newPersonalCommandId();
    setPending(commandId);
    setBusy(true);
    setMessage('');
    controller.current = new AbortController();
    const result = await personalApi<SkillSupportRequestView>(
      '/api/skill-support-requests',
      {
        method: 'POST',
        body: JSON.stringify({ commandId, skillLabel: label }),
        signal: controller.current.signal,
      },
      actorId,
    );
    if (!active.current) return;
    setBusy(false);
    if (result.success && result.data) {
      setSent(true);
      setPending(null);
      setExistingRequest(result.data);
      setMessage('Đã ghi nhận yêu cầu bổ sung kỹ năng. NexEdu sẽ xem xét và cập nhật nội dung chuẩn.');
    } else {
      if (result.code >= 400 && result.code < 500) setPending(null);
      setMessage(`${result.message} Thử lại để xác nhận cùng yêu cầu.`);
    }
  }

  async function linkCanonicalNode(canonicalItemId: string, canonicalTitle?: string) {
    if (!actorId || !plan || !placementId || linkingItemId || plan.status === 'ARCHIVED') return;
    setLinkingItemId(canonicalItemId);
    setLinkError('');

    try {
      const placement = plan.document.placements.find((p) => p.id === placementId);
      if (!placement) {
        setLinkError('Không tìm thấy node trong lộ trình hiện tại.');
        setLinkingItemId(null);
        return;
      }

      const replacementRef: PersonalItemRef = { kind: 'CANONICAL', itemId: canonicalItemId };
      const newPlacementId = personalPlacementId(replacementRef);
      if (plan.document.placements.some((p) => p.id === newPlacementId && p.id !== placementId)) {
        setLinkError('Node này đã tồn tại trong lộ trình của bạn.');
        setLinkingItemId(null);
        return;
      }

      const replacement: PersonalPlacement = {
        id: newPlacementId,
        ref: replacementRef,
        groupId: placement.groupId,
        order: placement.order,
        importance: placement.importance,
        context: canonicalTitle ?? label,
      };

      const updatedDocument = replacePersonalPlacement(plan.document, placementId, replacement);
      const commandId = newPersonalCommandId();

      const result = await personalApi<PersonalRoadmapCommandAck>(
        `/api/my-roadmaps/${encodeURIComponent(plan.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            commandId,
            expectedRevision: plan.revision,
            title: plan.title,
            document: updatedDocument,
          }),
        },
        actorId,
      );

      if (!active.current) return;

      if (result.success && result.data) {
        if (onPlacementReplaced) {
          await onPlacementReplaced(newPlacementId);
        }
      } else {
        setLinkError(result.message || 'Không thể liên kết Node chuẩn. Vui lòng thử lại.');
      }
    } catch {
      if (active.current) {
        setLinkError('Lỗi kết nối khi liên kết Node chuẩn. Hãy thử lại.');
      }
    } finally {
      if (active.current) {
        setLinkingItemId(null);
      }
    }
  }

  const isResolved = existingRequest?.status === 'RESOLVED' && (existingRequest.resolvedCanonicalItemIds?.length ?? 0) > 0;
  const isPendingOpen = existingRequest?.status === 'OPEN' || sent;

  return (
    <Card className="border-border/80 bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
              <AlertCircle className="size-4" />
            </span>
            <CardTitle className="text-lg font-bold">Kỹ năng chưa có nội dung chính thức</CardTitle>
          </div>
          {isResolved ? (
            <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 font-semibold">
              <CheckCircle2 className="mr-1 size-3" /> Đã có nội dung chuẩn
            </Badge>
          ) : isPendingOpen ? (
            <Badge variant="outline" className="text-amber-700 border-amber-500/30 font-medium">
              <Clock className="mr-1 size-3" /> Yêu cầu đang chờ duyệt
            </Badge>
          ) : (
            <Badge variant="secondary" className="font-normal text-muted-foreground">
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
        {isResolved && existingRequest.resolvedCanonicalItemIds && (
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
                    {plan && placementId && (
                      <Button
                        size="sm"
                        disabled={Boolean(linkingItemId)}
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

        {/* Support Request Action */}
        {!isResolved && (
          <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-4">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-foreground">Bạn muốn NexEdu bổ sung bài học cho kỹ năng này?</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Yêu cầu của bạn sẽ được gửi tới đội ngũ biên soạn nội dung NexEdu. Chúng tôi chỉ gửi tên kỹ năng “{label}”, hoàn toàn không đính kèm thông tin cá nhân hay nội dung CV/JD của bạn.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant={isPendingOpen ? 'outline' : 'default'}
                disabled={!actorId || isPendingOpen || busy || checkingRequests}
                loading={busy}
                onClick={() => void requestSupport()}
                className="rounded-xl shadow-2xs"
              >
                {checkingRequests ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Đang kiểm tra...
                  </>
                ) : isPendingOpen ? (
                  <>
                    <CheckCircle2 className="mr-2 size-4 text-emerald-600" />
                    Đã gửi yêu cầu bổ sung
                  </>
                ) : pending ? (
                  'Thử lại gửi yêu cầu'
                ) : (
                  <>
                    <Send className="mr-2 size-4" />
                    Gửi yêu cầu bổ sung nội dung
                  </>
                )}
              </Button>
              {isPendingOpen && (
                <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Clock className="size-3.5" />
                  NexEdu đã nhận yêu cầu. Khi nội dung được phát hành, bạn có thể quay lại trang này để liên kết.
                </span>
              )}
            </div>
            {message && <p role="status" className="text-xs text-muted-foreground mt-1">{message}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
