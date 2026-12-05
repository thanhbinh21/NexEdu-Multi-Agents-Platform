'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, useState, type ComponentPropsWithoutRef, type FormEvent } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import {
  creatorPracticeSubmissionInputSchema,
  type CreatorPracticeSubmissionDto,
} from '@lms/types';
import {
  createCreatorPracticeSubmissionAction,
  getCreatorPracticeSubmissionHistoryAction,
} from '@/app/actions/creator-practice';
import { Button } from '@/components/ui/button';
import {
  creatorPracticeSubmissionReducer,
  creatorPracticeSubmissionMatchesInput,
  getCreatorPracticeSubmissionIdempotencyKey,
  initialCreatorPracticeSubmissionState,
} from './creator-practice-state';

interface CreatorPracticeSubmissionFormProps {
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  practiceTitle: string;
  canSubmit: boolean;
}

function AnswerTextarea(props: ComponentPropsWithoutRef<'textarea'>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resize = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea || textarea.getBoundingClientRect().width === 0) return;
    textarea.style.height = '0px';
    const borderHeight = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + borderHeight}px`;
  }, []);

  useLayoutEffect(() => resize(), [resize, props.value]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || typeof ResizeObserver === 'undefined') return;
    let previousWidth = textarea.getBoundingClientRect().width;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.contentRect.width === previousWidth) return;
      previousWidth = entry.contentRect.width;
      resize();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [resize]);

  return <textarea {...props} ref={textareaRef} />;
}

function statusLabel(status: CreatorPracticeSubmissionDto['status']) {
  if (status === 'PASSED') return 'Đạt';
  if (status === 'NEEDS_REVISION') return 'Cần làm lại';
  return 'Đang chờ phản hồi';
}

function statusStyle(status: CreatorPracticeSubmissionDto['status']) {
  if (status === 'PASSED') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (status === 'NEEDS_REVISION') return 'border-amber-200 bg-amber-50 text-amber-900';
  return 'border-sky-200 bg-sky-50 text-sky-900';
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

export function CreatorPracticeSubmissionForm({
  courseId,
  courseVersionId,
  lessonVersionId,
  practiceKey,
  practiceTitle,
  canSubmit,
}: CreatorPracticeSubmissionFormProps) {
  const formId = useId();
  const [formState, dispatch] = useReducer(creatorPracticeSubmissionReducer, initialCreatorPracticeSubmissionState);
  const [history, setHistory] = useState<CreatorPracticeSubmissionDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState(canSubmit);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [recoveryAllowed, setRecoveryAllowed] = useState(false);
  const [otherAnswerConflict, setOtherAnswerConflict] = useState(false);
  const idempotencyKeyRef = useRef<ReturnType<typeof getCreatorPracticeSubmissionIdempotencyKey> | null>(null);
  const submissionInFlightRef = useRef(false);
  const historyRequestRef = useRef(0);

  const loadHistory = useCallback(async (): Promise<CreatorPracticeSubmissionDto[] | null> => {
    if (!canSubmit) return null;
    const requestId = ++historyRequestRef.current;
    setHistoryLoading(true);
    setHistoryError(false);
    try {
      const result = await getCreatorPracticeSubmissionHistoryAction({ courseId, practiceKey, courseVersionId, lessonVersionId });
      if (requestId !== historyRequestRef.current) return null;
      if (!result.success) {
        setHistoryError(true);
        return null;
      }
      setHistory(result.data);
      setHistoryLoaded(true);
      return result.data;
    } catch {
      if (requestId === historyRequestRef.current) setHistoryError(true);
      return null;
    } finally {
      if (requestId === historyRequestRef.current) setHistoryLoading(false);
    }
  }, [canSubmit, courseId, courseVersionId, lessonVersionId, practiceKey]);

  useEffect(() => {
    const timer = setTimeout(() => void loadHistory(), 0);
    return () => {
      clearTimeout(timer);
      historyRequestRef.current += 1;
    };
  }, [loadHistory]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionInFlightRef.current || !canSubmit) return;
    setValidationError(null);
    const validated = creatorPracticeSubmissionInputSchema.safeParse({
      courseVersionId,
      lessonVersionId,
      textContent: formState.draft.textContent.trim() || undefined,
      linkUrl: formState.draft.linkUrl.trim() || undefined,
    });
    if (!validated.success) {
      setValidationError('Nhập nội dung bài làm hoặc thêm đường dẫn sản phẩm hợp lệ trước khi gửi.');
      return;
    }
    let idempotency;
    try {
      idempotency = getCreatorPracticeSubmissionIdempotencyKey(idempotencyKeyRef.current, validated.data, () => globalThis.crypto.randomUUID());
    } catch {
      dispatch({ type: 'failed', message: 'Lượt gửi trước chưa được xác nhận. Hãy thử lại cùng nội dung trước.' });
      return;
    }
    idempotencyKeyRef.current = idempotency;
    submissionInFlightRef.current = true;
    setRecoveryAllowed(false);
    setOtherAnswerConflict(false);
    dispatch({ type: 'started' });
    const previousAttemptNumber = history.find(item => item.courseVersionId === courseVersionId && item.lessonVersionId === lessonVersionId)?.attemptNumber ?? 0;

    const retainOrRecoverSubmission = async () => {
      const refreshedHistory = await loadHistory();
      const latestRefreshed = refreshedHistory?.find(item => item.courseVersionId === courseVersionId && item.lessonVersionId === lessonVersionId);
      if (latestRefreshed && latestRefreshed.attemptNumber > previousAttemptNumber) {
        if (creatorPracticeSubmissionMatchesInput(validated.data, latestRefreshed)) {
          idempotencyKeyRef.current = null;
          dispatch({ type: 'succeeded', message: 'Đã gửi bài thực hành. Phản hồi sẽ hiển thị trong lịch sử bên dưới.' });
        } else {
          setOtherAnswerConflict(true);
          setRecoveryAllowed(refreshedHistory !== null);
          dispatch({ type: 'failed', message: 'Một bài làm khác đã được gửi cho bài thực hành này. Nội dung bạn nhập chưa được gửi và vẫn được giữ.' });
        }
        return;
      }
      setRecoveryAllowed(refreshedHistory !== null);
      dispatch({ type: 'failed', message: 'Chưa xác nhận được việc gửi bài. Nội dung đang được giữ; hãy thử lại cùng bài làm.' });
    };

    try {
      const result = await createCreatorPracticeSubmissionAction(courseId, practiceKey, validated.data, idempotency.key);
      if (!result.success) {
        await retainOrRecoverSubmission();
        return;
      }

      historyRequestRef.current += 1;
      setHistoryLoading(false);
      setHistoryError(false);
      setHistory((current) => [result.data, ...current.filter((item) => item.id !== result.data.id)]
        .sort((left, right) => right.submittedAt.localeCompare(left.submittedAt) || right.attemptNumber - left.attemptNumber));
      setHistoryLoaded(true);
      idempotencyKeyRef.current = null;
      setOtherAnswerConflict(false);
      setValidationError(null);
      dispatch({ type: 'succeeded', message: 'Đã gửi bài thực hành. Phản hồi sẽ hiển thị trong lịch sử bên dưới.' });
    } catch {
      await retainOrRecoverSubmission();
    } finally {
      submissionInFlightRef.current = false;
    }
  };

  const latestSubmission = history.find(item => item.courseVersionId === courseVersionId && item.lessonVersionId === lessonVersionId) ?? null;
  const showForm = !latestSubmission || latestSubmission.status === 'NEEDS_REVISION';
  const recoverPreviousAttempt = () => {
    idempotencyKeyRef.current = null;
    setRecoveryAllowed(false);
    setOtherAnswerConflict(false);
    setValidationError(null);
    dispatch({ type: 'recover' });
  };

  if (!canSubmit) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-muted-foreground">Ghi danh Content để nộp bài thực hành.</p>;
  }

  if (historyLoading && !historyLoaded) {
    return <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-muted-foreground" role="status" aria-busy="true">Đang tải lịch sử bài nộp…</p>;
  }

  if (historyError && !historyLoaded) {
    return (
      <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3" role="alert">
        <p className="text-sm text-destructive">Chưa tải được lịch sử bài nộp. Hãy thử lại trước khi gửi bài.</p>
        <Button type="button" size="sm" variant="outline" onClick={() => void loadHistory()}>Tải lại lịch sử</Button>
      </div>
    );
  }

  return (
    <section className="space-y-4 border-t border-slate-100 pt-4" aria-label={`Bài nộp: ${practiceTitle}`}>
      {formState.success ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{formState.success}</p> : null}
      {latestSubmission?.status === 'SUBMITTED' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
          <p className="text-sm text-sky-900" role="status">Bài làm đang chờ Creator phản hồi.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadHistory()} disabled={historyLoading || formState.isSubmitting}>Kiểm tra phản hồi mới</Button>
        </div>
      ) : null}
      {latestSubmission?.status === 'PASSED' ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">Bài thực hành đã được đánh dấu Đạt.</p>
      ) : null}
      {!showForm && formState.error ? <p className="break-words rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive [overflow-wrap:anywhere]" role="alert">{formState.error}</p> : null}
      {otherAnswerConflict && formState.retryLocked && !showForm ? (
        <section className="min-w-0 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3" aria-label="Bài làm chưa gửi">
          <h4 className="text-sm font-semibold text-amber-950">Nội dung bạn nhập vẫn được giữ</h4>
          {formState.draft.textContent ? <p className="break-words whitespace-pre-wrap text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]">{formState.draft.textContent}</p> : null}
          {formState.draft.linkUrl ? <p className="break-all text-sm leading-6 text-amber-950">{formState.draft.linkUrl}</p> : null}
          <p className="text-xs leading-5 text-amber-900">Bài làm này chưa được gửi. Hãy theo dõi phản hồi cho bài đang chờ trước khi gửi lại.</p>
        </section>
      ) : null}

      {showForm ? (
        <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-text`} className="block text-sm font-semibold text-slate-800">Nội dung bài làm</label>
            <AnswerTextarea
              id={`${formId}-text`}
              value={formState.draft.textContent}
              onChange={(event) => { dispatch({ type: 'fieldChanged', field: 'textContent', value: event.target.value }); setValidationError(null); }}
              maxLength={20_000}
              disabled={formState.isSubmitting || formState.retryLocked}
              aria-invalid={Boolean(validationError)}
              aria-describedby={`${formId}-help${validationError ? ` ${formId}-error` : ''}`}
              className="block min-h-28 w-full resize-none overflow-hidden rounded-xl border border-input bg-white p-3 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-slate-50"
              placeholder="Viết câu trả lời hoặc mô tả sản phẩm của bạn"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-link`} className="block text-sm font-semibold text-slate-800">Đường dẫn sản phẩm</label>
            <input
              id={`${formId}-link`}
              type="url"
              value={formState.draft.linkUrl}
              onChange={(event) => { dispatch({ type: 'fieldChanged', field: 'linkUrl', value: event.target.value }); setValidationError(null); }}
              maxLength={2_000}
              disabled={formState.isSubmitting || formState.retryLocked}
              aria-invalid={Boolean(validationError)}
              aria-describedby={`${formId}-help${validationError ? ` ${formId}-error` : ''}`}
              className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-slate-50"
              placeholder="https://…"
            />
          </div>
          <p id={`${formId}-help`} className="text-xs text-muted-foreground">Có thể gửi nội dung, đường dẫn sản phẩm hoặc cả hai. Creator sẽ phản hồi đạt hay cần làm lại, không có điểm số.</p>
          {validationError ? <p id={`${formId}-error`} className="text-sm text-destructive" role="alert">{validationError}</p> : null}
          {formState.error ? (
            <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3" role="alert">
              <p className="text-sm text-destructive">{formState.error}</p>
              {formState.retryLocked ? (
                <p className="text-xs text-muted-foreground">{otherAnswerConflict ? 'Bài làm này chưa được gửi. Hãy chờ phản hồi cho bài đã được gửi trước khi tiếp tục.' : 'Hãy thử gửi lại cùng bài làm trước. Chỉ sửa nội dung sau khi trạng thái đã được kiểm tra.'}</p>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {!otherAnswerConflict ? <Button type="submit" loading={formState.isSubmitting} disabled={formState.isSubmitting}>
              {!formState.isSubmitting ? <Send aria-hidden="true" /> : null}
              {formState.retryLocked ? 'Thử gửi lại bài này' : latestSubmission?.status === 'NEEDS_REVISION' ? 'Gửi bản cập nhật' : 'Gửi bài thực hành'}
            </Button> : null}
            {formState.retryLocked && recoveryAllowed && !formState.isSubmitting ? (
              <Button type="button" variant="outline" onClick={recoverPreviousAttempt}>{otherAnswerConflict ? 'Gửi bài làm đang được giữ' : 'Chỉnh sửa để tạo lượt gửi mới'}</Button>
            ) : null}
          </div>
        </form>
      ) : null}

      {historyError && historyLoaded ? (
        <div className="flex flex-wrap items-center gap-3" role="status">
          <p className="text-xs text-muted-foreground">Chưa làm mới được lịch sử bài nộp.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadHistory()}>Tải lại lịch sử</Button>
        </div>
      ) : null}

      {history.length > 0 ? (
        <section className="space-y-2" aria-label="Lịch sử bài nộp">
          <h4 className="text-sm font-semibold text-slate-800">Lịch sử bài nộp</h4>
          <ol className="space-y-3">
            {history.map((submission) => {
              const link = safeHttpUrl(submission.linkUrl);
              return (
                <li key={submission.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-semibold ${statusStyle(submission.status)}`}>{statusLabel(submission.status)}</span>
                    <span className="text-xs text-muted-foreground">Lần gửi {submission.attemptNumber} · {formatDate(submission.submittedAt)}</span>
                  </div>
                  {submission.textContent ? <p className="break-words whitespace-pre-wrap text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{submission.textContent}</p> : null}
                  {link ? <a className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={link} target="_blank" rel="noreferrer">Mở sản phẩm <ExternalLink aria-hidden="true" className="size-3.5" /></a> : null}
                  {submission.reviewNotes ? <p className="break-words whitespace-pre-wrap rounded-lg bg-amber-50 p-2.5 text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]"><span className="font-semibold">Góp ý từ Creator: </span>{submission.reviewNotes}</p> : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
      {historyLoading && historyLoaded ? <p className="text-xs text-muted-foreground" role="status">Đang làm mới lịch sử…</p> : null}
    </section>
  );
}
