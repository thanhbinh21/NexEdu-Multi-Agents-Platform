'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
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

  const start = async () => {
    setBusy(true);
    const result = await startAssessmentAttemptAction(assessmentVersionId);
    setBusy(false);
    setMessage(result.message);
    if (result.success && result.data) {
      setView(result.data);
      setAnswers(Object.fromEntries((result.data.answers || []).map((answer) => [
        answer.itemKey,
        { selectedKey: answer.selectedKey, revision: answer.revision },
      ])));
    }
  };

  const choose = async (itemKey: string, selectedKey: string) => {
    if (!view) return;
    const revision = answers[itemKey]?.revision ?? 0;
    setAnswers((current) => ({ ...current, [itemKey]: { selectedKey, revision } }));
    const result = await saveAssessmentAnswerAction(view.attempt.id, itemKey, selectedKey, revision);
    if (result.success && result.data) {
      setAnswers((current) => ({ ...current, [itemKey]: { selectedKey, revision: result.data!.revision } }));
    } else {
      setMessage(result.message);
    }
  };

  const submit = async () => {
    if (!view) return;
    setBusy(true);
    const result = await submitAssessmentAttemptAction(view.attempt.id);
    setBusy(false);
    setMessage(result.message);
    if (result.success && result.data) {
      setView(result.data);
      if (result.data.attempt.isPassed) onCompleted();
    }
  };

  if (!view) return <Button type="button" onClick={() => void start()} disabled={busy}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Bắt đầu bài đánh giá</Button>;
  if (view.attempt.status === 'GRADED') {
    return (
      <div role="status" className={`rounded-xl border p-4 ${view.attempt.isPassed ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5" /> Kết quả: {view.attempt.percentage ?? 0}% · {view.attempt.isPassed ? 'Đạt' : 'Chưa đạt'}</p>
        {view.evidence && <p className="mt-1 text-xs text-slate-600">Objective evidence: {view.evidence.id} · definition {view.evidence.definitionVersion} · {view.evidence.status}</p>}
        {view.review && <ul className="mt-2 space-y-1 text-sm">{view.review.map((item) => <li key={item.itemKey}>{item.itemKey}: {item.isCorrect ? 'Đúng' : 'Sai'}{item.rationale ? ` — ${item.rationale}` : ''}</li>)}</ul>}
        {!view.attempt.isPassed && (
          <Button className="mt-3" type="button" variant="outline" onClick={() => void start()} disabled={busy}>
            {busy && <Loader2 className="mr-1 size-4 animate-spin" />} Thử lại
          </Button>
        )}
        {message && <p className="mt-2 text-xs text-slate-700">{message}</p>}
      </div>
    );
  }

  return (
    <section className="space-y-4" aria-label={view.assessment.title}>
      <h3 className="font-semibold">{view.assessment.title}</h3>
      {view.items?.map((item) => (
        <fieldset key={item.itemKey} className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">{item.prompt}</legend>
          <div className="mt-2 space-y-2">{item.choices.map((choice) => <label key={choice.key} className="flex gap-2 text-sm"><input type="radio" name={`${view.attempt.id}-${item.itemKey}`} checked={answers[item.itemKey]?.selectedKey === choice.key} onChange={() => void choose(item.itemKey, choice.key)} /> {choice.text}</label>)}</div>
        </fieldset>
      ))}
      <Button type="button" onClick={() => void submit()} disabled={busy || (view.items?.some((item) => !answers[item.itemKey]) ?? true)}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Nộp bài</Button>
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
