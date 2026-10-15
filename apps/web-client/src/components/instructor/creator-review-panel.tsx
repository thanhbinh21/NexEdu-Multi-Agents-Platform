'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  Send,
  Undo2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import type { CourseReviewSubmissionDto } from '@/app/actions/creator-course';
import { submitCourseForReviewAction, withdrawCourseSubmissionAction } from '@/app/actions/creator-course';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';

interface ReadinessItem {
  id: string;
  label: string;
  ready: boolean;
  hint?: string;
}

interface CreatorReviewPanelProps {
  courseId: string;
  courseTitle: string;
  draftRevision: number;
  activeSubmission: CourseReviewSubmissionDto | null;
  submissions: CourseReviewSubmissionDto[];
  readinessItems: ReadinessItem[];
  promiseInput: {
    outcomes: string[];
    targetLearners: string[];
    prerequisites: string[];
    workload: string;
    guidedLearningMinutes?: number | null;
    optionalPracticeMinutes?: number | null;
    language: string;
    completionSummary: string;
    accessibilitySummary?: string;
  };
  thumbnail?: string;
  onRefresh: () => Promise<void>;
  onSubmit?: () => Promise<boolean | void>;
  completionMode?: 'CONTENT_ONLY' | 'ASSESSED';
  requiredAssessmentKeys?: string[];
  outcomeMappings?: unknown[];
}

export function CreatorReviewPanel(props: CreatorReviewPanelProps) {
  const actorId = useAppSelector((state) => state.auth.user?.id);
  return <CreatorReviewPanelPage key={`${actorId || 'unresolved'}:${props.courseId}`} actorId={actorId} {...props} />;
}

