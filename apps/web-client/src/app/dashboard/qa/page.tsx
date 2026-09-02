'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, RefreshCw } from 'lucide-react';
import { listMyQuestionsAction, type QaQuestion, type QaQuestionList } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { scheduleTask } from '@/lib/schedule-task';

type QaStatus = QaQuestionList['status'];

const STATUS_OPTIONS: Array<{ value: QaStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'open', label: 'Chưa có trả lời' },
  { value: 'answered', label: 'Đã có trả lời' },
];

export default function DashboardQaPage() {
  const [status, setStatus] = useState<QaStatus>('all');
  const [data, setData] = useState<QaQuestionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    const result = await listMyQuestionsAction(status, 1, 20);
    if (result.success && result.data) setData(result.data);
    else setErrorMessage(result.message || 'Không thể tải danh sách câu hỏi.');
    setLoading(false);
  }, [status]);

  useEffect(() => scheduleTask(() => { void load(); }), [load]);

  const questions = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            <MessageCircle className="size-3.5" /> Learning continuity
          </div>
          <h1 className="workspace-page-title">Hỏi đáp của tôi</h1>
          <p className="workspace-page-description">Tất cả thread được giữ lại để bạn tiếp tục từ đúng ngữ cảnh khóa học và bài học.</p>
        </div>
        <Button variant="outline" className="rounded-xl font-semibold" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} /> Làm mới
        </Button>
      </div>

      {errorMessage && <StatusMessage type="error" message={errorMessage} />}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc trạng thái câu hỏi">
        {STATUS_OPTIONS.map((option) => (
          <Button key={option.value} type="button" variant={status === option.value ? 'default' : 'outline'} className="rounded-xl" onClick={() => setStatus(option.value)} role="tab" aria-selected={status === option.value}>
            {option.label}
          </Button>
        ))}
      </div>

      <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
        <CardHeader>
          <CardTitle className="text-base">Thread của bạn</CardTitle>
          <CardDescription className="text-xs">{data ? `${data.pagination.total} câu hỏi` : 'Đang tải dữ liệu'}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground" role="status">Đang tải câu hỏi…</p>
          ) : questions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white/40 py-12 text-center">
              <MessageCircle className="mx-auto mb-3 size-10 text-muted-foreground/40" />
              <p className="text-sm font-semibold">Chưa có thread phù hợp</p>
              <p className="mt-1 text-xs text-muted-foreground">Bạn có thể đặt câu hỏi ngay trong trang học của khóa học.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {questions.map((question: QaQuestion) => (
                <Link key={question.id} href={`/qa/${encodeURIComponent(question.id)}`} className="block rounded-xl border border-slate-200 bg-white/60 p-4 transition-colors hover:border-primary/40 hover:bg-white">
                  <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground">{question.title}</p>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{question.content}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${question.isAnswered ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {question.isAnswered ? 'Đã trả lời' : 'Đang chờ'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-medium text-muted-foreground">
                    {question.courseTitle || 'Khóa học'}{question.lessonTitle ? ` · ${question.lessonTitle}` : ''} · {new Date(question.createdAt).toLocaleDateString('vi-VN')}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
