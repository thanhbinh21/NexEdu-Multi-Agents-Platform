'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { getAdminCourseFaqReportsAction, resolveAdminCourseFaqReportAction, type CourseFaqReportDto } from '@/app/actions/course-faq';
import { AdminDataState } from '@/components/admin/admin-primitives';
import { Button } from '@/components/ui/button';
import { scheduleTask } from '@/lib/schedule-task';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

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
    <section aria-labelledby="faq-reports-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-card/85 p-4 shadow-xs">
        <div>
          <h2 id="faq-reports-heading" className="text-sm font-bold text-foreground">
            Báo cáo FAQ
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Rà soát báo cáo cho FAQ đã ghim. Ẩn sẽ bỏ FAQ khỏi người học và ghi nhận lý do kiểm duyệt.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Tải lại
        </Button>
      </div>

      {message && (
        <p role="status" className="rounded-xl border border-border/70 bg-card/90 px-4 py-3 text-sm">
          {message}
        </p>
      )}

      <AdminDataState
        loading={loading}
        error={reports.length === 0 ? loadError : null}
        onRetry={() => void load()}
        empty={!loading && !loadError && reports.length === 0}
        emptyTitle="Không có báo cáo đang mở"
        emptyDescription="Báo cáo FAQ mới sẽ xuất hiện tại đây."
      >
        <div className="space-y-4">
          {reports.map((report) => (
            <Card key={report.id} className="glass-panel rounded-2xl border-white/70">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="size-4 text-amber-600" aria-hidden="true" />
                  {report.faq.question}
                </CardTitle>
                <CardDescription>
                  {report.faq.creatorPathId ? `Lộ trình ${report.faq.creatorPathId} · v${report.faq.creatorPathRevision}` : 'FAQ trước đây'} · Báo cáo{' '}
                  {new Date(report.createdAt).toLocaleString('vi-VN')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{report.faq.answer}</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-900">Lý do báo cáo</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-amber-950">{report.reason}</p>
                </div>
                <div className="space-y-2">
                  <label htmlFor={`faq-moderation-reason-${report.id}`} className="text-sm font-semibold">
                    Lý do xử lý *
                  </label>
                  <Textarea
                    id={`faq-moderation-reason-${report.id}`}
                    value={reasons[report.id] || ''}
                    onChange={(event) => setReasons((current) => ({ ...current, [report.id]: event.target.value }))}
                    rows={2}
                    maxLength={2000}
                    placeholder="Ghi chú xử lý"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={!reasons[report.id]?.trim() || busyId !== null}
                    onClick={() => void resolve(report, 'HIDE')}
                  >
                    {busyId === report.id && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
                    Ẩn FAQ
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!reasons[report.id]?.trim() || busyId !== null}
                    onClick={() => void resolve(report, 'DISMISS')}
                  >
                    Bỏ qua báo cáo
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </AdminDataState>
    </section>
  );
}
