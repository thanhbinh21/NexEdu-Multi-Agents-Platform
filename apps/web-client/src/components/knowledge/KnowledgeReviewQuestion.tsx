'use client';

import { useEffect, useState, useTransition } from 'react';
import type { KnowledgeReviewAttemptDto, KnowledgeReviewQuestion as Question } from '@lms/types';
import { getKnowledgeUnitReviewHistory, submitKnowledgeUnitReview } from '@/app/actions/knowledge/knowledge-learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAppSelector } from '@/lib/redux/hooks';

const idempotencyKey = () => globalThis.crypto?.randomUUID?.() ?? `unit-review-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function KnowledgeReviewQuestion({ question, index, unitNodeId, graphRevision }: { question: Question; index: number; unitNodeId: string; graphRevision: number }) {
  const { isAuthenticated, user } = useAppSelector(state => state.auth);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [history, setHistory] = useState<KnowledgeReviewAttemptDto[]>([]);
  const [reflection, setReflection] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isCorrect = checked && selected === question.correctOption;
  const attempts = history.filter(attempt => attempt.questionId === question.id && attempt.graphRevision === graphRevision);
  const latest = [...attempts].sort((a, b) => Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt))[0];

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let active = true;
    void getKnowledgeUnitReviewHistory(unitNodeId).then(result => {
      if (active && result.success && result.data) setHistory(result.data);
    });
    return () => { active = false; };
  }, [graphRevision, isAuthenticated, unitNodeId, user?.id]);

  function saveAnswer() {
    if (selected === null) return;
    if (!isAuthenticated) { setChecked(true); return; }
    startTransition(async () => {
      const result = await submitKnowledgeUnitReview(unitNodeId, { idempotencyKey: idempotencyKey(), graphRevision, questionId: question.id, selectedOption: selected });
      if (!result.success || !result.data) { setMessage(result.message); return; }
      setHistory(current => [...current, result.data!]); setChecked(true); setMessage(result.data.correct === true ? 'Đã lưu: trả lời đúng.' : 'Đã lưu: cần ôn lại phần kiến thức trong Unit.');
    });
  }
  function saveReflection() {
    if (!reflection.trim()) return;
    startTransition(async () => {
      const result = await submitKnowledgeUnitReview(unitNodeId, { idempotencyKey: idempotencyKey(), graphRevision, questionId: question.id, reflection: reflection.trim() });
      if (!result.success || !result.data) { setMessage(result.message); return; }
      setHistory(current => [...current, result.data!]); setReflection(''); setMessage('Đã lưu ghi chú tự phản ánh, không chấm điểm và không tạo mastery.');
    });
  }

  return (
    <Card className="border-white/70 bg-white/75">
      <CardHeader className="pb-3"><CardTitle className="text-base leading-relaxed">{index + 1}. {question.prompt}</CardTitle>{isAuthenticated ? <p className="text-xs text-muted-foreground">{attempts.length ? `${attempts.length} lượt · ${latest?.correct === true ? 'đúng lần gần nhất' : latest?.correct === false ? 'cần ôn lại trong Unit này' : 'có ghi chú tự phản ánh'}` : 'Chưa có lượt lưu'}</p> : null}</CardHeader>
      <CardContent className="flex flex-col gap-3">
        {question.options && question.correctOption !== undefined ? <fieldset className="flex flex-col gap-2"><legend className="sr-only">Chọn câu trả lời</legend>{question.options.map((option, optionIndex) => <label key={`${question.id}-${optionIndex}`} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${selected === optionIndex ? 'border-primary bg-primary/5' : 'border-border/70 bg-white/60'}`}><input type="radio" name={question.id} value={optionIndex} checked={selected === optionIndex} onChange={() => { setSelected(optionIndex); setChecked(false); setMessage(null); }} disabled={pending} className="mt-0.5 accent-primary" /><span>{option}</span></label>)}<div className="flex flex-wrap items-center gap-3"><Button type="button" size="sm" variant="outline" disabled={selected === null || pending} onClick={saveAnswer}>{isAuthenticated ? 'Gửi và lưu lượt ôn' : 'Kiểm tra'}</Button>{checked ? <p role="status" className={`text-sm font-semibold ${isCorrect ? 'text-emerald-700' : 'text-amber-800'}`}>{isCorrect ? 'Chính xác.' : 'Chưa đúng. Xem lại phần giải thích.'}</p> : null}</div></fieldset> : null}
        <details className="rounded-lg bg-muted/40 p-3"><summary className="cursor-pointer text-sm font-semibold text-primary">Đáp án và giải thích</summary><div className="mt-3 flex flex-col gap-2 text-sm leading-relaxed"><p><strong>Đáp án:</strong> {question.answer}</p><p className="text-muted-foreground">{question.explanation}</p></div></details>
        {isAuthenticated ? <><label className="block space-y-1 text-sm font-medium"><span>Ghi chú tự phản ánh (không chấm điểm)</span><textarea value={reflection} onChange={event => setReflection(event.target.value)} rows={2} maxLength={4000} disabled={pending} className="w-full rounded-md border p-3" /></label><Button type="button" variant="outline" size="sm" className="self-start" disabled={pending || !reflection.trim()} onClick={saveReflection}>Lưu ghi chú</Button>{message ? <p role="status" className="text-sm text-muted-foreground">{message}</p> : null}{attempts.length ? <details><summary className="cursor-pointer text-xs font-semibold">Lịch sử đã lưu ({attempts.length})</summary><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{attempts.map(attempt => <li key={attempt.id}>{new Date(attempt.attemptedAt).toLocaleString('vi-VN')} · {attempt.correct === null ? 'tự phản ánh' : attempt.correct ? 'trả lời đúng' : 'cần ôn lại'}{attempt.reflection ? ` · ${attempt.reflection}` : ''}</li>)}</ul></details> : null}</> : <p className="text-xs text-muted-foreground">Bạn có thể tự kiểm tra miễn phí; đăng nhập để lưu lượt ôn và ghi chú. Kết quả không xác nhận mastery.</p>}
      </CardContent>
    </Card>
  );
}
