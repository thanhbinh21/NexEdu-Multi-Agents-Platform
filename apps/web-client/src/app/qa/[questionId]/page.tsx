'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, MessageCircle, Send } from 'lucide-react';
import { useParams } from 'next/navigation';
import { answerQuestionAction, getQuestionAction, type QaQuestion } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { scheduleTask } from '@/lib/schedule-task';

export default function QuestionThreadPage() {
  const params = useParams();
  const questionId = String(params.questionId);
  const [question, setQuestion] = useState<QaQuestion | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    const result = await getQuestionAction(questionId);
    if (result.success && result.data) setQuestion(result.data);
    else setErrorMessage(result.message || 'Không thể tải thread Q&A.');
    setLoading(false);
  }, [questionId]);

  useEffect(() => scheduleTask(() => { void load(); }), [load]);

  const submitAnswer = async () => {
    if (!question || !answer.trim()) return;
    setBusy(true);
    setMessage('');
    const result = await answerQuestionAction(question.courseId, question.id, answer.trim());
    if (result.success) {
      setAnswer('');
      setMessage('Đã gửi trả lời.');
      await load();
    } else {
      setMessage(result.message || 'Không thể gửi trả lời.');
    }
    setBusy(false);
  };

  if (loading) return <p className="py-16 text-center text-sm text-muted-foreground" role="status">Đang tải thread…</p>;
  if (errorMessage || !question) return <div className="space-y-4"><StatusMessage type="error" message={errorMessage || 'Không tìm thấy thread.'} /><Link href="/dashboard/qa" className="text-sm font-semibold text-primary hover:underline">Quay lại Hỏi đáp</Link></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/dashboard/qa" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Hỏi đáp của tôi</Link>
      <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardDescription>{question.courseTitle || 'Khóa học'}{question.lessonTitle ? ` · ${question.lessonTitle}` : ''}</CardDescription>
              <h1 className="mt-1 text-xl font-semibold leading-none tracking-tight">{question.title}</h1>
            </div>
            <MessageCircle className="size-6 shrink-0 text-primary" />
          </div>
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{question.content}</p>
          <p className="text-xs text-muted-foreground">{question.userName || 'Bạn'} · {new Date(question.createdAt).toLocaleString('vi-VN')}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {question.answers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Chưa có trả lời. Thread sẽ giữ nguyên để bạn quay lại sau.</p>
          ) : (
            <div className="space-y-3">
              {question.answers.map((item) => (
                <div key={item.id} className={`rounded-xl p-4 text-sm ${item.isInstructor ? 'border border-primary/20 bg-primary/5' : 'bg-slate-50'}`}>
                  <p className="font-bold">{item.isInstructor ? 'Giảng viên' : item.userName || 'Học viên'}</p>
                  <p className="mt-1 whitespace-pre-wrap leading-6 text-slate-700">{item.content}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('vi-VN')}</p>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-2 border-t border-border/60 pt-4">
            <textarea aria-label="Trả lời thread Q&A" className="min-h-20 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={5000} placeholder="Viết trả lời…" />
            <Button type="button" className="self-end rounded-xl" disabled={busy || !answer.trim()} onClick={() => void submitAnswer()} aria-label="Gửi trả lời">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>
          {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
