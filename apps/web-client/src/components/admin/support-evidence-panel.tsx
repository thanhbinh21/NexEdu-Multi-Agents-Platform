'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Activity, Loader2, PlayCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';
import {
  getAdminSupportEvidenceAction,
  reconcileCompletionAction,
  reconcileEnrollmentAction,
  regradeAssessmentAttemptAction,
  revokeEnrollmentAction,
  type SupportEvidenceDto,
} from '@/app/actions/support/support-ops';

type CommandKind = 'RECONCILE_ENROLLMENT' | 'RECONCILE_COMPLETION' | 'REGRADE_ATTEMPT' | 'REVOKE_ENROLLMENT';
interface PendingCommand {
  kind: CommandKind;
  idempotencyKey: string;
  userId: string;
  courseId: string;
  orderId: string;
  courseVersionId: string;
  attemptId: string;
  reason: string;
  expectedPaymentEvidenceHash?: string;
}

export function SupportEvidencePanel({
  selectedUserId,
  selectedCourseId,
  selectedOrderId,
  ticketId,
  ticketStatus,
}: {
  selectedUserId?: string;
  selectedCourseId?: string | null;
  selectedOrderId?: string | null;
  ticketId?: string;
  ticketStatus?: string;
}) {
  const isClosed = ticketStatus === 'CLOSED';
  const userId = selectedUserId || '';
  const courseId = selectedCourseId || '';
  const [orderId, setOrderId] = useState(selectedOrderId || '');
  const [courseVersionId, setCourseVersionId] = useState('');
  const [attemptId, setAttemptId] = useState('');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState<SupportEvidenceDto | null>(null);
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadEvidence() {
    if (!userId.trim() || !courseId.trim()) return;
    setLoading(true);
    const result = await getAdminSupportEvidenceAction(userId.trim(), courseId.trim());
    setLoading(false);
    if (!result.success || !result.data) {
      setMessage({ type: 'error', text: 'Chưa thể tải thông tin hỗ trợ. Hãy thử lại sau.' });
      return;
    }
    setEvidence(result.data);
    setOrderId((current) => current || result.data?.enrollment?.orderId || '');
    setCourseVersionId((current) => current || result.data?.enrollment?.courseVersionId || '');
    setAttemptId((current) => current || result.data?.attempts[0]?.id || '');
    setMessage({ type: 'success', text: 'Đã tải thông tin hỗ trợ.' });
  }

  function preview(kind: CommandKind) {
    if (reason.trim().length < 5) {
      setMessage({ type: 'error', text: 'Lý do thao tác phải có ít nhất 5 ký tự.' });
      return;
    }
    if (!userId.trim() || !courseId.trim()) {
      setMessage({ type: 'error', text: 'Hãy chọn người dùng và khóa học cần xử lý.' });
      return;
    }
    if (kind === 'RECONCILE_ENROLLMENT' && (!orderId.trim() || !courseVersionId.trim())) {
      setMessage({ type: 'error', text: 'Cần có đơn hàng và phiên bản nội dung để khôi phục quyền học.' });
      return;
    }
    if (kind === 'REGRADE_ATTEMPT' && !attemptId.trim()) {
      setMessage({ type: 'error', text: 'Hãy chọn lượt làm bài cần chấm lại.' });
      return;
    }
    setPendingCommand({
      kind,
      idempotencyKey: `${kind.toLowerCase()}:${crypto.randomUUID()}`,
      userId: userId.trim(),
      courseId: courseId.trim(),
      orderId: orderId.trim(),
      courseVersionId: courseVersionId.trim(),
      attemptId: attemptId.trim(),
      reason: reason.trim(),
    });
  }

  async function executeCommand() {
    if (!pendingCommand || isClosed) return;
    setLoading(true);
    const { kind, idempotencyKey } = pendingCommand;
    const result = kind === 'RECONCILE_ENROLLMENT'
      ? await reconcileEnrollmentAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, orderId: pendingCommand.orderId, courseVersionId: pendingCommand.courseVersionId, reason: pendingCommand.reason, idempotencyKey, ticketId })
      : kind === 'RECONCILE_COMPLETION'
        ? await reconcileCompletionAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, reason: pendingCommand.reason, idempotencyKey, ticketId })
        : kind === 'REGRADE_ATTEMPT'
          ? await regradeAssessmentAttemptAction({ attemptId: pendingCommand.attemptId, reason: pendingCommand.reason, idempotencyKey, ticketId })
          : await revokeEnrollmentAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, reason: pendingCommand.reason, idempotencyKey, ticketId });
    setLoading(false);
    if (result.success) setPendingCommand(null);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: result.success ? 'Đã hoàn tất thao tác hỗ trợ.' : 'Chưa thể hoàn tất thao tác. Hãy kiểm tra thông tin và thử lại.',
    });
    if (result.success) await loadEvidence();
  }

  return (
    <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Activity className="size-5 text-primary" /> Thông tin và xử lý hỗ trợ</CardTitle>
        <CardDescription>Kiểm tra lịch sử học tập và xem lại nội dung trước khi xác nhận xử lý.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {message && <StatusMessage type={message.type} message={message.text} />}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Thông tin yêu cầu hỗ trợ" aria-busy={loading}>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-slate-700">Người dùng</p>
            <p className="break-all font-mono text-xs">{userId || 'Chưa có thông tin'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-slate-700">Khóa học</p>
            <p className="break-all font-mono text-xs">{courseId || 'Chưa có thông tin'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-slate-700">Đơn hàng / phiên bản nội dung</p>
            <p className="break-all font-mono text-xs">{orderId || 'Chưa có thông tin'} / {courseVersionId || 'Chưa có thông tin'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-slate-700">Lượt làm bài</p>
            <p className="break-all font-mono text-xs">{attemptId || 'Chưa có thông tin'}</p>
          </div>
          <Input className="md:col-span-2" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Lý do xử lý (tối thiểu 5 ký tự)" aria-label="Lý do xử lý" />
          <Button variant="outline" disabled={loading || !userId.trim() || !courseId.trim()} onClick={() => void loadEvidence()}>
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Search className="mr-2 size-4" />} Tải thông tin
          </Button>
        </div>

        {isClosed ? (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
            Ticket hỗ trợ đã đóng (CLOSED). Chế độ chỉ đọc: đã khóa các thao tác khôi phục hoặc thu hồi quyền học trên ticket này.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => preview('RECONCILE_ENROLLMENT')}>Xem trước khôi phục quyền học</Button>
            <Button size="sm" variant="outline" onClick={() => preview('RECONCILE_COMPLETION')}>Xem trước cập nhật hoàn thành</Button>
            <Button size="sm" variant="outline" onClick={() => preview('REGRADE_ATTEMPT')}>Xem trước chấm lại bài</Button>
            <Button size="sm" variant="outline" onClick={() => preview('REVOKE_ENROLLMENT')}>Xem trước thu hồi quyền học</Button>
            {orderId && <Button asChild size="sm" variant="ghost"><Link href={`/admin/orders/${encodeURIComponent(orderId)}`}>Xem thông tin thanh toán</Link></Button>}
          </div>
        )}

        {pendingCommand && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm" role="alert">
            <p className="font-bold">Xem lại thao tác: {{ RECONCILE_ENROLLMENT: 'Khôi phục quyền học', RECONCILE_COMPLETION: 'Cập nhật hoàn thành', REGRADE_ATTEMPT: 'Chấm lại bài', REVOKE_ENROLLMENT: 'Thu hồi quyền học' }[pendingCommand.kind]}</p>
            <p className="mt-1 text-amber-900">Lý do xử lý: “{pendingCommand.reason}”. Hãy kiểm tra thông tin trước khi xác nhận.</p>

            <div className="mt-3 flex gap-2">
              <Button size="sm" disabled={loading} onClick={() => void executeCommand()}><PlayCircle className="mr-2 size-4" />Xác nhận thực thi</Button>
              <Button size="sm" variant="ghost" onClick={() => setPendingCommand(null)}>Hủy</Button>
            </div>
          </div>
        )}

        {evidence && (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <div className="rounded-xl border bg-white/70 p-4 text-sm">
              <p className="font-bold">Thông tin hiện tại</p>
              <dl className="mt-3 space-y-2 text-xs">
                <div><dt className="text-muted-foreground">Enrollment</dt><dd className="break-all font-mono">{evidence.enrollment?.id || 'Chưa có thông tin'}</dd></div>
                <div><dt className="text-muted-foreground">Phiên bản nội dung</dt><dd className="break-all font-mono">{evidence.enrollment?.courseVersionId || 'Chưa có thông tin'}</dd></div>
                <div><dt className="text-muted-foreground">Hoạt động học</dt><dd>{evidence.lessonEvidence.length}</dd></div>
                <div><dt className="text-muted-foreground">Kết quả hoàn thành</dt><dd>{evidence.completionDecisions.length}</dd></div>
                <div><dt className="text-muted-foreground">Chứng chỉ</dt><dd>{evidence.certificates.length}</dd></div>
                <div><dt className="text-muted-foreground">Lượt làm bài</dt><dd>{evidence.attempts.length}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border bg-white/70 p-4">
              <p className="font-bold">Lịch sử xử lý</p>
              {evidence.timeline.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Chưa có lịch sử xử lý.</p> : (
                <ol className="mt-3 space-y-3">
                  {evidence.timeline.map((item, index) => (
                    <li key={`${item.type}:${item.resourceId}:${index}`} className="border-l-2 border-primary/25 pl-3 text-sm">
                      <p className="font-semibold">{item.type}</p>
                      <p className="text-xs text-muted-foreground">{new Date(item.occurredAt).toLocaleString('vi-VN')} · {item.summary}</p>
                      <p className="break-all font-mono text-[11px] text-muted-foreground">{item.resourceId}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
