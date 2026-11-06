'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BookOpen, CircleHelp, Clock3, Loader2, MessageSquareText, Save } from 'lucide-react';
import type { CreatorContentLearningAnalyticsDto } from '@lms/types';
import { getCreatorContentAnalyticsAction, saveCreatorQuestionNoteAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Textarea } from '@/components/ui/textarea';

const ranges = [7, 30, 90] as const;

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' });
}

export function CreatorContentLearningAnalytics() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<CreatorContentLearningAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getCreatorContentAnalyticsAction(days);
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể tải phân tích học tập.');
      setData(null);
    } else {
      setData(result.data);
      setNoteDrafts(Object.fromEntries(result.data.questions.map((question) => [question.id, question.privateNote ?? ''])));
    }
    setLoading(false);
  }, [days]);

  useEffect(() => { void reload(); }, [reload]);

  const totals = useMemo(() => {
    const versions = data?.contents.flatMap((content) => content.versions) ?? [];
    return {
      started: versions.reduce((total, version) => total + version.startedLearners, 0),
      completed: versions.reduce((total, version) => total + version.completedLearners, 0),
      unanswered: versions.reduce((total, version) => total + version.unansweredQuestionCount, 0),
    };
  }, [data]);

  const saveNote = async (questionId: string) => {
    setSavingQuestionId(questionId);
    setNotice('');
    const note = noteDrafts[questionId] ?? '';
    const result = await saveCreatorQuestionNoteAction(questionId, note);
    setSavingQuestionId(null);
    if (!result.success || !result.data) {
      setNotice(result.message || 'Không lưu được ghi chú. Nội dung đang nhập vẫn được giữ.');
      return;
    }
    setData((current) => current ? {
      ...current,
      questions: current.questions.map((question) => question.id === questionId ? { ...question, privateNote: result.data!.note } : question),
    } : current);
    setNotice(note.trim() ? 'Đã lưu ghi chú riêng cho bạn.' : 'Đã xóa ghi chú riêng.');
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
        title="Học viên đang học gì?"
        description="Theo dõi lượt bắt đầu và hoàn thành theo từng phiên bản Content, rồi dùng câu hỏi thực tế để cập nhật FAQ hoặc bài học."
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

      {loading ? <LoadingState title="Đang tổng hợp hoạt động học" description="Dữ liệu được tính theo Content và phiên bản đã phát hành." /> : null}
      {!loading && error ? <ErrorState title="Chưa tải được analytics" description={error} action={<Button variant="outline" onClick={() => void reload()}>Thử lại</Button>} /> : null}

      {!loading && !error && data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Lượt bắt đầu" value={totals.started.toLocaleString('vi-VN')} hint="Đếm theo người học và phiên bản" icon={<BookOpen className="size-5" />} tone="default" />
            <MetricCard label="Lượt hoàn thành" value={totals.completed.toLocaleString('vi-VN')} hint="Không gộp giữa các phiên bản" icon={<Clock3 className="size-5" />} tone="success" />
            <MetricCard label="Câu hỏi chưa trả lời" value={totals.unanswered.toLocaleString('vi-VN')} hint="Chỉ Q&A trên Content của bạn" icon={<CircleHelp className="size-5" />} tone="warning" />
          </div>

          {data.contents.length === 0 ? (
            <EmptyState icon={BookOpen} title="Chưa có Content đã xuất bản" description="Khi learner bắt đầu học hoặc đặt câu hỏi, số liệu sẽ xuất hiện tại đây." actionLabel="Mở Content" actionHref="/creator/studio/contents" />
          ) : (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader>
                <CardTitle className="text-lg">Hoạt động theo Content</CardTitle>
                <CardDescription>Số liệu tách theo phiên bản để giữ đúng mẫu số sau mỗi lần publish.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.contents.map((content) => (
                  <section key={content.contentId} className="rounded-xl border border-border/70 bg-white/70 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold text-foreground">{content.title}</h2>
                      <Button asChild size="sm" variant="ghost"><Link href={`/creator/studio/contents/${encodeURIComponent(content.contentId)}`}>Mở Content <ArrowUpRight className="ml-1 size-4" /></Link></Button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="py-2 pr-4">Phiên bản</th><th className="py-2 pr-4">Bắt đầu</th><th className="py-2 pr-4">Hoàn thành</th><th className="py-2 pr-4">Câu hỏi</th><th className="py-2">Chưa trả lời</th></tr></thead>
                        <tbody>{content.versions.map((version) => (
                          <tr key={version.courseVersionId} className="border-t border-border/60">
                            <td className="py-2 pr-4 font-medium">{version.courseVersionId.slice(0, 8)}{version.isCurrent ? <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">HIỆN TẠI</span> : null}</td>
                            <td className="py-2 pr-4">{version.startedLearners}</td><td className="py-2 pr-4">{version.completedLearners}</td><td className="py-2 pr-4">{version.questionCount}</td><td className="py-2">{version.unansweredQuestionCount}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-lg">Chủ đề được hỏi nhiều</CardTitle><CardDescription>Tổng hợp từ tag và chủ đề hiện có trong Q&A.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {data.topics.length ? data.topics.map((topic) => (
                  <div key={topic.topic} className="flex items-center justify-between gap-4 rounded-lg border border-border/60 bg-white/60 px-3 py-2.5 text-sm">
                    <span className="font-medium">{topic.topic}</span><span className="text-muted-foreground">{topic.questionCount} câu · {topic.unansweredQuestionCount} chưa trả lời</span>
                  </div>
                )) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Chưa có câu hỏi trong {days} ngày gần đây.</p>}
              </CardContent>
            </Card>

            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-lg">Câu hỏi của học viên</CardTitle><CardDescription>Ghi chú ở đây chỉ mình bạn thấy. FAQ chỉ xuất hiện sau khi bạn tự soạn và lưu.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {notice ? <p role="status" className="rounded-lg bg-primary/5 p-3 text-sm text-primary">{notice}</p> : null}
                {data.questions.length ? data.questions.map((question) => (
                  <article key={question.id} className="rounded-xl border border-border/70 bg-white/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0"><h3 className="font-semibold text-foreground">{question.title}</h3><p className="mt-1 text-xs text-muted-foreground">{question.topic}{question.tags.length ? ` · ${question.tags.join(', ')}` : ''} · {formatDate(question.createdAt)} · {question.isAnswered ? 'Đã trả lời' : 'Chưa trả lời'}</p></div>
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
