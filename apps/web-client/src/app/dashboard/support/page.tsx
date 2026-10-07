'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import { Headphones, Loader2, MessageSquarePlus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';
import { resolveSupportTicketRequest } from '@/lib/support-ticket';
import {
  createSupportTicketAction,
  getMySupportTicketsAction,
  replySupportTicketAction,
  type SupportTicketCategory,
  type SupportTicketDto,
} from '@/app/actions/support';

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
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const ownerId = user?.id;
  const currentOwnerId = useRef(ownerId);
  const currentTicketQuery = useRef(requestedTicketQuery);
  const loadVersion = useRef(0);
  const loadScope = JSON.stringify([ownerId ?? null, requestedTicketQuery]);
  const previousLoadScope = useRef(loadScope);
  useLayoutEffect(() => {
    currentOwnerId.current = ownerId;
    currentTicketQuery.current = requestedTicketQuery;
    if (previousLoadScope.current !== loadScope) {
      previousLoadScope.current = loadScope;
      loadVersion.current += 1;
    }
  }, [ownerId, requestedTicketQuery, loadScope]);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [ticketsOwnerId, setTicketsOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [replying, setReplying] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'OTHER' as SupportTicketCategory,
  });
  const ticketContext = useMemo(() => ({
    courseId: searchParams.get('courseId') || undefined,
    orderId: searchParams.get('orderId') || undefined,
    sourceRoute: `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`,
  }), [pathname, searchParams]);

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
    const result = await getMySupportTicketsAction(requestOwnerId);
    if (version !== loadVersion.current || currentOwnerId.current !== requestOwnerId || currentTicketQuery.current !== requestTicketQuery) return;
    if (result.success && result.data) {
      const data = result.data;
      setTickets(data);
      setTicketsOwnerId(requestOwnerId);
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
      const message = result.message || 'Không thể tải yêu cầu hỗ trợ.';
      setStatus({ type: 'error', message });
      toast('error', 'Tải hỗ trợ thất bại', message);
    }
    if (version === loadVersion.current && currentOwnerId.current === requestOwnerId && currentTicketQuery.current === requestTicketQuery) setLoading(false);
  }

  useEffect(() => {
    return scheduleTask(() => { setSubmitting(false); setReplying(false); });
  }, [ownerId]);

  useEffect(() => {
    return scheduleTask(() => {
      setTickets([]);
      setTicketsOwnerId(null);
      setSelectedId('');
      setReplyMessage('');
      if (!isAuthenticated || !ownerId) { setLoading(false); return; }
      void loadTickets(ownerId);
    });
  }, [isAuthenticated, ownerId, requestedTicketQuery]);

  const currentTickets = ticketsOwnerId === ownerId ? tickets : [];
  const selectedTicket = currentTickets.find((ticket) => ticket.id === selectedId)
    || (selectedId ? null : currentTickets[0] || null);
  const stats = useMemo(() => ({
    total: currentTickets.length,
    open: currentTickets.filter((ticket) => ticket.status === 'OPEN' || ticket.status === 'IN_PROGRESS').length,
    resolved: currentTickets.filter((ticket) => ticket.status === 'RESOLVED' || ticket.status === 'CLOSED').length,
  }), [currentTickets]);

  async function submitTicket() {
    const requestOwnerId = ownerId;
    if (!requestOwnerId) return;
    const requestTicketQuery = requestedTicketQuery;
    setStatus(null);
    setSubmitting(true);
    const result = await createSupportTicketAction({
      subject: form.subject.trim(),
      description: form.description.trim(),
      category: form.category,
      priority: form.category === 'PAYMENT' || form.category === 'SYSTEM' ? 'HIGH' : 'NORMAL',
      ...ticketContext,
    }, requestOwnerId);
    if (currentOwnerId.current !== requestOwnerId) return;
    if (result.success && result.data) {
      setStatus({ type: 'success', message: 'Đã gửi yêu cầu hỗ trợ.' });
      toast('success', 'Đã gửi yêu cầu hỗ trợ');
      setForm({ subject: '', description: '', category: 'OTHER' });
      if (currentTicketQuery.current === requestTicketQuery) {
        await loadTickets(requestOwnerId);
        if (currentOwnerId.current !== requestOwnerId || currentTicketQuery.current !== requestTicketQuery) return;
        setSelectedId(result.data.id);
      }
    } else {
      const message = result.message || 'Không thể gửi yêu cầu hỗ trợ.';
      setStatus({ type: 'error', message });
      toast('error', 'Gửi yêu cầu thất bại', message);
    }
    if (currentOwnerId.current === requestOwnerId) setSubmitting(false);
  }

  async function submitReply() {
    if (!selectedTicket || !replyMessage.trim()) return;
    const requestOwnerId = ownerId;
    if (!requestOwnerId) return;
    setReplying(true);
    const result = await replySupportTicketAction(selectedTicket.id, replyMessage.trim(), requestOwnerId);
    if (currentOwnerId.current !== requestOwnerId) return;
    if (result.success && result.data) {
      setReplyMessage('');
      setTickets((items) => items.map((item) => (item.id === result.data?.id ? result.data : item)));
      toast('success', 'Đã gửi phản hồi');
    } else {
      const message = result.message || 'Không thể gửi phản hồi.';
      setStatus({ type: 'error', message });
      toast('error', 'Gửi phản hồi thất bại', message);
    }
    if (currentOwnerId.current === requestOwnerId) setReplying(false);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hỗ trợ"
        title="Hỗ trợ hệ thống"
        description="Gửi yêu cầu về thanh toán, khóa học, tài khoản hoặc lỗi hệ thống và theo dõi phản hồi trực tiếp từ ban quản trị."
        variant="workspace"
      />

      {status && <StatusMessage type={status.type} message={status.message} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Tổng ticket"
          value={loading ? '...' : stats.total.toLocaleString('vi-VN')}
          hint="Yêu cầu đã gửi"
          tone="default"
        />
        <MetricCard
          label="Đang xử lý"
          value={loading ? '...' : stats.open.toLocaleString('vi-VN')}
          hint="Mới hoặc đang xử lý"
          tone="primary"
        />
        <MetricCard
          label="Đã xử lý"
          value={loading ? '...' : stats.resolved.toLocaleString('vi-VN')}
          hint="Đã giải quyết hoặc đóng"
          tone="success"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
              <MessageSquarePlus className="size-4 text-primary" />
              Tạo yêu cầu mới
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Mô tả rõ vấn đề để admin hỗ trợ nhanh hơn.
            </CardDescription>
            {(ticketContext.courseId || ticketContext.orderId) && (
              <p className="mt-2 rounded-xl border border-primary/20 bg-primary/10 p-2.5 text-xs font-semibold text-primary">
                Ticket tự động đính kèm ngữ cảnh {ticketContext.courseId ? `khóa học ${ticketContext.courseId.slice(0, 8)}` : ''}
                {ticketContext.orderId ? ` · đơn hàng ${ticketContext.orderId.slice(0, 8)}` : ''}.
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="space-y-1.5">
              <label htmlFor="support-subject" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Tiêu đề
              </label>
              <Input
                id="support-subject"
                value={form.subject}
                onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                placeholder="VD: Chưa kích hoạt khóa học sau thanh toán"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="support-category" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Nhóm vấn đề
              </label>
              <Select
                id="support-category"
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value as SupportTicketCategory }))}
                options={Object.entries(CATEGORY_LABEL).map(([val, lbl]) => ({
                  label: lbl,
                  value: val,
                }))}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="support-description" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Mô tả chi tiết
              </label>
              <Textarea
                id="support-description"
                className="min-h-28"
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                placeholder="Mô tả cụ thể vấn đề hoặc các thông tin liên quan."
              />
            </div>
            <Button
              className="w-full rounded-xl font-bold shadow-xs"
              disabled={submitting || form.subject.trim().length < 6 || form.description.trim().length < 10}
              onClick={submitTicket}
            >
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
              Gửi yêu cầu
            </Button>
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">Yêu cầu của tôi</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Theo dõi phản hồi từ admin trong từng ticket.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            {loading ? (
              <LoadingState title="Đang tải ticket..." />
            ) : currentTickets.length === 0 ? (
              <EmptyState
                icon={Headphones}
                title="Bạn chưa gửi yêu cầu hỗ trợ nào"
                description="Tạo ticket mới nếu cần hỗ trợ về thanh toán, khóa học hoặc tài khoản."
              />
            ) : (
              <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
                <div className="space-y-2">
                  {currentTickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => setSelectedId(ticket.id)}
                      className={`w-full rounded-xl border p-3.5 text-left text-sm transition-all duration-normal ${
                        selectedTicket?.id === ticket.id
                          ? 'border-primary/40 bg-primary/10 shadow-xs'
                          : 'border-white/70 bg-white/60 hover:bg-white hover:shadow-glass'
                      }`}
                    >
                      <p className="line-clamp-2 font-bold text-foreground">{ticket.subject}</p>
                      <p className="mt-1 text-xs font-semibold text-muted-foreground">{CATEGORY_LABEL[ticket.category]}</p>
                      <div className="mt-2">
                        <StatusBadge status={ticket.status} size="sm" />
                      </div>
                    </button>
                  ))}
                </div>

                {selectedTicket && (
                  <div className="space-y-4 rounded-xl border border-white/70 bg-white/75 p-5 shadow-xs">
                    <div>
                      <h2 className="text-lg font-bold text-foreground">{selectedTicket.subject}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <span>{CATEGORY_LABEL[selectedTicket.category]}</span>
                        <span>•</span>
                        <StatusBadge status={selectedTicket.status} size="sm" />
                        <span>•</span>
                        <span>{new Date(selectedTicket.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap rounded-xl border border-white/70 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-foreground">
                        {selectedTicket.description}
                      </p>
                    </div>

                    <div className="space-y-3">
                      {selectedTicket.replies.length === 0 ? (
                        <p className="rounded-xl border border-white/60 bg-slate-50/50 p-3 text-xs font-medium text-muted-foreground">
                          Chưa có phản hồi. Admin sẽ trả lời tại đây.
                        </p>
                      ) : (
                        selectedTicket.replies.map((reply) => (
                          <div key={reply.id} className="rounded-xl border border-white/60 bg-white/80 p-3.5 shadow-xs">
                            <p className="text-xs font-bold text-muted-foreground">
                              {reply.authorRole === 'ADMIN' ? 'Admin' : 'Bạn'} · {new Date(reply.createdAt).toLocaleString('vi-VN')}
                            </p>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground">{reply.message}</p>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedTicket.status !== 'CLOSED' && (
                      <div className="space-y-2 pt-2">
                        <label htmlFor="support-reply" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Phản hồi thêm
                        </label>
                        <Textarea
                          id="support-reply"
                          className="min-h-24"
                          value={replyMessage}
                          onChange={(event) => setReplyMessage(event.target.value)}
                          placeholder="Nhập nội dung phản hồi của bạn..."
                        />
                        <Button
                          className="rounded-xl font-bold shadow-xs"
                          disabled={replying || replyMessage.trim().length < 2}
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
      </div>
    </div>
  );
}
