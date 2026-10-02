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
} from '@/app/actions/support-ops';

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
}: { selectedUserId?: string; selectedCourseId?: string | null; selectedOrderId?: string | null }) {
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
      setMessage({ type: 'error', text: `${result.message || 'Không tải được evidence.'} Correlation: ${result.trace_id || 'n/a'}` });
      return;
    }
    setEvidence(result.data);
    setOrderId((current) => current || result.data?.enrollment?.orderId || '');
    setCourseVersionId((current) => current || result.data?.enrollment?.courseVersionId || '');
    setAttemptId((current) => current || result.data?.attempts[0]?.id || '');
    setMessage({ type: 'success', text: `Đã tải evidence canonical. Correlation: ${result.trace_id || 'n/a'}` });
  }

  function preview(kind: CommandKind) {
    if (reason.trim().length < 5) {
      setMessage({ type: 'error', text: 'Lý do thao tác phải có ít nhất 5 ký tự.' });
      return;
    }
    if (!userId.trim() || !courseId.trim()) {
      setMessage({ type: 'error', text: 'userId và courseId là bắt buộc.' });
      return;
    }
    if (kind === 'RECONCILE_ENROLLMENT' && (!orderId.trim() || !courseVersionId.trim())) {
      setMessage({ type: 'error', text: 'Enrollment reconcile cần orderId và courseVersionId.' });
      return;
    }
    if (kind === 'REGRADE_ATTEMPT' && !attemptId.trim()) {
      setMessage({ type: 'error', text: 'Regrade cần attemptId.' });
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
    if (!pendingCommand) return;
    setLoading(true);
    const { kind, idempotencyKey } = pendingCommand;
    const result = kind === 'RECONCILE_ENROLLMENT'
      ? await reconcileEnrollmentAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, orderId: pendingCommand.orderId, courseVersionId: pendingCommand.courseVersionId, reason: pendingCommand.reason, idempotencyKey })
      : kind === 'RECONCILE_COMPLETION'
        ? await reconcileCompletionAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, reason: pendingCommand.reason, idempotencyKey })
        : kind === 'REGRADE_ATTEMPT'
          ? await regradeAssessmentAttemptAction({ attemptId: pendingCommand.attemptId, reason: pendingCommand.reason, idempotencyKey })
          : await revokeEnrollmentAction({ userId: pendingCommand.userId, courseId: pendingCommand.courseId, reason: pendingCommand.reason, idempotencyKey });
    setLoading(false);
    if (result.success) setPendingCommand(null);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: `${result.message || (result.success ? 'Command hoàn tất.' : 'Command thất bại.')} Correlation: ${result.trace_id || 'n/a'}`,
    });
    if (result.success) await loadEvidence();
  }

  return (
    <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Activity className="size-5 text-primary" /> Evidence & bounded commands</CardTitle>
        <CardDescription>Đọc timeline canonical, preview rồi mới thực thi. Không có thao tác sửa trạng thái tùy ý hoặc truy cập DB trực tiếp.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {message && <StatusMessage type={message.type} message={message.text} />}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Support case context" aria-busy={loading}>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-muted-foreground">Người dùng</p>
            <p className="break-all font-mono text-xs">{userId || 'Chưa có context'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-muted-foreground">Khóa học</p>
            <p className="break-all font-mono text-xs">{courseId || 'Chưa có context'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-muted-foreground">Order / version</p>
            <p className="break-all font-mono text-xs">{orderId || 'MISSING'} / {courseVersionId || 'MISSING'}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <p className="text-xs text-muted-foreground">Assessment attempt</p>
            <p className="break-all font-mono text-xs">{attemptId || 'MISSING'}</p>
          </div>
          <Input className="md:col-span-2" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Lý do có thể audit (tối thiểu 5 ký tự)" aria-label="Command reason" />
          <Button variant="outline" disabled={loading || !userId.trim() || !courseId.trim()} onClick={() => void loadEvidence()}>
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Search className="mr-2 size-4" />} Tải evidence
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => preview('RECONCILE_ENROLLMENT')}>Preview paid → enrollment</Button>
          <Button size="sm" variant="outline" onClick={() => preview('RECONCILE_COMPLETION')}>Preview completion → certificate</Button>
          <Button size="sm" variant="outline" onClick={() => preview('REGRADE_ATTEMPT')}>Preview regrade</Button>
          <Button size="sm" variant="outline" onClick={() => preview('REVOKE_ENROLLMENT')}>Preview thu hồi quyền học</Button>
          {orderId && <Button asChild size="sm" variant="ghost"><Link href={`/admin/orders/${encodeURIComponent(orderId)}`}>Mở payment evidence</Link></Button>}
        </div>

        {pendingCommand && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm" role="alert">
            <p className="font-bold">Preview: {pendingCommand.kind}</p>
            <p className="mt-1 text-amber-900">Actor lấy từ gateway. Command dùng idempotency key cố định, reason “{pendingCommand.reason}”, không cho phép arbitrary status/score.</p>
            <p className="mt-1 break-all font-mono text-xs text-amber-800">{pendingCommand.idempotencyKey}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" disabled={loading} onClick={() => void executeCommand()}><PlayCircle className="mr-2 size-4" />Xác nhận thực thi</Button>
              <Button size="sm" variant="ghost" onClick={() => setPendingCommand(null)}>Hủy</Button>
            </div>
          </div>
        )}

        {evidence && (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <div className="rounded-xl border bg-white/70 p-4 text-sm">
              <p className="font-bold">Snapshot</p>
              <dl className="mt-3 space-y-2 text-xs">
                <div><dt className="text-muted-foreground">Enrollment</dt><dd className="break-all font-mono">{evidence.enrollment?.id || 'MISSING'}</dd></div>
                <div><dt className="text-muted-foreground">Course version</dt><dd className="break-all font-mono">{evidence.enrollment?.courseVersionId || 'MISSING'}</dd></div>
                <div><dt className="text-muted-foreground">Lesson evidence</dt><dd>{evidence.lessonEvidence.length}</dd></div>
                <div><dt className="text-muted-foreground">Completion decisions</dt><dd>{evidence.completionDecisions.length}</dd></div>
                <div><dt className="text-muted-foreground">Certificates</dt><dd>{evidence.certificates.length}</dd></div>
                <div><dt className="text-muted-foreground">Attempts</dt><dd>{evidence.attempts.length}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border bg-white/70 p-4">
              <p className="font-bold">Evidence timeline</p>
              {evidence.timeline.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Chưa có canonical evidence.</p> : (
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
