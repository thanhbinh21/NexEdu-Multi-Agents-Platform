'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Loader2,
  RefreshCw,
  Undo2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SoftSelect } from '@/components/ui/soft-select';
import {
  listAdminRoadmapMappingsAction,
  reviewAdminRoadmapMappingAction,
} from '@/app/actions/creator-course';
import { getRoadmapAdminState } from '@/app/actions/roadmap';
import type { RoadmapAdminState } from '@lms/types';
import { getRoadmapMappingLabels } from './creator-resource-mapping-labels';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';

interface MappingItem {
  id: string;
  source: Record<string, unknown>;
  targetItemId: string;
  status: string;
  outcomeIds?: string[];
  context?: string;
  additionalValue?: string;
  rightsBasis?: string;
  revision: number;
  submittedBy?: string;
  createdAt: string;
  reviewReason?: string;
}

export function CreatorResourceMappingReview() {
  const actorId = useAppSelector((state) => state.auth.user?.id);
  return <CreatorResourceMappingReviewPage key={actorId || 'unresolved'} actorId={actorId} />;
}

interface MappingReviewAttempt {
  mapping: MappingItem;
  input: {
    commandId: string;
    decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
    reason?: string;
    expectedRevision: number;
    expectedCatalogRevision: number;
  };
}

