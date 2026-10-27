'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  GitCompare,
  History,
  ShieldCheck,
  Undo2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { ConfirmDialog } from '@/components/ui/dialog';
import { compareSubmissionSnapshots } from '@/lib/creator/creator-submission-snapshot';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';
import { FrozenLessonMediaPreview } from './frozen-lesson-media-preview';
import type { CourseReviewSubmissionDto } from '@/app/actions/creator-course';
import {
  reviewAdminCourseSubmissionAction,
  publishApprovedCourseSubmissionAction,
} from '@/app/actions/creator-course';

interface CreatorSubmissionReviewProps {
  submission: CourseReviewSubmissionDto;
  liveVersion?: Record<string, unknown> | null;
  previousSubmissions?: Array<{
    id: string;
    revision: number;
    status: string;
    reason: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
  onRefresh: () => Promise<void>;
}

export function CreatorSubmissionReview({
  submission,
  liveVersion,
  previousSubmissions,
  onRefresh,
}: CreatorSubmissionReviewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'diff' | 'preview' | 'audit'>('diff');
  const [reviewing, setReviewing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [reason, setReason] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showChangesDialog, setShowChangesDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const course = submission.course;
  const version = submission.courseVersion;
  const commandRef = useRef<{ payload: string; commandId: string } | null>(null);
  const commandIdFor = (payload: unknown) => {
    const key = JSON.stringify(payload);
    if (commandRef.current?.payload !== key) commandRef.current = { payload: key, commandId: crypto.randomUUID() };
    return commandRef.current.commandId;
  };
  const changes = version ? compareSubmissionSnapshots(liveVersion ?? null, version) : [];

  const handleReview = async (decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT') => {
    setActionError(null);
    setActionSuccess(null);
    setReviewing(true);
    try {
      const trimmedReason = reason.trim();
      const result = await reviewAdminCourseSubmissionAction(submission.id, {
        commandId: commandIdFor({ submissionId: submission.id, revision: submission.revision, decision, reason: trimmedReason }),
        decision,
        reason: decision === 'APPROVE' ? trimmedReason || 'Đã kiểm tra và phê duyệt bản gửi' : trimmedReason,
        expectedRevision: submission.revision,
        sourceFingerprint: submission.sourceFingerprint,
      });

      if (!result.success) {
        setActionError(result.message || 'Thao tác xét duyệt thất bại.');
        return false;
      }

      setActionSuccess(`Bản gửi đã được xử lý thành công: ${decision}.`);
      setShowApproveDialog(false);
      setShowChangesDialog(false);
      setShowRejectDialog(false);
      setReason('');
      await onRefresh();
      return true;
    } catch {
      setActionError('Lỗi kết nối khi gửi kết quả xét duyệt.');
      return false;
    } finally {
      setReviewing(false);
    }
  };

  const handlePublish = async () => {
    if (!course) return false;
    setActionError(null);
    setActionSuccess(null);
    setPublishing(true);
    try {
      const result = await publishApprovedCourseSubmissionAction(course.id, submission.id, {
        commandId: commandIdFor({ submissionId: submission.id, revision: submission.revision, operation: 'publish' }),
        expectedRevision: submission.revision,
        expectedSourceFingerprint: submission.sourceFingerprint,
      });
      if (!result.success) {
        setActionError(result.message || 'Xuất bản khóa học thất bại.');
        return false;
      }
      setActionSuccess('Khóa học đã được xuất bản chính thức lên hệ thống NexEdu!');
      setShowPublishDialog(false);
      await onRefresh();
      return true;
    } catch {
      setActionError('Lỗi kết nối khi thực hiện lệnh xuất bản.');
      return false;
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Back button & Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push('/admin/courses')}
            className="mb-2 -ml-3 h-8 px-3 text-xs"
          >
            <ArrowLeft className="mr-1.5 size-3.5" /> Quay lại danh sách duyệt
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-foreground">
              {course?.title || 'Xét duyệt khóa học'}
            </h1>
            <StatusBadge
              status={submission.status}
              customLabel={
                submission.status === 'SUBMITTED'
                  ? 'Đang chờ duyệt'
                  : submission.status === 'APPROVED'
                  ? 'Đã duyệt'
                  : submission.status === 'CHANGES_REQUESTED'
                  ? 'Yêu cầu sửa'
                  : submission.status === 'REJECTED'
                  ? 'Đã từ chối'
                  : submission.status
              }
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Bản nháp r{submission.revision} · Người gửi: {submission.submittedBy} · Thời gian:{' '}
            {new Date(submission.createdAt).toLocaleString('vi-VN')}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {submission.status === 'SUBMITTED' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs text-amber-600 hover:bg-amber-50"
                onClick={() => {
                  setReason('');
                  setShowChangesDialog(true);
                }}
              >
                <Undo2 className="mr-1.5 size-3.5" />
                Yêu cầu chỉnh sửa
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs text-destructive hover:bg-destructive/10"
                onClick={() => {
                  setReason('');
                  setShowRejectDialog(true);
                }}
              >
                <XCircle className="mr-1.5 size-3.5" />
                Từ chối
              </Button>
              <Button
                type="button"
                size="sm"
                className="font-bold text-xs"
                onClick={() => {
                  setReason('Đã kiểm tra và phê duyệt bản gửi');
                  setShowApproveDialog(true);
                }}
              >
                <CheckCircle2 className="mr-1.5 size-3.5" />
                Duyệt bản gửi
              </Button>
            </>
          )}

          {submission.status === 'APPROVED' && (
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
              onClick={() => setShowPublishDialog(true)}
            >
              <ShieldCheck className="mr-1.5 size-3.5" />
              Xuất bản bản đã duyệt
            </Button>
          )}
        </div>
      </div>

      {actionError && <StatusMessage type="error" message={actionError} />}
      {actionSuccess && <StatusMessage type="success" message={actionSuccess} />}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
        <Button
          type="button"
          variant={activeTab === 'diff' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('diff')}
        >
          <GitCompare className="mr-1.5 size-3.5" />
          So sánh nội dung (Diff)
        </Button>
        <Button
          type="button"
          variant={activeTab === 'preview' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('preview')}
        >
          <Eye className="mr-1.5 size-3.5" />
          Xem trước (Preview)
        </Button>
        <Button
          type="button"
          variant={activeTab === 'audit' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('audit')}
        >
          <History className="mr-1.5 size-3.5" />
          Nhật ký kiểm duyệt (Audit)
        </Button>
      </div>

      {/* Tab Content */}
      {activeTab === 'diff' && (
        <Card className="glass-panel rounded-2xl border-border/70">
          <CardHeader>
            <CardTitle className="text-base font-bold">Nội dung đóng băng trong bản gửi</CardTitle>
            <CardDescription className="text-xs">
              Các thông tin được chụp lại bất biến tại thời điểm gửi duyệt (Snapshot).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-xl border border-border/70 p-4 sm:grid-cols-2">
              <div>
                <span className="font-semibold text-muted-foreground">Tên khóa học:</span>
                <p className="mt-0.5 text-sm font-bold text-foreground">{version?.title || '-'}</p>
              </div>
              <div>
                <span className="font-semibold text-muted-foreground">Mức giá đề xuất:</span>
                <p className="mt-0.5 text-sm font-bold text-foreground">
                  {Number(version?.price || 0) === 0
                    ? 'Miễn phí (0 ₫)'
                    : `${Number(version?.price || 0).toLocaleString('vi-VN')} ₫`}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="font-semibold text-muted-foreground">Mã băm nội dung (Content Hash):</span>
                <p className="mt-0.5 break-all font-mono text-xs text-muted-foreground">
                  {submission.sourceFingerprint}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3" aria-label="So sánh bản gửi đã đóng băng">
              {!liveVersion && <p className="text-muted-foreground">Lần đầu xuất bản; toàn bộ nội dung bên dưới là bản gửi duyệt.</p>}
              {changes.length === 0 ? <p>Không có thay đổi nội dung so với bản đang phát hành.</p> : changes.map(change => (
                <details key={change.field} className="rounded-xl border border-border p-3">
                  <summary className="cursor-pointer font-semibold">{change.field}</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div><p className="font-semibold">Đang phát hành</p><pre className="whitespace-pre-wrap break-words text-xs">{change.before}</pre></div>
                    <div><p className="font-semibold">Bản gửi duyệt</p><pre className="whitespace-pre-wrap break-words text-xs">{change.after}</pre></div>
                  </div>
                </details>
              ))}
            </div>

            {/* Sections & Lessons Structure */}
            {version?.sections && version.sections.length > 0 && (
              <div className="space-y-2 pt-2">
                <h4 className="font-semibold text-foreground">
                  Cấu trúc bài học ({version.sections.length} chương)
                </h4>
                <div className="space-y-2">
                  {version.sections.map((section) => (
                    <div key={section.id} className="rounded-xl border border-border/60 bg-muted/20 p-3">
                      <p className="font-semibold text-foreground">
                        Chương {section.order + 1}: {section.title}
                      </p>
                      <ul className="mt-2 space-y-1 pl-4 text-muted-foreground">
                        {section.lessons.map((lesson) => (
                          <li key={lesson.id} className="list-disc">
                            {lesson.title}{' '}
                            <span className="text-[11px] opacity-80">
                              · [{lesson.type}] {lesson.isFree ? '(Miễn phí xem trước)' : '(Yêu cầu ghi danh)'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'preview' && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <CardTitle className="text-base font-bold">Xem trước như học viên</CardTitle>
            <CardDescription className="text-xs">
              Nội dung của đúng phiên bản đã gửi duyệt. Nội dung đang phát hành giữ nguyên cho đến khi xuất bản.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="rounded-xl border border-border/80 bg-background/80 p-5 space-y-3">
              <h2 className="text-lg font-bold text-foreground">{version?.title}</h2>
              {version?.thumbnail && (
                <div className="overflow-hidden rounded-lg border border-border/60 max-w-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={version.thumbnail} alt={version.title} className="h-40 w-full object-cover" />
                </div>
              )}
              <p className="text-muted-foreground">
                Khóa học bao gồm {version?.sections?.reduce((sum, s) => sum + s.lessons.length, 0) || 0} bài học.
              </p>
              <p className="whitespace-pre-wrap text-sm">{version?.description}</p>
              {version?.sections.map(section => (
                <section key={section.id} className="flex flex-col gap-3">
                  <h3 className="text-base font-semibold">{section.title}</h3>
                  {section.lessons.map(lesson => (
                    <article key={lesson.id} className="rounded-xl border border-border p-3">
                      <h4 className="font-semibold">{lesson.title} · {lesson.type}</h4>
                      {lesson.type === 'VIDEO' ? (
                        <>
                          <FrozenLessonMediaPreview lesson={lesson} />
                          {lesson.content && <LessonReading content={lesson.content} />}
                        </>
                      ) : lesson.content ? <LessonReading content={lesson.content} /> : <p>Lesson content is unavailable in this submission.</p>}
                    </article>
                  ))}
                </section>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'audit' && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <CardTitle className="text-base font-bold">Lịch sử và nhật ký kiểm duyệt</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-border/60 p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Người gửi:</span>
                <span className="text-muted-foreground">{submission.submittedBy}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="font-semibold text-foreground">Thời điểm gửi:</span>
                <span className="text-muted-foreground">
                  {new Date(submission.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              {submission.reviewedBy && (
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-semibold text-foreground">Người kiểm duyệt:</span>
                  <span className="text-muted-foreground">{submission.reviewedBy}</span>
                </div>
              )}
              {submission.reason && (
                <div className="mt-3 rounded-lg bg-muted/40 p-3">
                  <span className="font-semibold text-foreground">Ghi chú quyết định:</span>
                  <p className="mt-1 text-muted-foreground">{submission.reason}</p>
                </div>
              )}
            </div>

            {previousSubmissions && previousSubmissions.length > 0 && (
              <div className="space-y-2 pt-3">
                <h4 className="font-semibold text-foreground">
                  Các lần gửi duyệt trước ({previousSubmissions.length})
                </h4>
                <div className="space-y-2">
                  {previousSubmissions.map((prev) => (
                    <div
                      key={prev.id}
                      className="rounded-xl border border-border/60 p-3 bg-muted/20 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground">Bản nháp r{prev.revision}</span>
                          <StatusBadge status={prev.status} />
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {new Date(prev.createdAt).toLocaleString('vi-VN')}
                          {prev.reviewedBy && ` · Duyệt bởi: ${prev.reviewedBy}`}
                        </p>
                        {prev.reason && (
                          <p className="mt-1 text-[11px] text-muted-foreground italic">
                            &quot;{prev.reason}&quot;
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        isOpen={showApproveDialog}
        title="Duyệt bản gửi khóa học"
        message={`Bạn có chắc muốn phê duyệt bản gửi "${course?.title}" (r${submission.revision})? Sau khi duyệt, bạn hoặc Admin khác có thể thực hiện lệnh xuất bản.`}
        confirmLabel={reviewing ? 'Đang duyệt…' : 'Phê duyệt'}
        variant="default"
        loading={reviewing}
        onConfirm={() => handleReview('APPROVE')}
        onClose={() => setShowApproveDialog(false)}
        confirmationReason={{
          value: reason,
          onChange: setReason,
          label: 'Ghi chú phê duyệt',
          minLength: 5,
        }}
      />

      <ConfirmDialog
        isOpen={showChangesDialog}
        title="Yêu cầu tác giả chỉnh sửa"
        message="Nêu rõ nội dung tác giả cần sửa đổi trước khi gửi duyệt lại:"
        confirmLabel={reviewing ? 'Đang gửi…' : 'Gửi yêu cầu'}
        variant="danger"
        loading={reviewing}
        onConfirm={() => handleReview('REQUEST_CHANGES')}
        onClose={() => {
          setShowChangesDialog(false);
          setReason('');
        }}
        confirmationReason={{
          value: reason,
          onChange: setReason,
          label: 'Lý do yêu cầu sửa đổi (bắt buộc)',
          minLength: 5,
        }}
      />

      <ConfirmDialog
        isOpen={showRejectDialog}
        title="Từ chối bản gửi"
        message="Nêu rõ lý do từ chối bản gửi khóa học:"
        confirmLabel={reviewing ? 'Đang từ chối…' : 'Từ chối bản gửi'}
        variant="danger"
        loading={reviewing}
        onConfirm={() => handleReview('REJECT')}
        onClose={() => {
          setShowRejectDialog(false);
          setReason('');
        }}
        confirmationReason={{
          value: reason,
          onChange: setReason,
          label: 'Lý do từ chối (bắt buộc)',
          minLength: 5,
        }}
      />

      <ConfirmDialog
        isOpen={showPublishDialog}
        title="Xuất bản khóa học đã duyệt"
        message={`Xác nhận xuất bản "${course?.title}" lên hệ thống công khai của NexEdu? Khóa học sẽ hiển thị ngay cho học viên.`}
        confirmLabel={publishing ? 'Đang xuất bản…' : 'Xuất bản ngay'}
        variant="default"
        loading={publishing}
        onConfirm={handlePublish}
        onClose={() => setShowPublishDialog(false)}
      />
    </div>
  );
}
