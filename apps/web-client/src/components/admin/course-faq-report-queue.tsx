'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { getAdminCourseFaqReportsAction, resolveAdminCourseFaqReportAction, type CourseFaqReportDto } from '@/app/actions/course-faq';
import { Button } from '@/components/ui/button';
import { scheduleTask } from '@/lib/schedule-task';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';

export function CourseFaqReportQueue() {
  const [reports, setReports] = useState<CourseFaqReportDto[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await getAdminCourseFaqReportsAction();
    if (result.success && result.data) {
      setReports(result.data);
      setMessage('');
    } else {
      setLoadError(result.message || 'Không tải được hàng đợi báo cáo.');
    }
    setLoading(false);
  }, []);

  useEffect(() => scheduleTask(() => void load()), [load]);

  const resolve = async (report: CourseFaqReportDto, action: 'HIDE' | 'DISMISS') => {
    const reason = reasons[report.id]?.trim();
    if (!reason || busyId) return;
    setBusyId(report.id);
    const result = await resolveAdminCourseFaqReportAction(report.id, {
      action,
      reason,
      ...(action === 'HIDE' ? { expectedRevision: report.faq.revision } : {}),
    });
    setBusyId(null);
    setMessage(result.message || (result.success ? 'Báo cáo đã được xử lý.' : 'Chưa xử lý được báo cáo.'));
    if (result.success) {
      setReports((current) => current.filter((item) => item.id !== report.id));
      setReasons((current) => ({ ...current, [report.id]: '' }));
    }
  };

  return (
    <main className="workspace-page max-w-5xl space-y-6 py-6 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Nội dung & chất lượng</p>
          <h1 className="mt-2 text-h1">Báo cáo FAQ</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Rà soát báo cáo cho FAQ đã ghim. Ẩn sẽ bỏ FAQ khỏi người học và ghi nhận lý do kiểm duyệt.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>Tải lại</Button>
      </header>
      {message && <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">{message}</p>}
      {loading ? <LoadingState title="Đang tải báo cáo" description="Đang lấy các trường hợp FAQ đang mở." /> : loadError && reports.length === 0 ? <ErrorState title="Chưa tải được hàng đợi báo cáo" description={loadError} onRetry={() => void load()} /> : reports.length === 0 ? <EmptyState title="Không có báo cáo đang mở" description="Báo cáo FAQ mới sẽ xuất hiện tại đây." /> : (
        <div className="space-y-4">
          {reports.map((report) => (
            <Card key={report.id} className="glass-panel rounded-2xl border-white/70">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><ShieldAlert className="size-4 text-amber-600" />{report.faq.question}</CardTitle>
                <CardDescription>{report.faq.creatorPathId ? `Lộ trình ${report.faq.creatorPathId} · v${report.faq.creatorPathRevision}` : 'FAQ trước đây'} · Báo cáo {new Date(report.createdAt).toLocaleString('vi-VN')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-4"><p className="whitespace-pre-wrap text-sm text-slate-700">{report.faq.answer}</p></div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-amber-900">Lý do báo cáo</p><p className="mt-1 whitespace-pre-wrap text-sm text-amber-950">{report.reason}</p></div>
                <div className="space-y-2"><label htmlFor={`faq-moderation-reason-${report.id}`} className="text-sm font-semibold">Lý do xử lý *</label><Textarea id={`faq-moderation-reason-${report.id}`} value={reasons[report.id] || ''} onChange={(event) => setReasons((current) => ({ ...current, [report.id]: event.target.value }))} rows={2} maxLength={2000} placeholder="Ghi chú xử lý" /></div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="destructive" disabled={!reasons[report.id]?.trim() || busyId !== null} onClick={() => void resolve(report, 'HIDE')}>{busyId === report.id && <Loader2 className="mr-2 size-4 animate-spin" />}Ẩn FAQ</Button>
                  <Button type="button" variant="outline" disabled={!reasons[report.id]?.trim() || busyId !== null} onClick={() => void resolve(report, 'DISMISS')}>Bỏ qua báo cáo</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
