'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CircleHelp, Clock3, Loader2, MessageSquareText, Route, Save } from 'lucide-react';
import type { CreatorContentLearningAnalyticsDto, CreatorPathLearningAnalyticsDto } from '@lms/types';
import { getCreatorContentAnalyticsAction, getCreatorPathAnalyticsAction, saveCreatorQuestionNoteAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Textarea } from '@/components/ui/textarea';

const ranges = [7, 30, 90] as const;
type LearningAnalyticsData = {
  paths: CreatorPathLearningAnalyticsDto;
  content: CreatorContentLearningAnalyticsDto;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' });
}

export function CreatorLearningAnalytics() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<LearningAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pathResult, contentResult] = await Promise.all([
        getCreatorPathAnalyticsAction(days),
        getCreatorContentAnalyticsAction(days),
      ]);
      if (!pathResult.success || !pathResult.data || !contentResult.success || !contentResult.data) {
        setError('Chưa thể tải hoạt động học. Hãy thử lại.');
        setData(null);
        return;
      }
      setData({ paths: pathResult.data, content: contentResult.data });
      setNoteDrafts(Object.fromEntries(contentResult.data.questions.map((question) => [question.id, question.privateNote ?? ''])));
    } catch {
      setError('Chưa thể tải hoạt động học. Hãy thử lại.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { void reload(); }, [reload]);

  const totals = useMemo(() => {
    const paths = data?.paths.paths ?? [];
    const versions = data?.content.contents.flatMap((content) => content.versions) ?? [];
    return {
      started: paths.reduce((total, path) => total + path.startedLearners, 0),
      completed: paths.reduce((total, path) => total + path.completedLearners, 0),
      unanswered: versions.reduce((total, version) => total + version.unansweredQuestionCount, 0),
    };
  }, [data]);

  const saveNote = async (questionId: string) => {
    setSavingQuestionId(questionId);
    setNotice('');
    const note = noteDrafts[questionId] ?? '';
    try {
      const result = await saveCreatorQuestionNoteAction(questionId, note);
      setSavingQuestionId(null);
      if (!result.success || !result.data) {
        setNotice('Không lưu được ghi chú. Nội dung đang nhập vẫn được giữ.');
        return;
      }
      setData((current) => current ? {
        ...current,
        content: {
          ...current.content,
          questions: current.content.questions.map((question) => question.id === questionId ? { ...question, privateNote: result.data!.note } : question),
        },
      } : current);
      setNotice(note.trim() ? 'Đã lưu ghi chú riêng cho bạn.' : 'Đã xóa ghi chú riêng.');
    } catch {
      setSavingQuestionId(null);
      setNotice('Không lưu được ghi chú. Nội dung đang nhập vẫn được giữ.');
      return;
    }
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
    <main className="workspace-page max-w-7xl space-y-6 py-6 md:py-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Hoạt động học viên theo lộ trình"
        description="Theo dõi lượt bắt đầu và hoàn thành trong từng phiên bản lộ trình. Câu hỏi và FAQ vẫn được tổng hợp theo Content."
        variant="workspace"
        actions={(
          <div className="flex rounded-xl border border-border bg-white/70 p-1" aria-label="Khoảng thời gian">
            {ranges.map((range) => (
              <Button key={range} type="button" size="sm" variant={days === range ? 'default' : 'ghost'} aria-pressed={days === range} onClick={() => setDays(range)}>
                {range} ngày
              </Button>
            ))}
          </div>
        )}
      />

      {loading ? <LoadingState title="Đang tổng hợp hoạt động học" description="Lượt học được nhóm theo lộ trình; câu hỏi vẫn gắn với Content." /> : null}
      {!loading && error ? <ErrorState title="Chưa tải được analytics" description={error} action={<Button variant="outline" onClick={() => void reload()}>Thử lại</Button>} /> : null}

      {!loading && !error && data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Lượt bắt đầu" value={totals.started.toLocaleString('vi-VN')} hint="Theo người học và phiên bản lộ trình" icon={<Route className="size-5" />} tone="default" />
            <MetricCard label="Lượt hoàn thành" value={totals.completed.toLocaleString('vi-VN')} hint="Theo chứng nhận hoàn thành lộ trình" icon={<Clock3 className="size-5" />} tone="success" />
            <MetricCard label="Câu hỏi chưa trả lời" value={totals.unanswered.toLocaleString('vi-VN')} hint="Chỉ Q&A trên Content của bạn" icon={<CircleHelp className="size-5" />} tone="warning" />
          </div>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader>
              <CardTitle className="text-lg">Hoạt động theo lộ trình</CardTitle>
              <CardDescription>Một học viên được tính một lần cho mỗi phiên bản lộ trình. Lượt bắt đầu cũ chưa lưu ngữ cảnh lộ trình nên không được gán ngược.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.paths.paths.length === 0 ? (
                <EmptyState icon={Route} title="Chưa có hoạt động học theo lộ trình" description="Khi học viên bắt đầu học Content từ một lộ trình đã mở, số liệu sẽ xuất hiện tại đây." actionLabel="Quản lý lộ trình" actionHref="/creator/studio/learning-paths" />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {data.paths.paths.map((path) => (
                    <section key={`${path.pathId}:${path.pathRevision}`} className="rounded-xl border border-border/70 bg-white/70 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="min-w-0 font-semibold text-foreground">{path.title}</h2>
                        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Bản {path.pathRevision}</span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <div className="rounded-lg bg-muted/40 px-3 py-2.5">
                          <p className="text-xs text-muted-foreground">Bắt đầu</p>
                          <p className="mt-1 text-lg font-semibold">{path.startedLearners.toLocaleString('vi-VN')}</p>
                        </div>
                        <div className="rounded-lg bg-muted/40 px-3 py-2.5">
                          <p className="text-xs text-muted-foreground">Hoàn thành</p>
                          <p className="mt-1 text-lg font-semibold">{path.completedLearners.toLocaleString('vi-VN')}</p>
                        </div>
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-lg">Chủ đề được hỏi nhiều</CardTitle><CardDescription>Câu hỏi vẫn được nhóm theo Content, độc lập với lộ trình.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {data.content.topics.length ? data.content.topics.map((topic) => (
                  <div key={topic.topic} className="flex items-center justify-between gap-4 rounded-lg border border-border/60 bg-white/60 px-3 py-2.5 text-sm">
                    <span className="font-medium">{topic.topic}</span><span className="text-muted-foreground">{topic.questionCount} câu · {topic.unansweredQuestionCount} chưa trả lời</span>
                  </div>
                )) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Chưa có câu hỏi trong {days} ngày gần đây.</p>}
              </CardContent>
            </Card>

            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-lg">Câu hỏi trên Content</CardTitle><CardDescription>Ghi chú riêng chỉ mình bạn thấy. FAQ chỉ xuất hiện sau khi bạn tự soạn và lưu.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {notice ? <p role="status" className="rounded-lg bg-primary/5 p-3 text-sm text-primary">{notice}</p> : null}
                {data.content.questions.length ? data.content.questions.map((question) => (
                  <article key={question.id} className="rounded-xl border border-border/70 bg-white/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground">{question.title}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{question.topic}{question.tags.length ? ` · ${question.tags.join(', ')}` : ''} · {formatDate(question.createdAt)} · {question.isAnswered ? 'Đã trả lời' : 'Chưa trả lời'}</p>
                        <Link className="mt-1 inline-flex items-center text-xs font-medium text-primary hover:underline" href={`/creator/studio/contents/${encodeURIComponent(question.contentId)}`}>
                          {data.content.contents.find((content) => content.contentId === question.contentId)?.title ?? 'Mở Content'}
                          <ArrowUpRight className="ml-1 size-3.5" />
                        </Link>
                      </div>
                      <MessageSquareText className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    </div>
                    <label className="mt-3 block text-xs font-semibold text-muted-foreground" htmlFor={`note-${question.id}`}>Ghi chú riêng</label>
                    <Textarea id={`note-${question.id}`} className="mt-1 min-h-20 bg-white" value={noteDrafts[question.id] ?? ''} onChange={(event) => setNoteDrafts((current) => ({ ...current, [question.id]: event.target.value }))} placeholder="Ví dụ: cần giải thích thêm bước cài đặt..." maxLength={4000} />
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={savingQuestionId === question.id} onClick={() => void saveNote(question.id)}>{savingQuestionId === question.id ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}Lưu ghi chú</Button>
                      <Button asChild size="sm"><Link href={faqHref(question)}>Soạn FAQ <ArrowUpRight className="ml-1 size-4" /></Link></Button>
                    </div>
                  </article>
                )) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Chưa có câu hỏi nào trong khoảng thời gian này.</p>}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </main>
  );
}
