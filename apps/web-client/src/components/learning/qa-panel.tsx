'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, MessageCircle, Send } from 'lucide-react';
import { answerQuestionAction, createQuestionAction, listQuestionsAction, type QaQuestion } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { scheduleTask } from '@/lib/schedule-task';

export function QaPanel({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const [questions, setQuestions] = useState<QaQuestion[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const result = await listQuestionsAction(courseId, lessonId);
    if (result.success && result.data) setQuestions(result.data);
    else setMessage(result.message);
  }, [courseId, lessonId]);
  useEffect(() => scheduleTask(() => { void load(); }), [load]);

  const ask = async () => {
    setBusy(true);
    const result = await createQuestionAction(courseId, { title, content, lessonId });
    setBusy(false);
    setMessage(result.message);
    if (result.success) { setTitle(''); setContent(''); await load(); }
  };

  const answer = async (questionId: string) => {
    const value = answers[questionId]?.trim();
    if (!value) return;
    setBusy(true);
    const result = await answerQuestionAction(courseId, questionId, value);
    setBusy(false);
    setMessage(result.message);
    if (result.success) { setAnswers((current) => ({ ...current, [questionId]: '' })); await load(); }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm" aria-labelledby="lesson-qa-title">
      <div>
        <h2 id="lesson-qa-title" className="flex items-center gap-2 text-base font-bold text-slate-800"><MessageCircle className="size-5" /> Hỏi đáp bài học</h2>
        <p className="text-xs text-muted-foreground">Câu hỏi chỉ hiển thị cho học viên đã ghi danh và giảng viên sở hữu khóa học.</p>
      </div>
      <div className="grid gap-2">
        <input aria-label="Tiêu đề câu hỏi" className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tiêu đề câu hỏi" maxLength={200} />
        <textarea aria-label="Nội dung câu hỏi" className="min-h-20 rounded-lg border border-slate-200 p-3 text-sm" value={content} onChange={(event) => setContent(event.target.value)} placeholder="Mô tả điều bạn chưa rõ" maxLength={5000} />
        <Button type="button" className="justify-self-start" disabled={busy || !title.trim() || !content.trim()} onClick={() => void ask()}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Đặt câu hỏi</Button>
      </div>
      <div className="space-y-3">
        {questions.length === 0 && <p className="text-sm text-muted-foreground">Chưa có câu hỏi nào cho bài học này.</p>}
        {questions.map((question) => (
          <article key={question.id} className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-800">{question.title}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{question.content}</p>
            <div className="mt-3 space-y-2">{question.answers.map((answer) => <div key={answer.id} className="rounded-lg bg-slate-50 p-3 text-sm"><span className="font-semibold">{answer.isInstructor ? 'Giảng viên' : 'Học viên'}:</span> {answer.content}</div>)}</div>
            <div className="mt-3 flex gap-2">
              <input aria-label={`Trả lời ${question.title}`} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm" value={answers[question.id] || ''} onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))} maxLength={5000} />
              <Button type="button" size="sm" disabled={busy || !answers[question.id]?.trim()} onClick={() => void answer(question.id)}><Send className="size-4" /><span className="sr-only">Gửi trả lời</span></Button>
            </div>
          </article>
        ))}
      </div>
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
