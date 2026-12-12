'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import type {
  CreatorPracticeSubmissionDto,
  CreatorPracticeSubmissionQueueItemDto,
  CreatorPracticeSubmissionReviewStatus,
  CreatorPracticeSubmissionStatus,
} from '@lms/types';
import {
  getCreatorPracticeReviewHistoryAction,
  getCreatorPracticeSubmissionQueueAction,
  reviewCreatorPracticeSubmissionAction,
} from '@/app/actions/creator-practice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { creatorPracticeReviewStatusLabel, creatorPracticeQueueReducer, initialCreatorPracticeQueueState } from '@/components/learning/lesson/creator-practice-state';
import { CreatorPracticeReviewDetail } from './creator-practice-review-detail';

const FILTERS: Array<{ status: CreatorPracticeSubmissionStatus; label: string }> = [
  { status: 'SUBMITTED', label: 'Chờ xem xét' },
  { status: 'PASSED', label: 'Đạt' },
  { status: 'NEEDS_REVISION', label: 'Cần làm lại' },
];

interface FailedQueueRequest {
  status: CreatorPracticeSubmissionStatus;
  cursor: string | null;
  append: boolean;
}

export function CreatorPracticeReviewQueue({ initialSubmissionId }: { initialSubmissionId?: string } = {}) {
  const [queue, dispatch] = useReducer(creatorPracticeQueueReducer, initialCreatorPracticeQueueState);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedQueueRequest | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{ submissionId: string; kind: 'success' | 'error'; message: string } | null>(null);
  const [previousAttempts, setPreviousAttempts] = useState<CreatorPracticeSubmissionDto[]>([]);
  const [historyLoadedForId, setHistoryLoadedForId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyRetryVersion, setHistoryRetryVersion] = useState(0);
  const queueRequestRef = useRef(0);
  const historyRequestRef = useRef(0);

  const selected = useMemo(() => queue.items.find((item) => item.id === queue.selectedId) ?? null, [queue.items, queue.selectedId]);
  const selectedReviewNotes = selected ? queue.reviewNotesBySubmissionId[selected.id] ?? '' : '';
  const historyLoading = Boolean(selected && selected.attemptNumber > 1 && historyLoadedForId !== selected.id);
  const selectedHistoryError = Boolean(selected && historyLoadedForId === selected.id && historyError);
  const selectedPreviousAttempts = selected && historyLoadedForId === selected.id ? previousAttempts : [];
  const selectedReviewError = selected && reviewFeedback?.kind === 'error' && reviewFeedback.submissionId === selected.id
    ? reviewFeedback.message : null;

  const loadQueue = useCallback(async (status: CreatorPracticeSubmissionStatus, cursor: string | null, append: boolean) => {
    const requestId = ++queueRequestRef.current;
    setFailedRequest(null);
    setLoading(!append);
    setLoadingMore(append);
    try {
      let result = await getCreatorPracticeSubmissionQueueAction({ status, cursor, limit: 25 });
      if (initialSubmissionId && !cursor && result.success) {
        const loaded = [...result.data.items];
        const seen = new Set<string>();
        while (result.success && result.data.nextCursor && !loaded.some(item => item.id === initialSubmissionId)) {
          const nextCursor = result.data.nextCursor;
          if (seen.has(nextCursor)) break;
          seen.add(nextCursor);
          result = await getCreatorPracticeSubmissionQueueAction({ status, cursor: nextCursor, limit: 25 });
          if (result.success) loaded.push(...result.data.items);
        }
        if (result.success) result = { ...result, data: { ...result.data, items: loaded } };
      }
      if (requestId !== queueRequestRef.current) return false;
      if (!result.success) {
        dispatch({ type: 'loadFailed' });
        setFailedRequest({ status, cursor, append });
        return false;
      }
      dispatch({ type: 'loaded', status, items: result.data.items, append });
      if (initialSubmissionId && result.data.items.some(item => item.id === initialSubmissionId)) dispatch({ type: 'selected', submissionId: initialSubmissionId });
      setNextCursor(result.data.nextCursor);
      setReviewFeedback(null);
      return true;
    } catch {
      if (requestId !== queueRequestRef.current) return false;
      dispatch({ type: 'loadFailed' });
      setFailedRequest({ status, cursor, append });
      return false;
    } finally {
      if (requestId === queueRequestRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [initialSubmissionId]);

  useEffect(() => {
    const timer = setTimeout(() => void loadQueue('SUBMITTED', null, false), 0);
    return () => {
      clearTimeout(timer);
      queueRequestRef.current += 1;
    };
  }, [loadQueue]);

  useEffect(() => {
    const submissionId = selected?.id ?? null;
    const attemptNumber = selected?.attemptNumber ?? 0;
    const requestId = ++historyRequestRef.current;
    if (!submissionId || attemptNumber <= 1) {
      return () => { historyRequestRef.current += 1; };
    }

    void getCreatorPracticeReviewHistoryAction(submissionId).then((result) => {
      if (requestId !== historyRequestRef.current) return;
      setHistoryLoadedForId(submissionId);
      if (!result.success) {
        setHistoryError(true);
        return;
      }
      setHistoryError(false);
      setPreviousAttempts(result.data.filter((item) => item.id !== submissionId && item.attemptNumber < attemptNumber));
    }).catch(() => {
      if (requestId === historyRequestRef.current) {
        setHistoryLoadedForId(submissionId);
        setHistoryError(true);
      }
    });
    return () => { historyRequestRef.current += 1; };
  }, [selected?.id, selected?.attemptNumber, historyRetryVersion]);

  const review = async (status: CreatorPracticeSubmissionReviewStatus) => {
    if (!selected || reviewing || loading) return;
    const notes = selectedReviewNotes.trim();
    if (status === 'NEEDS_REVISION' && !notes) {
      setReviewFeedback({ submissionId: selected.id, kind: 'error', message: 'Thêm ghi chú cho học viên trước khi yêu cầu làm lại.' });
      return;
    }

    setReviewing(true);
    setReviewFeedback(null);
    try {
      const result = await reviewCreatorPracticeSubmissionAction(selected.id, {
        status,
        reviewNotes: notes || undefined,
        expectedUpdatedAt: selected.updatedAt,
      });
      if (!result.success) {
        if (result.reason === 'CONFLICT') {
          const refreshed = await loadQueue(queue.status, null, false);
          const message = refreshed
            ? 'Bài nộp đã được cập nhật. Danh sách đã được làm mới; hãy kiểm tra lại trước khi phản hồi.'
            : 'Bài nộp đã được cập nhật. Chưa tải lại được danh sách; hãy thử tải lại trước khi tiếp tục.';
          setReviewFeedback({ submissionId: selected.id, kind: 'error', message });
          return;
        }
        setReviewFeedback({ submissionId: selected.id, kind: 'error', message: 'Chưa lưu được phản hồi. Ghi chú đang soạn vẫn được giữ; hãy thử lại.' });
        return;
      }

      queueRequestRef.current += 1;
      setLoading(false);
      setLoadingMore(false);
      setFailedRequest(null);
      const updatedItem: CreatorPracticeSubmissionQueueItemDto = { ...selected, ...result.data };
      dispatch({ type: 'reviewed', item: updatedItem });
      window.dispatchEvent(new Event('creator:work-updated'));
      setReviewFeedback({ submissionId: selected.id, kind: 'success', message: `Đã lưu phản hồi: ${creatorPracticeReviewStatusLabel(status)}.` });
    } catch {
      setReviewFeedback({ submissionId: selected.id, kind: 'error', message: 'Chưa lưu được phản hồi. Ghi chú đang soạn vẫn được giữ; hãy thử lại.' });
    } finally {
      setReviewing(false);
    }
  };

  const retryFailedRequest = () => {
    if (failedRequest) void loadQueue(failedRequest.status, failedRequest.cursor, failedRequest.append);
    else void loadQueue(queue.status, null, false);
  };

  return (
    <Card className="rounded-2xl border-white/60 bg-white/70 shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-primary"><ClipboardCheck className="size-5" aria-hidden="true" /><h2 className="text-lg font-semibold text-slate-900">Bài thực hành của học viên</h2></div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadQueue(queue.status, null, false)} disabled={loading || reviewing}>
            <RefreshCw aria-hidden="true" /> Tải lại
          </Button>
        </div>
        <CardDescription>Đọc bài làm và phản hồi bằng trạng thái cùng ghi chú, không có điểm số.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="group" aria-label="Lọc bài thực hành" className="flex flex-wrap gap-2">
          {FILTERS.map(({ status, label }) => (
            <Button key={status} type="button" size="sm" variant={queue.status === status ? 'secondary' : 'outline'} aria-pressed={queue.status === status} onClick={() => void loadQueue(status, null, false)} disabled={reviewing}>
              {label}
            </Button>
          ))}
        </div>
        {loading ? <p role="status" className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground" aria-busy="true">Đang tải bài nộp…</p> : null}
        {queue.loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="text-destructive">Chưa tải được danh sách bài nộp. Các ghi chú đang soạn vẫn được giữ.</p>
            <Button type="button" size="sm" variant="outline" onClick={retryFailedRequest} disabled={reviewing}>Thử tải lại</Button>
          </div>
        ) : null}
        {reviewFeedback?.kind === 'success' ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{reviewFeedback.message}</p> : null}
        {reviewFeedback?.kind === 'error' && reviewFeedback.submissionId !== selected?.id ? <p className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive" role="alert">{reviewFeedback.message}</p> : null}

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(14rem,0.8fr)_minmax(0,1.8fr)]">
          <section className="min-w-0 space-y-2" aria-label="Bài nộp chờ xem xét">
            {!loading && !queue.loadError && queue.items.length === 0 ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Chưa có bài nộp ở trạng thái này.</p> : null}
            <ul className="space-y-2">
              {queue.items.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={selected?.id === item.id} onClick={() => dispatch({ type: 'selected', submissionId: item.id })} className={`w-full min-w-0 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected?.id === item.id ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/40'}`}>
                    <p className="truncate text-sm font-bold">{item.practiceTitle}</p>
                    <p className="mt-1 break-words text-xs text-muted-foreground">{item.learnerName || 'Học viên'} · Lần gửi {item.attemptNumber}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-700">{item.status === 'SUBMITTED' ? 'Chờ xem xét' : creatorPracticeReviewStatusLabel(item.status)}</p>
                  </button>
                </li>
              ))}
            </ul>
            {nextCursor && !queue.loadError ? <Button type="button" variant="outline" className="w-full" loading={loadingMore} disabled={loadingMore || loading || reviewing} onClick={() => void loadQueue(queue.status, nextCursor, true)}>Tải thêm</Button> : null}
          </section>

          {selected ? (
            <CreatorPracticeReviewDetail
              item={selected}
              reviewNotes={selectedReviewNotes}
              reviewError={selectedReviewError}
              busy={reviewing || loading}
              previousAttempts={selectedPreviousAttempts}
              historyLoading={historyLoading}
              historyError={selectedHistoryError}
              onReviewNotesChange={(value) => {
                dispatch({ type: 'notesChanged', submissionId: selected.id, value });
                if (reviewFeedback?.submissionId === selected.id && reviewFeedback.kind === 'error') setReviewFeedback(null);
              }}
              onReview={(status) => void review(status)}
              onRetryHistory={() => {
                setHistoryLoadedForId(null);
                setHistoryError(false);
                setHistoryRetryVersion((value) => value + 1);
              }}
            />
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
