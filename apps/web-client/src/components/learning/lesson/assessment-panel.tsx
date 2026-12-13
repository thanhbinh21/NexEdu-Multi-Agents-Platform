'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  getAssessmentAttemptAction,
  saveAssessmentAnswerAction,
  startAssessmentAttemptAction,
  submitAssessmentAttemptAction,
  type AssessmentAttemptView,
} from '@/app/actions/assessment';
import { Button } from '@/components/ui/button';

export function AssessmentPanel({ assessmentVersionId, onCompleted }: { assessmentVersionId: string; onCompleted: () => void }) {
  const [view, setView] = useState<AssessmentAttemptView | null>(null);
  const [answers, setAnswers] = useState<Record<string, { selectedKey: string; revision: number }>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const [needsReload, setNeedsReload] = useState(false);

  const restore = (data: AssessmentAttemptView) => {
    setView(data);
    setAnswers(Object.fromEntries((data.answers || []).map(({ itemKey, selectedKey, revision }) =>
      [itemKey, { selectedKey, revision }])));
    setNeedsReload(false);
  };

  const reload = async (id: string) => {
    setBusy(true);
    try {
      const result = await getAssessmentAttemptAction(id);
      if (!result.success || !result.data) throw new Error();
      restore(result.data);
      if (result.data.attempt.status === 'GRADED') {
        setMessage('Đã tải lại kết quả bài đánh giá.');
        onCompleted();
      } else {
        setMessage('Đã tải lại bài từ hệ thống. Hãy kiểm tra lựa chọn trước khi nộp.');
      }
    } catch {
      setNeedsReload(true);
      setMessage('Chưa xác nhận được đáp án đã lưu. Vui lòng tải lại trạng thái.');
    } finally {
      setBusy(false);
    }
  };

  const start = async (retry = false) => {
    setBusy(true);
    try {
      const result = await startAssessmentAttemptAction(assessmentVersionId, retry);
      setMessage(result.message);
      if (result.success && result.data) {
        restore(result.data);
      }
    } catch {
      setMessage('Không thể mở bài kiểm tra lúc này. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const choose = async (itemKey: string, selectedKey: string) => {
    if (!view || busy || needsReload) return;
    const previous = answers[itemKey];
    const revision = previous?.revision ?? 0;
    setAnswers((current) => ({ ...current, [itemKey]: { selectedKey, revision } }));
    setBusy(true);
    try {
      const result = await saveAssessmentAnswerAction(view.attempt.id, itemKey, selectedKey, revision);
      if (result.success && result.data) {
        setAnswers((current) => ({ ...current, [itemKey]: { selectedKey, revision: result.data!.revision } }));
      } else {
        await reload(view.attempt.id);
      }
    } catch {
      await reload(view.attempt.id);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!view || busy || needsReload) return;
    setBusy(true);
    try {
      const result = await submitAssessmentAttemptAction(view.attempt.id);
      setMessage(result.message);
      if (result.success && result.data) {
        setView(result.data);
        // A failed check is still new evidence. Refreshing on every successful
        // submission keeps gap/path/next-action in the same server context.
        onCompleted();
      } else if (result.code === 409 || result.code >= 500) {
        await reload(view.attempt.id);
      }
    } catch {
      await reload(view.attempt.id);
    } finally {
      setBusy(false);
    }
  };

  if (!view) return <Button type="button" onClick={() => void start()} disabled={busy}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Bắt đầu bài đánh giá</Button>;
  if (view.attempt.status === 'GRADED') {
    return (
      <div role="status" className={`rounded-xl border p-4 ${view.attempt.isPassed ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5" /> Kết quả: {view.attempt.percentage ?? 0}% · {view.attempt.isPassed ? 'Đạt' : 'Chưa đạt'}</p>
        {view.evidence && <p className="mt-1 text-xs text-slate-600">Kết quả đã được ghi nhận để cập nhật tiến độ mục tiêu của bạn.</p>}
        {view.review && <ul className="mt-2 space-y-1 text-sm">{view.review.map((item, index) => <li key={item.itemKey}>Câu {index + 1}: {item.isCorrect ? 'Đúng' : 'Chưa đúng'}{item.rationale ? ` — ${item.rationale}` : ''}</li>)}</ul>}
        <Button className="mt-3" type="button" variant="outline" onClick={() => void start(true)} disabled={busy}>
          {busy && <Loader2 className="mr-1 size-4 animate-spin" />} Thử lại
        </Button>
        {message && <p className="mt-2 text-xs text-slate-700">{message}</p>}
      </div>
    );
  }

  if (!['CREATED', 'IN_PROGRESS'].includes(view.attempt.status)) {
    return <Button type="button" disabled={busy} onClick={() => void start()}>Mở lại bài đánh giá</Button>;
  }

  return (
    <section className="space-y-4" aria-label={view.assessment.title}>
      <h3 className="font-semibold">{view.assessment.title}</h3>
      {view.items?.map((item) => (
        <fieldset key={item.itemKey} className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">{item.prompt}</legend>
          <div className="mt-2 space-y-2">{item.choices.map((choice) => <label key={choice.key} className="flex gap-2 text-sm"><input type="radio" disabled={busy || needsReload} name={`${view.attempt.id}-${item.itemKey}`} checked={answers[item.itemKey]?.selectedKey === choice.key} onChange={() => void choose(item.itemKey, choice.key)} /> {choice.text}</label>)}</div>
        </fieldset>
      ))}
      <Button type="button" onClick={() => void submit()} disabled={busy || needsReload || (view.items?.some((item) => !answers[item.itemKey]) ?? true)}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Nộp bài</Button>
      {needsReload && <Button type="button" disabled={busy} onClick={() => void reload(view.attempt.id)}>Tải lại trạng thái</Button>}
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