function CreatorReviewPanelPage({
  courseId,
  courseTitle,
  draftRevision,
  activeSubmission,
  submissions,
  readinessItems,
  promiseInput,
  thumbnail,
  onRefresh,
  onSubmit,
  completionMode,
  requiredAssessmentKeys,
  outcomeMappings,
  actorId,
}: CreatorReviewPanelProps & { actorId?: string }) {
  const withdrawalStorageKey = actorId && activeSubmission
    ? `creator-withdrawal-${actorId}-${activeSubmission.id}`
    : null;
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [showWithdrawDialog, setShowWithdrawDialog] = useState(false);
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingWithdrawal, setPendingWithdrawal] = useState<{
    commandId: string;
    submissionId: string;
    reason: string;
    expectedRevision: number;
  } | null>(null);
  const pendingWithdrawalRef = useRef<typeof pendingWithdrawal>(null);
  const withdrawalInFlightRef = useRef(false);

  useEffect(() => {
    return scheduleTask(() => {
      if (!withdrawalStorageKey || !activeSubmission) return;
      if (activeSubmission.status !== 'SUBMITTED') {
        window.localStorage.removeItem(withdrawalStorageKey);
        pendingWithdrawalRef.current = null;
        setPendingWithdrawal(null);
        return;
      }
      try {
        const stored = JSON.parse(window.localStorage.getItem(withdrawalStorageKey) || 'null') as typeof pendingWithdrawal;
        if (stored?.commandId && stored.submissionId === activeSubmission.id) {
          pendingWithdrawalRef.current = stored;
          setPendingWithdrawal(stored);
          setWithdrawReason(stored.reason);
          setShowWithdrawDialog(true);
        }
      } catch {
        window.localStorage.removeItem(withdrawalStorageKey);
      }
    });
  }, [withdrawalStorageKey, activeSubmission]);

  const allReady = readinessItems.every((item) => item.ready);

  const handleSubmit = async () => {
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      if (onSubmit) {
        const submitted = await onSubmit();
        if (submitted === false) return;
        setShowSubmitDialog(false);
        setActionSuccess('Bản nháp đã được gửi duyệt thành công.');
        return;
      }
      const result = await submitCourseForReviewAction(courseId, {
        expectedRevision: draftRevision,
        publishInput: {
          promise: promiseInput,
          completionMode: completionMode || 'CONTENT_ONLY',
          requiredAssessmentKeys: requiredAssessmentKeys || [],
          outcomeMappings: outcomeMappings || [],
          thumbnail: thumbnail || undefined,
        },
      });
      if (!result.success) {
        setActionError(result.message || 'Không thể gửi bản nháp để duyệt.');
        return;
      }
      setActionSuccess('Bản nháp đã được gửi duyệt thành công. Bản nháp đã được khóa để Admin kiểm tra.');
      setShowSubmitDialog(false);
      await onRefresh();
    } catch {
      setActionError('Đã xảy ra lỗi kết nối khi gửi bản nháp.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!activeSubmission) return;
    if (withdrawalInFlightRef.current) return false;
    if (!withdrawReason.trim() || withdrawReason.trim().length < 5) {
      setActionError('Vui lòng nêu lý do rút bản gửi (ít nhất 5 ký tự).');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    withdrawalInFlightRef.current = true;
    setWithdrawing(true);
    try {
      let attempt = pendingWithdrawalRef.current;
      if (!attempt) {
        attempt = {
          commandId: crypto.randomUUID(),
          submissionId: activeSubmission.id,
          reason: withdrawReason.trim(),
          expectedRevision: activeSubmission.revision,
        };
        pendingWithdrawalRef.current = attempt;
        setPendingWithdrawal(attempt);
        if (withdrawalStorageKey) window.localStorage.setItem(withdrawalStorageKey, JSON.stringify(attempt));
      }
      const result = await withdrawCourseSubmissionAction(attempt.submissionId, {
        commandId: attempt.commandId,
        reason: attempt.reason,
        expectedRevision: attempt.expectedRevision,
      });
      if (!result.success) {
        if (result.code >= 400 && result.code < 500) {
          pendingWithdrawalRef.current = null;
          setPendingWithdrawal(null);
          if (withdrawalStorageKey) window.localStorage.removeItem(withdrawalStorageKey);
        }
        setActionError(result.message || 'Không thể rút bản gửi.');
        return false;
      }
      pendingWithdrawalRef.current = null;
      setPendingWithdrawal(null);
      if (withdrawalStorageKey) window.localStorage.removeItem(withdrawalStorageKey);
      setActionSuccess('Đã rút bản gửi duyệt thành công. Bản nháp hiện đã mở khóa để chỉnh sửa.');
      setShowWithdrawDialog(false);
      setWithdrawReason('');
      await onRefresh();
    } catch {
      setActionError('Kết quả rút chưa xác nhận. Thử lại sẽ dùng cùng lý do và phiên bản.');
      return false;
    } finally {
      withdrawalInFlightRef.current = false;
      setWithdrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      {actionError && <StatusMessage type="error" message={actionError} />}
      {actionSuccess && <StatusMessage type="success" message={actionSuccess} />}
      {pendingWithdrawal && (
        <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
          Kết quả rút chưa được xác nhận. Xác nhận lại sẽ gửi cùng yêu cầu rút.
        </div>
      )}

      {/* Trạng thái duyệt hiện tại */}
      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold">Trạng thái kiểm duyệt</CardTitle>
              <CardDescription className="text-xs">
                Quy trình xét duyệt chuẩn bảo đảm chất lượng và tính nguyên bản trước khi xuất bản lên hệ thống.
              </CardDescription>
            </div>
            {activeSubmission ? (
              <StatusBadge
                status={activeSubmission.status}
                customLabel={
                  activeSubmission.status === 'SUBMITTED'
                    ? 'Đang chờ Admin duyệt'
                    : activeSubmission.status === 'APPROVED'
                    ? 'Đã phê duyệt'
                    : activeSubmission.status === 'CHANGES_REQUESTED'
                    ? 'Cần chỉnh sửa'
                    : activeSubmission.status === 'REJECTED'
                    ? 'Bị từ chối'
                    : activeSubmission.status
                }
              />
            ) : (
              <StatusBadge status="DRAFT" customLabel="Chưa gửi duyệt" />
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeSubmission && activeSubmission.status === 'SUBMITTED' && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs text-foreground">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="space-y-1">
                  <p className="font-semibold text-primary">
                    Bản nháp r{activeSubmission.revision} đã gửi duyệt lúc{' '}
                    {new Date(activeSubmission.createdAt).toLocaleString('vi-VN')}
                  </p>
                  <p className="text-muted-foreground">
                    Trong thời gian chờ duyệt, bản nháp được khóa để bảo toàn nội dung gửi. Nếu cần sửa gấp, bạn có thể rút bản gửi bất kỳ lúc nào.
                  </p>
                  <div className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-lg text-xs"
                      onClick={() => setShowWithdrawDialog(true)}
                    >
                      <Undo2 className="mr-1.5 size-3.5" />
                      Rút bản gửi
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubmission && activeSubmission.status === 'CHANGES_REQUESTED' && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div className="space-y-1.5">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                    Admin yêu cầu chỉnh sửa (nhận xét lúc{' '}
                    {activeSubmission.reviewedAt
                      ? new Date(activeSubmission.reviewedAt).toLocaleString('vi-VN')
                      : 'vừa qua'}
                    ):
                  </p>
                  <div className="rounded-lg bg-background p-3 text-foreground shadow-2xs">
                    {activeSubmission.reason || 'Không có lý do chi tiết.'}
                  </div>
                  <p className="text-muted-foreground">
                    Hãy điều chỉnh nội dung theo nhận xét, sau đó gửi duyệt lại bản nháp mới.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSubmission && activeSubmission.status === 'REJECTED' && (
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs">
              <div className="flex items-start gap-3">
                <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div className="space-y-1.5">
                  <p className="font-semibold text-destructive">Bản gửi đã bị từ chối:</p>
                  <div className="rounded-lg bg-background p-3 text-foreground shadow-2xs">
                    {activeSubmission.reason || 'Nội dung không đáp ứng tiêu chuẩn cộng đồng.'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubmission && activeSubmission.status === 'APPROVED' && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <div className="space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Bản gửi đã được phê duyệt!
                  </p>
                  <p className="text-muted-foreground">
                    Admin sẽ tiến hành lệnh xuất bản để khóa học hiển thị công khai trên Roadmap.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Checklist sẵn sàng gửi duyệt */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tiêu chí sẵn sàng gửi duyệt
            </h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {readinessItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                    item.ready
                      ? 'border-emerald-500/20 bg-emerald-500/5 text-foreground'
                      : 'border-border/60 bg-muted/30 text-muted-foreground'
                  }`}
                >
                  {item.ready ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  )}
                  <div className="space-y-0.5">
                    <p className={`font-medium ${item.ready ? 'text-foreground' : ''}`}>{item.label}</p>
                    {item.hint && <p className="text-[11px] opacity-80">{item.hint}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Nút gửi duyệt */}
          {(!activeSubmission || ['CHANGES_REQUESTED', 'REJECTED', 'WITHDRAWN'].includes(activeSubmission.status)) && (
            <div className="pt-2">
              <Button
                type="button"
                className="w-full sm:w-auto font-bold shadow-xs"
                disabled={!allReady || submitting}
                onClick={() => setShowSubmitDialog(true)}
              >
                <Send className="mr-2 size-4" />
                Gửi xét duyệt bản nháp (r{draftRevision})
              </Button>
              {!allReady && (
                <p className="mt-2 text-xs text-muted-foreground">
                  * Hoàn tất tất cả các tiêu chí trong danh sách trên để mở tính năng gửi xét duyệt.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lịch sử xét duyệt */}
      {submissions.length > 0 && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="size-4 text-primary" />
              <CardTitle className="text-base font-bold">Lịch sử xét duyệt</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border/60">
              {submissions.map((sub) => (
                <div key={sub.id} className="py-3 text-xs first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">Bản nháp r{sub.revision}</span>
                      <StatusBadge
                        status={sub.status}
                        customLabel={
                          sub.status === 'SUBMITTED'
                            ? 'Chờ duyệt'
                            : sub.status === 'APPROVED'
                            ? 'Đã duyệt'
                            : sub.status === 'CHANGES_REQUESTED'
                            ? 'Yêu cầu sửa'
                            : sub.status === 'REJECTED'
                            ? 'Từ chối'
                            : sub.status === 'WITHDRAWN'
                            ? 'Đã rút'
                            : sub.status
                        }
                      />
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(sub.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  {sub.reason && (
                    <p className="mt-1.5 rounded-lg bg-muted/40 p-2.5 text-foreground/90">
                      Ghi chú: {sub.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Dialog xác nhận gửi duyệt */}
      <ConfirmDialog
        isOpen={showSubmitDialog}
        title="Gửi khóa học để xét duyệt"
        message={`Bạn có chắc muốn gửi "${courseTitle}" (bản nháp r${draftRevision}) cho ban quản trị? Nội dung sẽ được đóng băng trong thời gian kiểm duyệt.`}
        confirmLabel={submitting ? 'Đang gửi…' : 'Gửi xét duyệt'}
        variant="default"
        loading={submitting}
        onConfirm={handleSubmit}
        onClose={() => setShowSubmitDialog(false)}
      />

      {/* Dialog xác nhận rút bản gửi */}
      <ConfirmDialog
        isOpen={showWithdrawDialog}
        title="Rút bản gửi xét duyệt"
        message="Nêu rõ lý do bạn muốn rút bản gửi để lưu vết kiểm duyệt:"
        confirmLabel={withdrawing ? 'Đang rút…' : 'Xác nhận rút'}
        variant="danger"
        loading={withdrawing}
        onConfirm={handleWithdraw}
        onClose={() => {
          if (pendingWithdrawalRef.current) return;
          setShowWithdrawDialog(false);
          setWithdrawReason('');
        }}
        confirmationReason={{
          value: withdrawReason,
          onChange: (reason) => {
            if (!pendingWithdrawalRef.current) setWithdrawReason(reason);
          },
          label: 'Lý do rút bản gửi (bắt buộc)',
          minLength: 5,
        }}
      />
    </div>
  );
}
