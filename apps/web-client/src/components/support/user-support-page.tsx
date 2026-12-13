'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import { CheckCircle2, Clock3, Headphones, Loader2, MessageSquarePlus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';
import { resolveSupportTicketRequest } from '@/lib/support/support-ticket';
import {
  createSupportTicketAction,
  getSupportTicketAction,
  getMySupportTicketsAction,
  replySupportTicketAction,
  type SupportTicketCategory,
  type SupportTicketDto,
} from '@/app/actions/support/support';

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  PAYMENT: 'Thanh toán',
  COURSE: 'Khóa học',
  ACCOUNT: 'Tài khoản',
  SYSTEM: 'Lỗi hệ thống',
  OTHER: 'Khác',
};

export default function DashboardSupportPage() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTicketValues = searchParams.getAll('ticketId');
  const ticketRequest = resolveSupportTicketRequest(requestedTicketValues);
  const hasRequestedTicket = ticketRequest.kind !== 'none';
  const requestedTicketQuery = JSON.stringify(requestedTicketValues);
  const sourceRoute = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const ownerId = user?.id;
  const currentOwnerId = useRef(ownerId);
  const currentTicketQuery = useRef(requestedTicketQuery);
  const currentSubmissionScope = useRef({ ownerId: ownerId || '', sourceRoute });
  const loadVersion = useRef(0);
  const loadScope = JSON.stringify([ownerId ?? null, requestedTicketQuery]);
  const previousLoadScope = useRef(loadScope);
  useLayoutEffect(() => {
    currentOwnerId.current = ownerId;
    currentTicketQuery.current = requestedTicketQuery;
    currentSubmissionScope.current = { ownerId: ownerId || '', sourceRoute };
    if (previousLoadScope.current !== loadScope) {
      previousLoadScope.current = loadScope;
      loadVersion.current += 1;
    }
  }, [ownerId, requestedTicketQuery, loadScope, sourceRoute]);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [ticketsOwnerId, setTicketsOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reviewingTicketSubmission, setReviewingTicketSubmission] = useState(false);
  const [unknownTicketSubmission, setUnknownTicketSubmission] = useState<{
    ownerId: string;
    commandId: string;
    sourceRoute: string;
    startedAt: string;
    subject: string;
    description: string;
    category: SupportTicketCategory;
    courseId?: string;
    orderId?: string;
    reviewed: boolean;
  } | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketLoadFailed, setTicketLoadFailed] = useState(false);
  const [pendingReply, setPendingReply] = useState<{
    ownerId: string;
    ticketId: string;
    message: string;
    commandId: string;
  } | null>(null);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'OTHER' as SupportTicketCategory,
  });
  const [formOwnerId, setFormOwnerId] = useState<string | undefined>(ownerId);
  const ticketContext = useMemo(() => ({
    courseId: searchParams.get('courseId') || undefined,
    orderId: searchParams.get('orderId') || undefined,
    sourceRoute: `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`,
  }), [pathname, searchParams]);
  const currentSelectedId = useRef(selectedId);
  const replyDraftsRef = useRef(replyDrafts);
  const replyingRef = useRef(false);
  const submittingRef = useRef(false);
  const ticketSubmissionGeneration = useRef(0);
  const previousOwnerId = useRef(ownerId);
  useLayoutEffect(() => {
    currentSelectedId.current = selectedId;
    replyDraftsRef.current = replyDrafts;
    if (previousOwnerId.current !== ownerId) {
      previousOwnerId.current = ownerId;
      ticketSubmissionGeneration.current += 1;
      submittingRef.current = false;
      setSubmitting(false);
      replyingRef.current = false;
      setReplying(false);
      setReplyDrafts({});
      setPendingReply(null);
      setUnknownTicketSubmission(null);
      setReviewingTicketSubmission(false);
      setFormOwnerId(ownerId);
      setForm({ subject: '', description: '', category: 'OTHER' });
      setStatus(null);
    }
  }, [ownerId, replyDrafts, selectedId]);

  function updateReplyDraft(ticketId: string, message: string) {
    const next = { ...replyDraftsRef.current, [ticketId]: message };
    replyDraftsRef.current = next;
    setReplyDrafts(next);
  }

  async function loadTickets(requestOwnerId = ownerId) {
    const version = ++loadVersion.current;
    const requestTicketQuery = requestedTicketQuery;
    if (!requestOwnerId) {
      setTickets([]);
      setTicketsOwnerId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setTicketLoadFailed(false);
    const result = await getMySupportTicketsAction(requestOwnerId).catch(() => null);
    if (version !== loadVersion.current || currentOwnerId.current !== requestOwnerId || currentTicketQuery.current !== requestTicketQuery) return;
    if (result?.success && result.data) {
      const data = result.data;
      setTickets(data);
      setTicketsOwnerId(requestOwnerId);
      setTicketLoadFailed(false);
      const requestedTicketAvailable = ticketRequest.kind === 'none'
        || (ticketRequest.kind === 'ticket' && data.some((ticket) => ticket.id === ticketRequest.id));
      setSelectedId((current) => {
        if (ticketRequest.kind === 'invalid') return '__invalid_requested_ticket__';
        if (ticketRequest.kind === 'ticket') return ticketRequest.id;
        return data.some((ticket) => ticket.id === current) ? current : data[0]?.id || '';
      });
      if (hasRequestedTicket && !requestedTicketAvailable) {
        setStatus({ type: 'error', message: 'Không tìm thấy ticket hoặc tài khoản hiện tại không có quyền xem ticket này.' });
      } else if (hasRequestedTicket) {
        setStatus(null);
      }
    } else {
      const message = result?.message || 'Không thể xác minh danh sách yêu cầu hỗ trợ.';
      setTicketLoadFailed(true);
      setStatus({ type: 'error', message });
      toast('error', 'Tải hỗ trợ thất bại', message);
    }
    if (version === loadVersion.current && currentOwnerId.current === requestOwnerId && currentTicketQuery.current === requestTicketQuery) setLoading(false);
  }

  function commitTicketSnapshot(ticket: SupportTicketDto) {
    loadVersion.current += 1;
    setTickets((items) => items.map((item) => item.id === ticket.id ? ticket : item));
    setTicketsOwnerId(ticket.userId);
    setLoading(false);
    setTicketLoadFailed(false);
  }

  useEffect(() => {
    return scheduleTask(() => { setSubmitting(false); setReplying(false); });
  }, [ownerId]);

  useEffect(() => {
    return scheduleTask(() => {
      setTickets([]);
      setTicketsOwnerId(null);
      setSelectedId('');
      setTicketLoadFailed(false);
      if (!isAuthenticated || !ownerId) { setLoading(false); return; }
      void loadTickets(ownerId);
    });
  }, [isAuthenticated, ownerId, requestedTicketQuery]);

  const currentTickets = ticketsOwnerId === ownerId ? tickets : [];
  const currentForm = formOwnerId === ownerId ? form : { subject: '', description: '', category: 'OTHER' as SupportTicketCategory };
  const subjectTooShort = currentForm.subject.length > 0 && currentForm.subject.trim().length < 6;
  const descriptionTooShort = currentForm.description.length > 0 && currentForm.description.trim().length < 10;
  const unknownSubmissionForOwner = unknownTicketSubmission?.ownerId === ownerId ? unknownTicketSubmission : null;
  const ticketSubmissionNeedsReview = Boolean(unknownTicketSubmission && unknownTicketSubmission.ownerId === ownerId && !unknownTicketSubmission.reviewed);
  const selectedTicket = currentTickets.find((ticket) => ticket.id === selectedId)
    || (selectedId ? null : currentTickets[0] || null);
  const replyMessage = selectedTicket ? replyDrafts[selectedTicket.id] || '' : '';
  const stats = useMemo(() => ({
    total: currentTickets.length,
    open: currentTickets.filter((ticket) => ticket.status === 'OPEN' || ticket.status === 'IN_PROGRESS').length,
    closed: currentTickets.filter((ticket) => ticket.status === 'CLOSED').length,
  }), [currentTickets]);

  async function submitTicket() {
    const requestOwnerId = ownerId;
    if (!requestOwnerId || submittingRef.current || (unknownTicketSubmission?.ownerId === requestOwnerId && !unknownTicketSubmission.reviewed) || formOwnerId !== requestOwnerId) return;
    const requestForm = currentForm;
    const requestTicketQuery = requestedTicketQuery;
    const canReuseCommand = unknownTicketSubmission?.ownerId === requestOwnerId
      && unknownTicketSubmission.reviewed
      && unknownTicketSubmission.subject === requestForm.subject.trim()
      && unknownTicketSubmission.description === requestForm.description.trim()
      && unknownTicketSubmission.category === requestForm.category
      && unknownTicketSubmission.courseId === ticketContext.courseId
      && unknownTicketSubmission.orderId === ticketContext.orderId
      && unknownTicketSubmission.sourceRoute === ticketContext.sourceRoute;
    const submission = {
      ownerId: requestOwnerId,
      commandId: canReuseCommand ? unknownTicketSubmission.commandId : globalThis.crypto.randomUUID(),
      sourceRoute: ticketContext.sourceRoute,
      startedAt: new Date().toISOString(),
      subject: requestForm.subject.trim(),
      description: requestForm.description.trim(),
      category: requestForm.category,
      courseId: ticketContext.courseId,
      orderId: ticketContext.orderId,
      reviewed: false,
    };
    const requestGeneration = ++ticketSubmissionGeneration.current;
    const requestScope = { ownerId: requestOwnerId, sourceRoute: ticketContext.sourceRoute };
    const isCurrentSubmission = () => requestScope.ownerId === currentSubmissionScope.current.ownerId
      && requestScope.sourceRoute === currentSubmissionScope.current.sourceRoute;
    setStatus(null);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await createSupportTicketAction({
        commandId: submission.commandId,
        subject: requestForm.subject.trim(),
        description: requestForm.description.trim(),
        category: requestForm.category,
        priority: requestForm.category === 'PAYMENT' || requestForm.category === 'SYSTEM' ? 'HIGH' : 'NORMAL',
        ...ticketContext,
      }, requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (!isCurrentSubmission() && result.success) {
        setStatus({ type: 'success', message: 'Ticket đã được tạo từ ngữ cảnh trang trước. Biểu mẫu hiện tại vẫn được giữ; hãy kiểm tra trước khi gửi tiếp.' });
        return;
      }
      if (result.success && result.data) {
        setStatus({ type: 'success', message: 'Đã gửi yêu cầu hỗ trợ.' });
        toast('success', 'Đã gửi yêu cầu hỗ trợ');
        setForm({ subject: '', description: '', category: 'OTHER' });
        setUnknownTicketSubmission(null);
        if (currentTicketQuery.current === requestTicketQuery) {
          await loadTickets(requestOwnerId);
          if (currentOwnerId.current !== requestOwnerId || currentTicketQuery.current !== requestTicketQuery) return;
          setSelectedId(result.data.id);
        }
      } else {
        const message = result.message || 'Không thể gửi yêu cầu hỗ trợ. Nội dung đã được giữ.';
        if (result.code >= 500 || result.code === 409) {
          setUnknownTicketSubmission(submission);
          setStatus({ type: 'error', message: 'Kết quả gửi ticket chưa rõ. Nội dung được giữ và nút gửi sẽ mở lại sau khi tải danh sách ticket để đối chiếu.' });
          return;
        }
        setStatus({ type: 'error', message });
        toast('error', 'Gửi yêu cầu thất bại', message);
      }
    } catch {
      if (currentOwnerId.current === requestOwnerId) {
        setUnknownTicketSubmission(submission);
        setStatus({ type: 'error', message: isCurrentSubmission()
          ? 'Chưa xác minh được kết quả gửi ticket. Nội dung vẫn còn trên biểu mẫu.'
          : 'Chưa xác minh được kết quả gửi ticket ở route trước. Nội dung được giữ; hãy đối chiếu danh sách trước khi gửi lại.' });
      }
    } finally {
      if (ticketSubmissionGeneration.current === requestGeneration) {
        submittingRef.current = false;
        if (currentOwnerId.current === requestOwnerId) setSubmitting(false);
      }
    }
  }

  async function reviewUnknownTicketSubmission() {
    const pending = unknownTicketSubmission;
    if (!pending || pending.ownerId !== ownerId || reviewingTicketSubmission) return;
    const checkOwnerId = ownerId;
    setReviewingTicketSubmission(true);
    try {
      const result = await getMySupportTicketsAction(checkOwnerId).catch(() => null);
      if (currentOwnerId.current !== checkOwnerId || unknownTicketSubmission?.startedAt !== pending.startedAt) return;
      if (!result?.success || !result.data) {
        setStatus({ type: 'error', message: 'Chưa tải được danh sách ticket. Nội dung vẫn được giữ và chưa thể gửi lại.' });
        return;
      }
      setTickets(result.data);
      setTicketsOwnerId(checkOwnerId);
      const matchingTicket = result.data.find((ticket) => ticket.id === pending.commandId);
      if (matchingTicket) {
        setUnknownTicketSubmission(null);
        if (currentSubmissionScope.current.sourceRoute === pending.sourceRoute) {
          setForm({ subject: '', description: '', category: 'OTHER' });
          setSelectedId(matchingTicket.id);
        }
        setStatus({ type: 'success', message: 'Danh sách xác nhận ticket từ lần gửi trước. Bản nháp đã được đối chiếu.' });
      } else {
        setUnknownTicketSubmission({ ...pending, reviewed: true });
        setStatus({ type: 'error', message: 'Danh sách đã tải nhưng chưa thấy ticket trùng đầy đủ. Điều đó không chứng minh lần gửi cũ chưa được ghi nhận; hãy kiểm tra ticket thủ công trước khi chọn gửi lại.' });
      }
    } finally {
      if (currentOwnerId.current === checkOwnerId) setReviewingTicketSubmission(false);
    }
  }


  async function submitReply() {
    if (!selectedTicket || !replyMessage.trim() || replyingRef.current) return;
    const requestOwnerId = ownerId;
    if (!requestOwnerId) return;
    const ticketId = selectedTicket.id;
    const requestMessage = replyMessage.trim();
    if (pendingReply && (pendingReply.ownerId !== requestOwnerId || pendingReply.ticketId !== ticketId || pendingReply.message !== requestMessage)) return;
    const attempt = {
      ownerId: requestOwnerId,
      ticketId,
      message: requestMessage,
      commandId: pendingReply?.commandId || globalThis.crypto.randomUUID(),
    };
    const isSameSelection = () => currentOwnerId.current === requestOwnerId && currentSelectedId.current === ticketId;
    replyingRef.current = true;
    setReplying(true);
    try {
      const result = await replySupportTicketAction(ticketId, requestMessage, requestOwnerId, attempt.commandId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success && result.data) {
        commitTicketSnapshot(result.data);
        if (replyDraftsRef.current[ticketId] === requestMessage) updateReplyDraft(ticketId, '');
        setPendingReply((current) => current?.commandId === attempt.commandId ? null : current);
        if (isSameSelection()) toast('success', 'Đã gửi phản hồi');
      } else if (result.code >= 500 || result.code === 409) {
        setPendingReply(attempt);
        setStatus({ type: 'error', message: 'Kết quả gửi phản hồi chưa rõ. Đang đối chiếu chính ticket này trước khi cho phép thử lại.' });
        await reconcileReply(attempt);
      } else {
        setPendingReply((current) => current?.commandId === attempt.commandId ? null : current);
        const message = result.message || 'Không thể gửi phản hồi. Bản nháp vẫn được giữ.';
        if (isSameSelection()) setStatus({ type: 'error', message });
      }
    } catch {
      if (currentOwnerId.current === requestOwnerId) {
        setPendingReply(attempt);
        setStatus({ type: 'error', message: 'Kết quả gửi phản hồi chưa rõ. Bản nháp được giữ và ticket đang được đối chiếu trước khi thử lại.' });
        await reconcileReply(attempt);
      }
    } finally {
      replyingRef.current = false;
      if (currentOwnerId.current === requestOwnerId) setReplying(false);
    }
  }

  async function reconcileReply(attempt: NonNullable<typeof pendingReply>) {
    try {
      const result = await getSupportTicketAction(attempt.ticketId, attempt.ownerId);
      if (currentOwnerId.current !== attempt.ownerId) return false;
      if (!result.success || !result.data) {
        setStatus({ type: 'error', message: 'Chưa xác minh được ticket sau khi gửi. Không gửi lại phản hồi; hãy tải lại ticket để đối chiếu.' });
        return false;
      }
      commitTicketSnapshot(result.data);
      const replyFound = result.data.replies.some((reply) => reply.id === attempt.commandId
        && reply.authorId === attempt.ownerId
        && reply.message === attempt.message);
      if (replyFound) {
        setPendingReply((current) => current?.commandId === attempt.commandId ? null : current);
        if (replyDraftsRef.current[attempt.ticketId] === attempt.message) updateReplyDraft(attempt.ticketId, '');
        if (currentSelectedId.current === attempt.ticketId) setStatus({ type: 'success', message: 'Phản hồi đã được ghi nhận trên ticket.' });
      } else if (currentSelectedId.current === attempt.ticketId) {
        setStatus({ type: 'error', message: 'Chưa thấy phản hồi mới trên ticket. Bản nháp được giữ; hãy kiểm tra lịch sử trước khi gửi lại.' });
      }
      return true;
    } catch {
      if (currentOwnerId.current === attempt.ownerId) setStatus({ type: 'error', message: 'Chưa xác minh được ticket sau khi gửi. Không gửi lại phản hồi; hãy tải lại ticket để đối chiếu.' });
      return false;
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hỗ trợ nền tảng"
        title="Hỗ trợ nền tảng (Admin)"
        description="Gửi yêu cầu về tài khoản, thanh toán, đơn hàng hoặc sự cố kỹ thuật tới Ban quản trị. Để hỏi về kiến thức bài giảng, hãy dùng Hỏi đáp bài học với Creator."
        variant="workspace"
      />

      {status && <StatusMessage type={status.type} message={status.message} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Tổng ticket"
          value={loading ? '...' : stats.total.toLocaleString('vi-VN')}
          hint="Yêu cầu đã gửi"
          icon={<Headphones className="size-4" />}
          tone="default"
        />
        <MetricCard
          label="Đang xử lý"
          value={loading ? '...' : stats.open.toLocaleString('vi-VN')}
          hint="Mới hoặc đang xử lý"
          icon={<Clock3 className="size-4" />}
          tone="primary"
        />
        <MetricCard
          label="Đã đóng"
          value={loading ? '...' : stats.closed.toLocaleString('vi-VN')}
          hint="Yêu cầu đã kết thúc"
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Left Primary Zone: Unified Ticket Inbox & Conversation Thread */}
        <Card className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-semibold text-slate-900">Yêu cầu của tôi</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Theo dõi phản hồi từ ban quản trị trong từng ticket.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6"><LoadingState title="Đang tải ticket..." /></div>
            ) : currentTickets.length === 0 && ticketLoadFailed ? (
              <div className="p-6">
                <ErrorState
                  title="Không thể xác minh danh sách ticket"
                  description="Ticket chưa được tải nên không thể kết luận tài khoản không có yêu cầu hỗ trợ."
                  onRetry={() => void loadTickets(ownerId)}
                />
              </div>
            ) : currentTickets.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Headphones}
                  title="Bạn chưa gửi yêu cầu hỗ trợ nào"
                  description="Tạo ticket mới ở khung bên cạnh nếu cần hỗ trợ về thanh toán, khóa học hoặc tài khoản."
                />
              </div>
            ) : (
              <div className="grid md:grid-cols-[270px_minmax(0,1fr)] md:divide-x md:divide-slate-100">
                <div className="divide-y divide-slate-100" role="group" aria-label="Danh sách ticket của tôi">
                  {currentTickets.map((ticket) => {
                    const active = selectedTicket?.id === ticket.id;
                    return (
                      <button
                        key={ticket.id}
                        type="button"
                        onClick={() => setSelectedId(ticket.id)}
                        aria-pressed={active}
                        className={`relative w-full px-4 py-3.5 text-left text-sm transition-colors ${
                          active
                            ? 'bg-primary/[0.06] before:absolute before:bottom-2 before:left-0 before:top-2 before:w-[3px] before:rounded-r-full before:bg-primary'
                            : 'bg-white hover:bg-slate-50/80'
                        }`}
                      >
                        <p className="line-clamp-2 font-semibold text-slate-900">{ticket.subject}</p>
                        <p className="mt-1 text-xs text-slate-500">{CATEGORY_LABEL[ticket.category]}</p>
                        <div className="mt-2">
                          <StatusBadge status={ticket.status} size="sm" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedTicket && (
                  <div className="space-y-5 p-5 sm:p-6">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">{selectedTicket.subject}</h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{CATEGORY_LABEL[selectedTicket.category]}</span>
                        <span aria-hidden="true">·</span>
                        <StatusBadge status={selectedTicket.status} size="sm" />
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{new Date(selectedTicket.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-sm leading-relaxed text-slate-800">
                        {selectedTicket.description}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {selectedTicket.replies.length === 0 ? (
                        <p className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 text-xs text-slate-500">
                          Chưa có phản hồi. Admin sẽ trả lời tại đây.
                        </p>
                      ) : (
                        selectedTicket.replies.map((reply) => (
                          <div
                            key={reply.id}
                            className={`rounded-xl border p-3.5 ${
                              reply.authorRole === 'ADMIN'
                                ? 'border-primary/20 bg-primary/[0.04]'
                                : 'border-slate-200/80 bg-white'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-500">
                              {reply.authorRole === 'ADMIN' ? 'Admin' : 'Bạn'} · <span className="tabular-nums">{new Date(reply.createdAt).toLocaleString('vi-VN')}</span>
                            </p>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800">{reply.message}</p>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedTicket.status !== 'CLOSED' && (
                      <div className="space-y-2 border-t border-slate-100 pt-4">
                        {pendingReply?.ticketId === selectedTicket.id && pendingReply.ownerId === ownerId && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
                            Kết quả gửi chưa được xác minh. Không gửi lại nội dung này trước khi đối chiếu lịch sử ticket.
                            <Button type="button" variant="outline" size="sm" className="ml-2" disabled={replying} onClick={() => void reconcileReply(pendingReply)}>Tải lại ticket</Button>
                          </div>
                        )}
                        <label htmlFor="support-reply" className="block text-xs font-semibold text-slate-700">
                          Phản hồi thêm
                        </label>
                        <Textarea
                          id="support-reply"
                          className="min-h-24 rounded-xl"
                          value={replyMessage}
                          disabled={pendingReply?.ticketId === selectedTicket.id}
                          onChange={(event) => updateReplyDraft(selectedTicket.id, event.target.value)}
                          placeholder="Nhập nội dung phản hồi của bạn..."
                          maxLength={5000}
                        />
                        <Button
                          type="button"
                          className="rounded-xl"
                          disabled={replying || replyMessage.trim().length < 2 || Boolean(pendingReply && pendingReply.ticketId !== selectedTicket.id)}
                          onClick={submitReply}
                        >
                          {replying ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                          Gửi phản hồi
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Sticky Zone: Create New Support Ticket */}
        <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:sticky xl:top-20">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <MessageSquarePlus className="size-4 text-primary" />
              Tạo yêu cầu mới
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Mô tả rõ vấn đề để ban quản trị hỗ trợ nhanh hơn.
            </CardDescription>
            {(ticketContext.courseId || ticketContext.orderId) && (
              <p className="mt-2 rounded-xl border border-primary/20 bg-primary/[0.06] p-2.5 text-xs font-medium text-primary">
                Yêu cầu sẽ tự động đính kèm ngữ cảnh {ticketContext.courseId ? 'khóa học' : ''}
                {ticketContext.courseId && ticketContext.orderId ? ' và ' : ''}
                {ticketContext.orderId ? 'đơn hàng liên quan' : ''}.
              </p>
            )}
          </CardHeader>
          <CardContent className="pt-5">
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submitTicket(); }}>
              {unknownSubmissionForOwner && (
                <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
                  <p>Gửi ticket chưa có kết quả xác nhận. Giữ nội dung này và tải danh sách trước khi thử lại.</p>
                  <p className="text-xs">Đang đối chiếu: {unknownSubmissionForOwner.subject} · {CATEGORY_LABEL[unknownSubmissionForOwner.category]} · {new Date(unknownSubmissionForOwner.startedAt).toLocaleString('vi-VN')}</p>
                  {unknownSubmissionForOwner.reviewed ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => {
                      setUnknownTicketSubmission(null);
                      setStatus({ type: 'error', message: 'Đã mở lại biểu mẫu sau khi đối chiếu. Nếu ticket cũ xuất hiện muộn, không gửi trùng yêu cầu.' });
                    }}>
                      Đã kiểm tra, cho phép gửi lại
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" size="sm" disabled={reviewingTicketSubmission} onClick={() => void reviewUnknownTicketSubmission()}>
                      {reviewingTicketSubmission ? 'Đang tải danh sách...' : 'Tải danh sách ticket để đối chiếu'}
                    </Button>
                  )}
                </div>
              )}
              <div className="space-y-1.5">
                <label htmlFor="support-subject" className="block text-xs font-semibold text-slate-700">
                  Tiêu đề
                </label>
                <Input
                  id="support-subject"
                  value={currentForm.subject}
                  required
                  minLength={6}
                  maxLength={160}
                  aria-invalid={subjectTooShort}
                  aria-describedby="support-subject-hint"
                  disabled={submitting || Boolean(unknownSubmissionForOwner)}
                  onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                  placeholder="VD: Chưa kích hoạt khóa học sau thanh toán"
                  className="rounded-xl"
                />
                <p id="support-subject-hint" className={`text-xs ${subjectTooShort ? 'text-destructive' : 'text-slate-500'}`}>
                  {subjectTooShort ? 'Tiêu đề cần ít nhất 6 ký tự.' : 'Tiêu đề cần tối thiểu 6 ký tự.'}
                </p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="support-category" className="block text-xs font-semibold text-slate-700">
                  Nhóm vấn đề
                </label>
                <SoftSelect
                  id="support-category"
                  value={currentForm.category}
                  disabled={submitting || Boolean(unknownSubmissionForOwner)}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, category: value as SupportTicketCategory }))}
                  options={Object.entries(CATEGORY_LABEL).map(([val, lbl]) => ({
                    label: lbl,
                    value: val,
                  }))}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="support-description" className="block text-xs font-semibold text-slate-700">
                  Mô tả chi tiết
                </label>
                <Textarea
                  id="support-description"
                  className="min-h-28 rounded-xl"
                  value={currentForm.description}
                  required
                  minLength={10}
                  aria-invalid={descriptionTooShort}
                  aria-describedby="support-description-hint"
                  disabled={submitting || Boolean(unknownSubmissionForOwner)}
                  onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                  placeholder="Mô tả cụ thể vấn đề hoặc các thông tin liên quan."
                  maxLength={5000}
                />
                <p id="support-description-hint" className={`text-xs ${descriptionTooShort ? 'text-destructive' : 'text-slate-500'}`}>
                  {descriptionTooShort ? 'Mô tả cần ít nhất 10 ký tự.' : 'Mô tả cần tối thiểu 10 ký tự.'}
                </p>
              </div>
              <Button
                className="w-full rounded-xl"
                type="submit"
                disabled={submitting || Boolean(unknownSubmissionForOwner) || ticketSubmissionNeedsReview || currentForm.subject.trim().length < 6 || currentForm.description.trim().length < 10}
              >
                {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
                Gửi yêu cầu
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