function CreatorResourceMappingReviewPage({ actorId }: { actorId?: string }) {
  const storageKey = actorId ? `admin-roadmap-mapping-review-${actorId}` : null;
  const [loading, setLoading] = useState(true);
  const [mappings, setMappings] = useState<MappingItem[]>([]);
  const [roadmapState, setRoadmapState] = useState<RoadmapAdminState | null>(null);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [statusFilter, setStatusFilter] = useState('PROPOSED');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Review dialog state
  const [selectedMapping, setSelectedMapping] = useState<MappingItem | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'APPROVE' | 'REQUEST_CHANGES' | 'REJECT'>('APPROVE');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [pendingAttempt, setPendingAttempt] = useState<MappingReviewAttempt | null>(null);
  const pendingAttemptRef = useRef<MappingReviewAttempt | null>(null);
  const reviewInFlightRef = useRef(false);

  useEffect(() => {
    return scheduleTask(() => {
      if (!storageKey) return;
      try {
        const stored = JSON.parse(window.localStorage.getItem(storageKey) || 'null') as MappingReviewAttempt | null;
        if (stored?.input?.commandId && stored.mapping?.id) {
          pendingAttemptRef.current = stored;
          setPendingAttempt(stored);
          setSelectedMapping(stored.mapping);
          setReviewDecision(stored.input.decision);
          setReviewReason(stored.input.reason || '');
        }
      } catch {
        window.localStorage.removeItem(storageKey);
      }
    });
  }, [storageKey]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setActionError(null);
    try {
      const [result, roadmapResult] = await Promise.all([
        listAdminRoadmapMappingsAction(statusFilter || undefined),
        getRoadmapAdminState(actorId),
      ]);
      setRoadmapState(roadmapResult.success ? roadmapResult.data : null);
      if (result.success && result.data) {
        setMappings((result.data.mappings as unknown as MappingItem[]) || []);
        setCatalogRevision(result.data.catalogRevision || 0);
      } else {
        setActionError(result.message || 'Không thể tải danh sách liên kết Roadmap.');
      }
    } catch {
      setActionError('Lỗi kết nối khi tải danh sách liên kết.');
    } finally {
      setLoading(false);
    }
  }, [actorId, statusFilter]);

  const selectedTargetLabel = selectedMapping
    ? getRoadmapMappingLabels(roadmapState?.dataset, selectedMapping.targetItemId).itemTitle
    : '';

  useEffect(() => {
    return scheduleTask(() => { void loadData(); });
  }, [loadData]);

  const handleReview = async () => {
    if (!selectedMapping) return false;
    if (reviewInFlightRef.current) return false;
    setActionError(null);
    setActionSuccess(null);
    reviewInFlightRef.current = true;
    setReviewing(true);
    try {
      let attempt = pendingAttemptRef.current;
      if (!attempt) {
        if (!actorId || !storageKey) {
          setActionError('Admin identity is still loading. Reload this page before reviewing.');
          return false;
        }
        attempt = {
          mapping: selectedMapping,
          input: {
            commandId: crypto.randomUUID(),
            decision: reviewDecision,
            reason: reviewReason.trim() || undefined,
            expectedRevision: selectedMapping.revision,
            expectedCatalogRevision: catalogRevision,
          },
        };
        pendingAttemptRef.current = attempt;
        setPendingAttempt(attempt);
        window.localStorage.setItem(storageKey, JSON.stringify(attempt));
      }
      const result = await reviewAdminRoadmapMappingAction(attempt.mapping.id, attempt.input);

      if (!result.success) {
        if (result.code >= 400 && result.code < 500) {
          pendingAttemptRef.current = null;
          setPendingAttempt(null);
          if (storageKey) window.localStorage.removeItem(storageKey);
        }
        setActionError(result.message || 'Thao tác xét duyệt liên kết thất bại.');
        return false;
      }

      pendingAttemptRef.current = null;
      setPendingAttempt(null);
      if (storageKey) window.localStorage.removeItem(storageKey);
      setActionSuccess(`Đã xử lý liên kết thành công: ${reviewDecision}.`);
      setSelectedMapping(null);
      setReviewReason('');
      await loadData();
      return true;
    } catch {
      setActionError('Review outcome is unconfirmed. Retry the same decision and payload.');
      return false;
    } finally {
      reviewInFlightRef.current = false;
      setReviewing(false);
    }
  };

  return (
    <div className="space-y-4">
      {actionError && <StatusMessage type="error" message={actionError} />}
      {actionSuccess && <StatusMessage type="success" message={actionSuccess} />}
      {pendingAttempt && (
        <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
          Review outcome is unconfirmed. Retry will replay the original decision and revision.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-56">
          <SoftSelect
            aria-label="Lọc trạng thái liên kết"
            value={statusFilter}
            onValueChange={setStatusFilter}
            size="sm"
            options={[
              { label: 'Chờ duyệt (PROPOSED)', value: 'PROPOSED' },
              { label: 'Đã duyệt (APPROVED)', value: 'APPROVED' },
              { label: 'Yêu cầu sửa (CHANGES_REQUESTED)', value: 'CHANGES_REQUESTED' },
              { label: 'Từ chối (REJECTED)', value: 'REJECTED' },
              { label: 'Tất cả trạng thái', value: '' },
            ]}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-xs font-semibold"
          onClick={() => void loadData()}
        >
          <RefreshCw className="mr-1.5 size-3.5" /> Làm mới
        </Button>
      </div>

      {loading ? (
        <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" /> Đang tải danh sách liên kết Roadmap…
        </div>
      ) : mappings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 p-8 text-center text-xs text-muted-foreground">
          <Layers className="mx-auto mb-2 size-6 text-muted-foreground/50" />
          Không có đề xuất liên kết Roadmap nào trong danh mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {mappings.map((m) => (
            <div
              key={m.id}
              className="glass-panel rounded-xl border-white/70 p-4 transition-all hover:shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">
                      Target Item: {getRoadmapMappingLabels(roadmapState?.dataset, m.targetItemId).itemTitle}
                    </span>
                    <StatusBadge
                      status={m.status}
                      customLabel={
                        m.status === 'PROPOSED'
                          ? 'Chờ duyệt'
                          : m.status === 'APPROVED'
                          ? 'Đã duyệt'
                          : m.status === 'CHANGES_REQUESTED'
                          ? 'Yêu cầu sửa'
                          : m.status === 'REJECTED'
                          ? 'Từ chối'
                          : m.status
                      }
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Người gửi: {m.submittedBy || 'Creator'} · Ngày tạo:{' '}
                    {new Date(m.createdAt).toLocaleDateString('vi-VN')}
                  </p>
                  {Boolean(m.outcomeIds?.length) && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold">Kết quả học tập được hỗ trợ: </span>
                      {getRoadmapMappingLabels(roadmapState?.dataset, m.targetItemId, m.outcomeIds).outcomeLabels.join('; ')}
                    </p>
                  )}
                  {Boolean(m.additionalValue) && (
                    <p className="text-xs text-foreground">
                      <span className="font-semibold text-muted-foreground">Giá trị bổ sung: </span>
                      {m.additionalValue}
                    </p>
                  )}
                  {Boolean(m.context) && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold">Bối cảnh: </span>
                      {m.context}
                    </p>
                  )}
                </div>

                {m.status === 'PROPOSED' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        setSelectedMapping(m);
                        setReviewDecision('REJECT');
                        setReviewReason('');
                      }}
                    >
                      <XCircle className="mr-1.5 size-3.5" />
                      Từ chối
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs text-amber-600 hover:bg-amber-50"
                      onClick={() => {
                        setSelectedMapping(m);
                        setReviewDecision('REQUEST_CHANGES');
                        setReviewReason('');
                      }}
                    >
                      <Undo2 className="mr-1.5 size-3.5" />
                      Yêu cầu sửa
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="font-bold text-xs"
                      onClick={() => {
                        setSelectedMapping(m);
                        setReviewDecision('APPROVE');
                        setReviewReason('Đã duyệt liên kết Roadmap Item hợp lệ');
                      }}
                    >
                      <CheckCircle2 className="mr-1.5 size-3.5" />
                      Phê duyệt
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(selectedMapping)}
        title={
          reviewDecision === 'APPROVE'
            ? 'Phê duyệt liên kết Roadmap'
            : reviewDecision === 'REQUEST_CHANGES'
            ? 'Yêu cầu chỉnh sửa liên kết'
            : 'Từ chối đề xuất liên kết'
        }
        message={
          reviewDecision === 'APPROVE'
            ? `Xác nhận phê duyệt liên kết đến Item "${selectedTargetLabel}"?`
            : 'Nêu rõ lý do hoặc nội dung cần chỉnh sửa:'
        }
        confirmLabel={reviewing ? 'Đang xử lý…' : 'Xác nhận'}
        variant={reviewDecision === 'APPROVE' ? 'default' : 'danger'}
        loading={reviewing}
        onConfirm={handleReview}
        onClose={() => {
          if (pendingAttemptRef.current) return;
          setSelectedMapping(null);
          setReviewReason('');
        }}
        confirmationReason={{
          value: pendingAttempt ? pendingAttempt.input.reason || '' : reviewReason,
          onChange: (reason) => {
            if (!pendingAttemptRef.current) setReviewReason(reason);
          },
          label: reviewDecision === 'APPROVE' ? 'Ghi chú duyệt' : 'Lý do bắt buộc',
          minLength: reviewDecision === 'APPROVE' ? 0 : 5,
        }}
      />
    </div>
  );
}
