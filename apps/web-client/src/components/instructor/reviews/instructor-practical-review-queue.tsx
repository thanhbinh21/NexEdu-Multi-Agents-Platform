'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ExternalLink } from 'lucide-react';
import {
  getPracticalReviewQueueAction,
  reviewPracticalSubmissionAction,
  type PracticalReviewQueueItemDto,
} from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useObservationHeartbeat } from '@/hooks/learning/use-observation-heartbeat';
import { practicalReviewMessage } from '@/lib/creator/practical-review-message';

function initialRubric(item: PracticalReviewQueueItemDto) {
  return Object.fromEntries(item.task.rubric.map((criterion) => [criterion.key, { score: 0, note: '' }]));
}

export function InstructorPracticalReviewQueue() {
  const [items, setItems] = useState<PracticalReviewQueueItemDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rubricResult, setRubricResult] = useState<Record<string, { score: number; note?: string }>>({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const queueGeneration = useRef(0);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  // Track active reviewer effort on currently selected submission (18-A2, M17-03, M17-08)
  useObservationHeartbeat({
    targetType: 'PRACTICAL_REVIEW',
    targetId: selected?.id || '',
    enabled: Boolean(selected?.id),
  });
  const aggregateScore = useMemo(() => {
    if (!selected || selected.task.rubric.length === 0) return 0;
    // Older producer definitions may omit weight; the Learning service treats
    // that shape as an equally weighted rubric, so the review UI must match it.
    const weighted = selected.task.rubric.reduce((sum, criterion) => sum + (rubricResult[criterion.key]?.score ?? 0) * (criterion.weight ?? 1), 0);
    const totalWeight = selected.task.rubric.reduce((sum, criterion) => sum + (criterion.weight ?? 1), 0);
    return totalWeight > 0 ? Math.round(weighted / totalWeight) : 0;
  }, [rubricResult, selected]);

  const loadQueue = useCallback(async () => {
    const requestId = ++queueGeneration.current;
    setLoading(true);
    setLoadError(false);
    try {
      const result = await getPracticalReviewQueueAction();
      if (requestId !== queueGeneration.current) return;
      if (result.success && result.data) {
        setItems(result.data);
        const first = result.data[0];
        setSelectedId(first?.id ?? null);
        setRubricResult(first ? initialRubric(first) : {});
        setMessage(null);
      } else {
        setLoadError(true);
        setMessage(practicalReviewMessage('load', result.code, result.message));
      }
    } catch {
      if (requestId !== queueGeneration.current) return;
      setLoadError(true);
      setMessage(practicalReviewMessage('load'));
    } finally {
      if (requestId === queueGeneration.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    return () => { queueGeneration.current += 1; };
  }, [loadQueue, retryVersion]);

  const selectItem = (item: PracticalReviewQueueItemDto) => {
    setSelectedId(item.id);
    setRubricResult(initialRubric(item));
    setReviewNotes('');
    setMessage(null);
  };

  const submitReview = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const result = await reviewPracticalSubmissionAction(selected.id, { score: aggregateScore, reviewNotes: reviewNotes.trim() || undefined, rubricResult });
      if (result.success) {
        const reviewed = result.data;
        if (reviewed && reviewed.status !== 'APPROVED') {
          setItems((current) => current.map((item) => item.id === selected.id ? {
            ...item,
            status: reviewed.status,
            score: reviewed.score,
            reviewCount: reviewed.reviewCount,
            scoreSpread: reviewed.scoreSpread,
            criterionSpread: reviewed.criterionSpread,
          } : item));
          setMessage(reviewed.status === 'REVIEW_CONFLICT'
            ? 'Review đã lưu; bất đồng vẫn ở hàng chờ để reviewer xử lý tiếp.'
            : 'Review đã lưu; bài nộp cần learner chỉnh sửa và vẫn ở hàng chờ.');
        } else {
          const remaining = items.filter((item) => item.id !== selected.id);
          setItems(remaining);
          const next = remaining[0];
          setSelectedId(next?.id ?? null);
          setRubricResult(next ? initialRubric(next) : {});
          setReviewNotes('');
          setMessage('Review đã được lưu và evidence được trace theo rubric.');
        }
      } else {
        setMessage(practicalReviewMessage('submit', result.code, result.message));
      }
    } catch {
      setMessage(practicalReviewMessage('submit'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-2xl border-white/60 bg-white/70 shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2 text-primary"><ClipboardCheck className="size-5" /><CardTitle>Practical review queue</CardTitle></div>
        <CardDescription>Review theo rubric; evidence chỉ áp dụng cho criterion có skill mapping và không xác nhận kiến thức ngoài bài thực hành.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[minmax(14rem,0.8fr)_minmax(0,1.8fr)]">
        <div className="space-y-2" aria-label="Bài nộp chờ review">
          {loading && <p role="status" className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Đang tải hàng chờ review…</p>}
          {!loading && loadError && <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><p>{message}</p><Button type="button" size="sm" variant="outline" onClick={() => setRetryVersion((value) => value + 1)}>Thử tải lại</Button></div>}
          {!loading && !loadError && items.length === 0 && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Hàng chờ hiện đang trống.</p>}
          {items.map((item) => <button key={item.id} type="button" onClick={() => selectItem(item)} className={`w-full rounded-xl border p-3 text-left transition ${selected?.id === item.id ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/40'}`}><p className="truncate text-sm font-bold">{item.task.title}</p><p className="mt-1 text-xs text-muted-foreground">Attempt {item.attemptNumber} · {item.status}{item.status === 'REVIEW_CONFLICT' ? ' · cần xử lý disagreement' : ''}</p></button>)}
        </div>
        {selected && <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <div><p className="text-sm font-bold">{selected.task.title}</p><p className="mt-1 text-xs text-muted-foreground">Definition {selected.taskDefinitionVersion ?? 'v1'} · rubric {selected.rubricVersion ?? 'v1'}</p>{selected.status === 'REVIEW_CONFLICT' && <p className="mt-1 text-xs font-semibold text-amber-700">Reviewer disagreement: score spread {selected.scoreSpread ?? 0}, criterion spread {selected.criterionSpread ?? 0}.</p>}<p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{selected.textContent || 'Submission không có text.'}</p>{selected.linkUrl && <a className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" href={selected.linkUrl} target="_blank" rel="noreferrer">Mở link submission <ExternalLink className="size-3" /></a>}</div>
          <div className="space-y-3">
            {selected.task.rubric.map((criterion) => <label key={criterion.key} className="block text-xs font-semibold text-slate-700">{criterion.label}{criterion.skillKey && <span className="ml-2 font-normal text-muted-foreground">({criterion.skillKey})</span>}<input type="number" min={0} max={100} value={rubricResult[criterion.key]?.score ?? 0} onChange={(event) => setRubricResult((current) => ({ ...current, [criterion.key]: { ...current[criterion.key], score: Math.min(100, Math.max(0, Number(event.target.value) || 0)) } }))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2" /></label>)}
          </div>
          <label className="block text-xs font-semibold text-slate-700">Ghi chú review<textarea value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 p-2 text-sm" /></label>
          <div className="flex items-center justify-between gap-3"><p className="text-sm font-bold">Aggregate: {aggregateScore}/100</p><Button type="button" disabled={busy || selected.task.rubric.length === 0} onClick={() => void submitReview()}><CheckCircle2 className="size-4" /> Lưu review</Button></div>
        </div>}
      </CardContent>
      {message && !loadError && <p className="px-6 pb-5 text-xs font-medium text-muted-foreground" role="status">{message}</p>}
    </Card>
  );
}
