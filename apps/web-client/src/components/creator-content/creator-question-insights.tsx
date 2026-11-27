'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Loader2, Save } from 'lucide-react';
import type { CreatorContentLearningAnalyticsDto } from '@lms/types';
import { getCreatorContentAnalyticsAction, saveCreatorQuestionNoteAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { scheduleTask } from '@/lib/schedule-task';
import { formatDateVi } from '@/lib/format';

export function CreatorQuestionInsights() {
  const [data, setData] = useState<CreatorContentLearningAnalyticsDto | null>(null);
  const [error, setError] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'unanswered'>('all');

  const reload = useCallback(async () => {
    setError(false);
    try {
      const result = await getCreatorContentAnalyticsAction(30);
      if (!result.success || !result.data) { setError(true); return; }
      setData(result.data);
      setNotes(Object.fromEntries(result.data.questions.map((question) => [question.id, question.privateNote ?? ''])));
    } catch { setError(true); }
  }, []);

  useEffect(() => scheduleTask(() => void reload()), [reload]);

  const questions = useMemo(() => filter === 'unanswered'
    ? (data?.questions ?? []).filter((question) => !question.isAnswered)
    : data?.questions ?? [], [data, filter]);
  const unanswered = data?.questions.filter((question) => !question.isAnswered).length ?? 0;

  const saveNote = async (questionId: string) => {
    setSavingId(questionId);
    setNotice('');
    try {
      const result = await saveCreatorQuestionNoteAction(questionId, notes[questionId] ?? '');
      if (!result.success || !result.data) { setNotice('Không lưu được ghi chú. Nội dung đang nhập vẫn được giữ.'); return; }
      setNotes((current) => ({ ...current, [questionId]: result.data!.note ?? '' }));
      setNotice('Đã lưu ghi chú riêng.');
    } catch { setNotice('Không lưu được ghi chú. Nội dung đang nhập vẫn được giữ.'); }
    finally { setSavingId(''); }
  };

  const faqHref = (question: CreatorContentLearningAnalyticsDto['questions'][number]) => {
    const params = new URLSearchParams({ courseVersionId: question.courseVersionId, question: question.title });
    if (question.creatorAnswerId) {
      params.set('sourceQuestionId', question.id);
      params.set('sourceAnswerId', question.creatorAnswerId);
    }
    return `/creator/studio/courses/${encodeURIComponent(question.contentId)}/faqs?${params.toString()}`;
  };

  return (
    <section aria-label="Tổng hợp câu hỏi trên Content" className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader><CardTitle className="text-lg">Chủ đề được hỏi nhiều</CardTitle><CardDescription>Tổng hợp theo Content trong 30 ngày gần đây.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {error ? <p role="alert" className="text-sm text-muted-foreground">Chưa tải được chủ đề câu hỏi. <Button size="sm" variant="outline" onClick={() => void reload()}>Thử lại</Button></p>
            : !data ? <p className="text-sm text-muted-foreground">Đang tải chủ đề...</p>
              : data.topics.length ? data.topics.map((topic) => (
                <div key={topic.topic} className="flex items-center justify-between gap-4 rounded-lg border border-border/60 bg-white/60 px-3 py-2.5 text-sm">
                  <span className="font-medium">{topic.topic}</span><span className="text-muted-foreground">{topic.questionCount} câu · {topic.unansweredQuestionCount} chưa trả lời</span>
                </div>
              )) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Chưa có câu hỏi trong 30 ngày gần đây.</p>}
        </CardContent>
      </Card>
      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="space-y-3">
          <div><CardTitle className="text-lg">Câu hỏi trên Content</CardTitle><CardDescription>Ghi chú riêng chỉ mình bạn thấy. FAQ chỉ xuất hiện sau khi bạn tự soạn và lưu.</CardDescription></div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc câu hỏi trên Content">
            <Button type="button" size="sm" variant={filter === 'all' ? 'default' : 'outline'} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tất cả ({data?.questions.length ?? 0})</Button>
            <Button type="button" size="sm" variant={filter === 'unanswered' ? 'default' : 'outline'} aria-pressed={filter === 'unanswered'} onClick={() => setFilter('unanswered')}>Chưa trả lời ({unanswered})</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {notice ? <p role="status" className="rounded-lg bg-primary/5 p-3 text-sm text-primary">{notice}</p> : null}
          {error ? <p role="alert" className="text-sm text-muted-foreground">Chưa tải được câu hỏi. Vui lòng thử lại.</p> : !data ? <p className="text-sm text-muted-foreground">Đang tải câu hỏi...</p> : questions.length ? questions.map((question) => (
            <article key={question.id} className="rounded-xl border border-border/70 bg-white/70 p-4">
              <h3 className="font-semibold text-foreground">{question.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{question.topic || 'Chung'} · {formatDateVi(question.createdAt)} · {question.isAnswered ? 'Đã trả lời' : 'Chưa trả lời'}</p>
              <Link className="mt-1 inline-flex items-center text-xs font-medium text-primary hover:underline" href={`/creator/studio/contents/${encodeURIComponent(question.contentId)}`}>
                {data.contents.find((content) => content.contentId === question.contentId)?.title ?? 'Mở Content'} <ArrowUpRight className="ml-1 size-3.5" />
              </Link>
              <label className="mt-3 block text-xs font-semibold text-muted-foreground" htmlFor={`qa-note-${question.id}`}>Ghi chú riêng</label>
              <Textarea id={`qa-note-${question.id}`} className="mt-1 min-h-20 bg-white" value={notes[question.id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [question.id]: event.target.value }))} placeholder="Ví dụ: cần giải thích thêm bước cài đặt..." maxLength={4000} />
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="outline" disabled={savingId === question.id} onClick={() => void saveNote(question.id)}>{savingId === question.id ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}Lưu ghi chú</Button>
                <Button asChild size="sm" variant="outline"><Link href={`/creator/studio/qa?courseId=${encodeURIComponent(question.contentId)}&questionId=${encodeURIComponent(question.id)}`}>Mở câu hỏi <ArrowUpRight className="ml-1 size-4" /></Link></Button>
                <Button asChild size="sm"><Link href={faqHref(question)}>Soạn FAQ <ArrowUpRight className="ml-1 size-4" /></Link></Button>
              </div>
            </article>
          )) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">{filter === 'unanswered' ? 'Không có câu hỏi nào chưa được trả lời.' : 'Chưa có câu hỏi trong 30 ngày gần đây.'}</p>}
        </CardContent>
      </Card>
    </section>
  );
}
