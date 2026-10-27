'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { KnowledgeLearningPathDto, KnowledgeReviewAttemptDto, KnowledgeReviewQuestionSnapshot } from '@lms/types';
import { getKnowledgeLearningPath, getKnowledgePathReviewHistory, getKnowledgePathReviewQuestions, submitKnowledgePathReview, updateKnowledgeLearningPath } from '@/app/actions/knowledge/knowledge-learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';

const key = () => globalThis.crypto?.randomUUID?.() ?? `review-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function KnowledgePathReviewWorkspace({ path: initialPath, initialUnitId }: { path: KnowledgeLearningPathDto; initialUnitId?: string }) {
  const [path, setPath] = useState(initialPath);
  const [unitId, setUnitId] = useState(path.items.some(item => item.nodeId === initialUnitId) ? initialUnitId! : path.resumeUnitNodeId ?? path.items[0]?.nodeId ?? '');
  const [questions, setQuestions] = useState<KnowledgeReviewQuestionSnapshot[]>([]);
  const [history, setHistory] = useState<KnowledgeReviewAttemptDto[]>([]);
  const [selected, setSelected] = useState<Record<string, number | undefined>>({});
  const [reflections, setReflections] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  const activeItem = path.items.find(item => item.nodeId === unitId);

  const requestSequence = useRef(0);
  const currentUnitId = useRef(unitId);
  useEffect(() => {
    const sequence = ++requestSequence.current;
    let active = true;
    if (!unitId) return () => { active = false; };
    void Promise.all([getKnowledgePathReviewQuestions(path.id, unitId), getKnowledgePathReviewHistory(path.id)]).then(([questionResult, historyResult]) => {
      if (!active || sequence !== requestSequence.current) return;
      if (questionResult.success && questionResult.data) setQuestions(questionResult.data);
      else setMessage({ type: 'error', text: questionResult.message });
      if (historyResult.success && historyResult.data) setHistory(historyResult.data);
      else setMessage({ type: 'error', text: historyResult.message });
      setLoading(false);
    });
    return () => { active = false; };
  }, [path.id, unitId]);
  useEffect(() => { currentUnitId.current = unitId; }, [unitId]);

  async function selectUnit(nodeId: string) {
    if (nodeId === unitId) { setMessage(null); return; }
    currentUnitId.current = nodeId;
    setQuestions([]); setHistory([]); setLoading(true); setUnitId(nodeId); setMessage(null);
    if (path.status === 'ARCHIVED') return;
    if (nodeId === path.resumeUnitNodeId) return;
    const result = await updateKnowledgeLearningPath(path.id, { expectedRevision: path.revision, resumeUnitNodeId: nodeId });
    if (!result.success || !result.data) {
      const latestPath = await getKnowledgeLearningPath(path.id);
      if (latestPath.success && latestPath.data) setPath(latestPath.data);
      setMessage({ type: 'error', text: `${result.message} Revision mới đã được tải nếu có. Chọn lại Unit trước khi tiếp tục.` });
      return;
    }
    setPath(result.data);
  }

  async function refreshHistoryFor(submittedUnitId: string) {
    const result = await getKnowledgePathReviewHistory(path.id);
    if (!result.success || !result.data) { setMessage({ type: 'error', text: `Lượt gửi đã được nhận nhưng chưa đọc lại được lịch sử: ${result.message}` }); return false; }
    if (currentUnitId.current === submittedUnitId) setHistory(result.data);
    return true;
  }

  const attemptsByQuestion = useMemo(() => {
    const result = new Map<string, KnowledgeReviewAttemptDto[]>();
    for (const attempt of history.filter(item => item.graphRevision === path.graphRevision && item.unitNodeId === unitId)) {
      const current = result.get(attempt.questionId) ?? [];
      current.push(attempt); result.set(attempt.questionId, current);
    }
    return result;
  }, [history, path.graphRevision, unitId]);
  const reviewedCount = attemptsByQuestion.size;

  function answer(question: KnowledgeReviewQuestionSnapshot) {
    if (path.status === 'ARCHIVED') { setMessage({ type: 'error', text: 'Lộ trình đã lưu trữ; lượt ôn chỉ đọc.' }); return; }
    if (question.unitNodeId !== unitId || !questions.some(item => item.questionId === question.questionId && item.unitNodeId === unitId)) { setMessage({ type: 'error', text: 'Câu hỏi không thuộc Unit đang chọn. Tải lại trước khi gửi.' }); return; }
    const selectedOption = selected[question.questionId];
    if (selectedOption === undefined) { setMessage({ type: 'error', text: 'Chọn một đáp án trước khi gửi.' }); return; }
    startTransition(async () => {
      const result = await submitKnowledgePathReview(path.id, { idempotencyKey: key(), expectedPathRevision: path.revision, unitNodeId: unitId, graphRevision: question.graphRevision, questionId: question.questionId, selectedOption });
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      if (!result.data) { setMessage({ type: 'error', text: 'Không nhận được xác nhận lưu; tải lại lịch sử để kiểm tra.' }); return; }
      if (await refreshHistoryFor(unitId)) setMessage({ type: 'success', text: 'Đã lưu lượt tự kiểm tra. Kết quả này không tạo mastery.' });
    });
  }
  function reflect(question: KnowledgeReviewQuestionSnapshot) {
    if (path.status === 'ARCHIVED') { setMessage({ type: 'error', text: 'Lộ trình đã lưu trữ; lượt ôn chỉ đọc.' }); return; }
    if (question.unitNodeId !== unitId || !questions.some(item => item.questionId === question.questionId && item.unitNodeId === unitId)) { setMessage({ type: 'error', text: 'Câu hỏi không thuộc Unit đang chọn. Tải lại trước khi gửi.' }); return; }
    const reflection = reflections[question.questionId]?.trim();
    if (!reflection) { setMessage({ type: 'error', text: 'Viết một ghi chú ngắn trước khi lưu.' }); return; }
    startTransition(async () => {
      const result = await submitKnowledgePathReview(path.id, { idempotencyKey: key(), expectedPathRevision: path.revision, unitNodeId: unitId, graphRevision: question.graphRevision, questionId: question.questionId, reflection });
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      if (!result.data) { setMessage({ type: 'error', text: 'Không nhận được xác nhận lưu; tải lại lịch sử để kiểm tra.' }); return; }
      if (await refreshHistoryFor(unitId)) setMessage({ type: 'success', text: 'Đã lưu phần tự phản ánh. Đây không phải kết quả chấm điểm hay mastery.' });
      setReflections(current => ({ ...current, [question.questionId]: '' }));
    });
  }

  return <div className="space-y-6">
    <PageHeader title="Ôn tập trong lộ trình" description={`${path.title} · revision ${path.revision} · câu hỏi được ghim theo graph r${path.graphRevision}.`} actions={<Button asChild variant="outline"><Link href={`/dashboard/knowledge-paths/${encodeURIComponent(path.id)}${unitId ? `?unit=${encodeURIComponent(unitId)}` : ''}`}>Quay lại học</Link></Button>} />
    {path.status === 'ARCHIVED' ? <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Lộ trình đã lưu trữ. Nội dung và lịch sử xem ở chế độ chỉ đọc.</p> : null}
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    <div className="grid gap-6 lg:grid-cols-[minmax(14rem,0.6fr)_minmax(0,1.4fr)]">
      <nav aria-label="Chọn Unit để ôn tập" className="space-y-2">{path.items.map(item => {
        const itemAttempts = history.filter(attempt => attempt.unitNodeId === item.nodeId && attempt.graphRevision === item.graphRevision);
        const count = new Set(itemAttempts.map(attempt => attempt.questionId)).size;
        const latest = [...itemAttempts].sort((a, b) => Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt))[0];
        const status = latest?.correct === false ? 'Cần ôn lại' : latest?.correct === true ? 'Có câu trả lời đúng' : latest ? 'Có ghi chú tự phản ánh' : 'Chưa có lượt ôn';
        return <button key={item.nodeId} type="button" onClick={() => { startTransition(async () => { await selectUnit(item.nodeId); }); }} disabled={pending} aria-current={unitId === item.nodeId ? 'true' : undefined} className={`w-full rounded-lg border p-3 text-left disabled:opacity-60 ${unitId === item.nodeId ? 'border-primary/40 bg-primary/5' : 'bg-white/60 hover:border-primary/30'}`}><span className="block text-sm font-semibold">{item.title}</span><span className="mt-1 block text-xs text-muted-foreground">Đã ôn {count}/{item.content?.reviewQuestions.length ?? '?'} · tối đa 100 lượt gần nhất · {status}</span></button>;
      })}</nav>
      <section className="space-y-4">{activeItem ? <><div><h2 className="text-xl font-bold">{activeItem.title}</h2><p className="text-xs text-muted-foreground">Unit graph revision {activeItem.graphRevision} · {reviewedCount}/{activeItem.content?.reviewQuestions.length ?? questions.length} câu đã có lượt lưu. Lượt reflection không được chấm.</p></div>
        {loading ? <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">Đang tải câu hỏi và lịch sử đã ghim…</p> : null}
        {!loading && !questions.length ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Unit này chưa có câu hỏi ôn tập trong graph revision đã ghim.</p> : null}
        {questions.map((question, index) => {
          const attempts = attemptsByQuestion.get(question.questionId) ?? [];
          const latest = [...attempts].sort((a, b) => Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt))[0];
          return <Card key={question.questionId}><CardHeader><CardTitle className="text-base leading-relaxed">{index + 1}. {question.prompt}</CardTitle><p className="text-xs text-muted-foreground">{attempts.length ? `${attempts.length} lượt · ${latest?.correct === true ? 'đúng lần gần nhất' : latest?.correct === false ? 'cần ôn lại nội dung Unit' : 'ghi chú tự phản ánh'}` : 'Chưa có lượt lưu'}</p></CardHeader><CardContent className="space-y-4">
            {question.options?.length ? <fieldset className="space-y-2"><legend className="sr-only">Chọn câu trả lời</legend>{question.options.map((option, optionIndex) => <label key={`${question.questionId}-${optionIndex}`} className="flex items-start gap-3 rounded-md border p-3 text-sm"><input type="radio" name={question.questionId} checked={selected[question.questionId] === optionIndex} onChange={() => setSelected(current => ({ ...current, [question.questionId]: optionIndex }))} disabled={pending || path.status === 'ARCHIVED'} className="mt-0.5 accent-primary" /><span>{option}</span></label>)}<Button type="button" variant="outline" size="sm" onClick={() => answer(question)} disabled={pending || path.status === 'ARCHIVED' || selected[question.questionId] === undefined}>Gửi câu trả lời</Button></fieldset> : null}
            <details className="rounded-md bg-muted/40 p-3"><summary className="cursor-pointer text-sm font-semibold">Đáp án và giải thích</summary><p className="mt-2 text-sm"><strong>Đáp án:</strong> {question.answer}</p><p className="mt-1 text-sm text-muted-foreground">{question.explanation}</p></details>
            <label className="block space-y-1.5 text-sm font-medium"><span>Ghi chú tự phản ánh (không chấm điểm)</span><textarea value={reflections[question.questionId] ?? ''} onChange={event => setReflections(current => ({ ...current, [question.questionId]: event.target.value }))} rows={3} maxLength={4000} placeholder="Điều gì còn chưa rõ? Bạn muốn ôn lại ví dụ nào?" disabled={pending || path.status === 'ARCHIVED'} className="w-full rounded-md border p-3" /></label><Button type="button" variant="outline" size="sm" onClick={() => reflect(question)} disabled={pending || path.status === 'ARCHIVED' || !reflections[question.questionId]?.trim()}>Lưu ghi chú</Button>
            {attempts.length ? <details><summary className="cursor-pointer text-xs font-semibold">Lịch sử câu hỏi ({attempts.length})</summary><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{attempts.map(attempt => <li key={attempt.id}>{new Date(attempt.attemptedAt).toLocaleString('vi-VN')} · {attempt.correct === null ? 'tự phản ánh, không chấm' : attempt.correct ? 'trả lời đúng' : 'cần ôn lại'}{attempt.reflection ? ` · ${attempt.reflection}` : ''}</li>)}</ul></details> : null}
          </CardContent></Card>;
        })}
      </> : <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Lộ trình chưa có Unit để ôn tập.</p>}</section>
    </div>
  </div>;
}
