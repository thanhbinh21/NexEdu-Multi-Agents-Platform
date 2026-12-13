'use client';

import { useId } from 'react';
import { ExternalLink } from 'lucide-react';
import type {
  CreatorPracticeSubmissionDto,
  CreatorPracticeSubmissionQueueItemDto,
  CreatorPracticeSubmissionReviewStatus,
  CreatorPracticeSubmissionStatus,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { creatorPracticeReviewStatusLabel } from '@/components/learning/lesson/creator-practice-state';

interface CreatorPracticeReviewDetailProps {
  item: CreatorPracticeSubmissionQueueItemDto;
  reviewNotes: string;
  reviewError: string | null;
  busy: boolean;
  previousAttempts: CreatorPracticeSubmissionDto[];
  historyLoading: boolean;
  historyError: boolean;
  onReviewNotesChange: (value: string) => void;
  onReview: (status: CreatorPracticeSubmissionReviewStatus) => void;
  onRetryHistory: () => void;
}

function submissionStatusLabel(status: CreatorPracticeSubmissionStatus) {
  return status === 'SUBMITTED' ? 'Chờ xem xét' : creatorPracticeReviewStatusLabel(status);
}

function safeHttpUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Thời gian chưa xác định' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function PreviousAttempt({ item }: { item: CreatorPracticeSubmissionDto }) {
  const link = safeHttpUrl(item.linkUrl);
  return (
    <li className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Lần gửi {item.attemptNumber} · {submissionStatusLabel(item.status)}</p>
        <p className="text-xs text-muted-foreground">{formatDate(item.submittedAt)}</p>
      </div>
      {item.textContent ? <p className="break-words whitespace-pre-wrap text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{item.textContent}</p> : null}
      {link ? <a className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={link} target="_blank" rel="noreferrer">Mở sản phẩm <ExternalLink aria-hidden="true" className="size-3.5" /></a> : null}
      {item.reviewNotes ? <p className="break-words whitespace-pre-wrap rounded-lg bg-amber-50 p-2.5 text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]"><span className="font-semibold">Góp ý của lần trước: </span>{item.reviewNotes}</p> : null}
    </li>
  );
}

export function CreatorPracticeReviewDetail({
  item,
  reviewNotes,
  reviewError,
  busy,
  previousAttempts,
  historyLoading,
  historyError,
  onReviewNotesChange,
  onReview,
  onRetryHistory,
}: CreatorPracticeReviewDetailProps) {
  const notesId = useId();
  const link = safeHttpUrl(item.linkUrl);

  return (
    <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <p className="text-xs font-semibold text-primary">{item.courseTitle} · {item.learnerName || 'Học viên'}</p>
        <h3 className="mt-1 text-base font-bold text-slate-900">{item.practiceTitle}</h3>
        <p className="mt-1 text-xs text-muted-foreground">Lần gửi {item.attemptNumber} · {formatDate(item.submittedAt)} · {submissionStatusLabel(item.status)}</p>
        <p className="mt-3 break-words whitespace-pre-wrap text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{item.prompt}</p>
      </div>

      {item.successCriteria.length > 0 && <div className="space-y-2 rounded-xl bg-slate-50 p-3">
        <h4 className="text-sm font-semibold text-slate-800">Tiêu chí tham khảo</h4>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {item.successCriteria.map((criterion, index) => <li className="break-words [overflow-wrap:anywhere]" key={`${index}-${criterion}`}>{criterion}</li>)}
        </ul>
      </div>}

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-slate-800">Bài làm</h4>
        {item.textContent ? <p className="break-words whitespace-pre-wrap rounded-lg border border-slate-200 p-3 text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{item.textContent}</p> : <p className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-muted-foreground">Học viên không gửi nội dung văn bản.</p>}
        {link ? <a className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={link} target="_blank" rel="noreferrer">Mở sản phẩm <ExternalLink aria-hidden="true" className="size-4" /></a> : null}
      </div>

      {item.attemptNumber > 1 ? (
        <section className="space-y-2 border-t border-slate-100 pt-4" aria-label="Các lần gửi trước">
          <h4 className="text-sm font-semibold text-slate-800">Các lần gửi trước</h4>
          {historyLoading ? <p className="text-sm text-muted-foreground" role="status">Đang tải lịch sử…</p> : null}
          {historyError ? <div className="flex flex-wrap items-center gap-3" role="alert"><p className="text-sm text-destructive">Chưa tải được các lần gửi trước.</p><Button type="button" size="sm" variant="outline" onClick={onRetryHistory}>Thử tải lại</Button></div> : null}
          {!historyLoading && !historyError && previousAttempts.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có lần gửi trước.</p> : null}
          {!historyLoading && !historyError && previousAttempts.length > 0 ? <ol className="space-y-2">{previousAttempts.map((attempt) => <PreviousAttempt key={attempt.id} item={attempt} />)}</ol> : null}
        </section>
      ) : null}

      {item.status === 'SUBMITTED' ? (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="space-y-1.5">
            <label htmlFor={notesId} className="block text-sm font-semibold text-slate-800">Ghi chú cho học viên</label>
            <textarea
              id={notesId}
              value={reviewNotes}
              onChange={(event) => onReviewNotesChange(event.target.value)}
              maxLength={5_000}
              aria-invalid={Boolean(reviewError)}
              aria-describedby={reviewError ? `${notesId}-error` : undefined}
              disabled={busy}
              className="min-h-24 w-full rounded-xl border border-input bg-white p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-slate-50"
              placeholder="Nêu điểm đã làm tốt hoặc điều cần bổ sung"
            />
            {reviewError ? <p id={`${notesId}-error`} className="text-sm text-destructive" role="alert">{reviewError}</p> : null}
          </div>
          <div role="group" aria-label="Phản hồi cho học viên" className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} loading={busy} onClick={() => onReview('PASSED')}>Đạt</Button>
            <Button type="button" disabled={busy} loading={busy} onClick={() => onReview('NEEDS_REVISION')}>Cần làm lại</Button>
          </div>
        </div>
      ) : item.reviewNotes ? (
        <p className="break-words whitespace-pre-wrap rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]"><span className="font-semibold">Góp ý đã gửi: </span>{item.reviewNotes}</p>
      ) : null}
    </div>
  );
}
