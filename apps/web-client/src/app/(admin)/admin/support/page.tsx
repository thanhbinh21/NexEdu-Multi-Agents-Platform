'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import { Headphones, Search, Send } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { SupportEvidencePanel } from '@/components/admin/support-evidence-panel';
import {
  getAdminSupportTicketsAction,
  replyAdminSupportTicketAction,
  updateAdminSupportTicketAction,
  type SupportTicketCategory,
  type SupportTicketDto,
  type SupportTicketStatus,
} from '@/app/actions/support';
import { resolveSupportTicketRequest } from '@/lib/support-ticket';
import { useAppSelector } from '@/lib/redux/hooks';

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
  OPEN: 'Mới',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  PAYMENT: 'Thanh toán',
  COURSE: 'Khóa học',
  ACCOUNT: 'Tài khoản',
  SYSTEM: 'Lỗi hệ thống',
  OTHER: 'Khác',
};

export default function AdminSupportPage() {
  const userId = useAppSelector((state) => state.auth.user?.id);
  const currentUserId = useRef(userId);
  const searchParams = useSearchParams();
  const requestedTicketValues = searchParams.getAll('ticketId');
  const ticketRequest = resolveSupportTicketRequest(requestedTicketValues);
  const requestedTicketQuery = JSON.stringify(requestedTicketValues);
  const currentTicketQuery = useRef(requestedTicketQuery);
  const loadVersion = useRef(0);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [replyMessage, setReplyMessage] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [caseReason, setCaseReason] = useState('');
  const [caseBusy, setCaseBusy] = useState(false);
  const mutationGeneration = useRef(0);
  const currentSelection = useRef(selectedId);
  useLayoutEffect(() => {
    currentUserId.current = userId;
    currentTicketQuery.current = requestedTicketQuery;
    currentSelection.current = selectedId;
    mutationGeneration.current += 1;
    const cancel = scheduleTask(() => {
      setCaseBusy(false);
      setCaseReason('');
      setReplyMessage('');
    });
    return () => { mutationGeneration.current += 1; cancel(); };
  }, [selectedId, requestedTicketQuery, userId]);

  async function loadTickets() {
    const version = ++loadVersion.current;
    const requestTicketQuery = requestedTicketQuery;
    const requestUserId = userId;
    const isCurrent = () => version === loadVersion.current && currentTicketQuery.current === requestTicketQuery && currentUserId.current === requestUserId;
    setLoading(true);
    try {
    const result = await getAdminSupportTicketsAction({
      page: 1,
      limit: 100,
      status: statusFilter ? statusFilter as SupportTicketStatus : undefined,
      category: categoryFilter ? categoryFilter as SupportTicketCategory : undefined,
      search: search || undefined,
    });
    if (!isCurrent()) return;
    if (result.success && result.data) {
      const data = result.data;
      let items = data.items;
      if (ticketRequest.kind === 'ticket' && !items.some((ticket) => ticket.id === ticketRequest.id)) {
        for (let page = 2; page <= data.pagination.totalPages; page += 1) {
          const pageResult = await getAdminSupportTicketsAction({
            page,
            limit: 100,
            status: statusFilter ? statusFilter as SupportTicketStatus : undefined,
            category: categoryFilter ? categoryFilter as SupportTicketCategory : undefined,
            search: search || undefined,
          });
          if (!isCurrent()) return;
          if (!pageResult.success || !pageResult.data) break;
          const target = pageResult.data.items.find((ticket) => ticket.id === ticketRequest.id);
          if (target) {
            items = [...items, target];
            break;
          }
        }
      }
      setTickets(items);
      setSelectedId((current) => {
        if (ticketRequest.kind === 'invalid') return '__invalid_requested_ticket__';
        if (ticketRequest.kind === 'ticket') return ticketRequest.id;
        return items.some((ticket) => ticket.id === current) ? current : items[0]?.id || '';
      });
      if (ticketRequest.kind === 'invalid' || (ticketRequest.kind === 'ticket' && !items.some((ticket) => ticket.id === ticketRequest.id))) {
        setMessage({ type: 'error', text: 'Ticket not found or unavailable for the current filters.' });
      } else {
        setMessage(null);
      }
    } else {
      setMessage({ type: 'error', text: result.message || 'Không thể tải danh sách hỗ trợ.' });
    }
    } catch {
      if (isCurrent()) setMessage({ type: 'error', text: 'Không thể tải case. Giữ nội dung và thử tải lại.' });
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  useEffect(() => {
    const cancel = scheduleTask(() => void loadTickets());
    return () => { loadVersion.current += 1; cancel(); };
  }, [statusFilter, categoryFilter, requestedTicketQuery, userId]);

  const selectedTicket = useMemo(
    () => tickets.find((ticket) => ticket.id === selectedId) || (selectedId ? null : tickets[0] || null),
    [selectedId, tickets],
  );

  const contributionContext = selectedTicket?.caseEvents?.find((event) => event.eventType === 'CASE_CREATED')?.metadata?.contributionContext;
  const contributionEvidence = selectedTicket?.caseEvents?.slice().reverse().find((event) => event.metadata?.contributionEvidence)?.metadata?.contributionEvidence;

  async function updateTicket(status?: SupportTicketStatus, refresh = false) {
    if (!selectedTicket || caseBusy) return;
    const ticketId = selectedTicket.id;
    const query = requestedTicketQuery;
    const requestUserId = userId;
    const generation = ++mutationGeneration.current;
    const isCurrent = () => generation === mutationGeneration.current && currentSelection.current === ticketId && currentTicketQuery.current === query && currentUserId.current === requestUserId;
    setCaseBusy(true);
    try {
    const result = await updateAdminSupportTicketAction(ticketId, {
      ...(refresh ? { refreshContributionContext: true as const } : { status }),
      ...(contributionContext ? { expectedCaseVersion: selectedTicket.caseVersion, ...(caseReason.trim() ? { reason: caseReason.trim() } : {}) } : {}),
    }, requestUserId);
    if (!isCurrent()) return;
    if (result.success && result.data) {
      loadVersion.current += 1;
      setLoading(false);
      setTickets((items) => items.map((item) => (item.id === result.data?.id ? result.data : item)));
      setMessage({ type: 'success', text: refresh ? 'Đã xác minh lại context. Đọc lại revision trước khi quyết định.' : 'Đã cập nhật trạng thái ticket.' });
    } else {
      setMessage({ type: 'error', text: result.message || 'Không thể cập nhật ticket.' });
    }
    } catch {
      if (isCurrent()) setMessage({ type: 'error', text: 'Outcome chưa rõ. Tải lại case để đối chiếu trước khi gửi lại quyết định.' });
    } finally {
      if (isCurrent()) setCaseBusy(false);
    }
  }

  async function submitReply() {
    if (!selectedTicket || caseBusy || replyMessage.trim().length < 2) return;
    const ticketId = selectedTicket.id;
    const query = requestedTicketQuery;
    const requestUserId = userId;
    const generation = ++mutationGeneration.current;
    const isCurrent = () => generation === mutationGeneration.current && currentSelection.current === ticketId && currentTicketQuery.current === query && currentUserId.current === requestUserId;
    setCaseBusy(true);
    try {
    const result = await replyAdminSupportTicketAction(ticketId, replyMessage, requestUserId);
    if (!isCurrent()) return;
    if (result.success && result.data) {
      loadVersion.current += 1;
      setLoading(false);
      setReplyMessage('');
      setTickets((items) => items.map((item) => (item.id === result.data?.id ? result.data : item)));
      setMessage({ type: 'success', text: 'Đã gửi phản hồi cho người dùng.' });
    } else {
      setMessage({ type: 'error', text: result.message || 'Không thể gửi phản hồi.' });
    }
    } catch {
      if (isCurrent()) setMessage({ type: 'error', text: 'Outcome chưa rõ. Giữ nội dung và tải lại case trước khi gửi lại phản hồi.' });
    } finally {
      if (isCurrent()) setCaseBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Vận hành"
        title="Quản lý yêu cầu hỗ trợ"
        description="Theo dõi, phân loại và phản hồi trực tiếp các thắc mắc từ học viên và Creator."
        variant="workspace"
      />

      {message && <StatusMessage type={message.type} message={message.text} />}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Danh sách yêu cầu</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Lọc theo trạng thái, nhóm vấn đề hoặc từ khóa tìm kiếm.</CardDescription>
          <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_180px_180px_auto]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tiêu đề hoặc mô tả..." className="h-10 rounded-xl pl-9" />
            </div>
            <Select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                ...Object.entries(STATUS_LABEL).map(([val, lab]) => ({ label: lab, value: val })),
              ]}
            />
            <Select
              aria-label="Lọc theo nhóm"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              options={[
                { label: 'Tất cả nhóm', value: '' },
                ...Object.entries(CATEGORY_LABEL).map(([val, lab]) => ({ label: lab, value: val })),
              ]}
            />
            <Button variant="outline" className="rounded-xl font-semibold bg-white/70 shadow-xs" onClick={loadTickets}>Tìm kiếm</Button>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải danh sách yêu cầu hỗ trợ..." />
          ) : tickets.length === 0 ? (
            <EmptyState
              icon={Headphones}
              title="Không có yêu cầu hỗ trợ nào"
              description="Hiện tại không có ticket hỗ trợ nào phù hợp với bộ lọc."
            />
          ) : (
            <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
              <div className="space-y-2">
                {tickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => setSelectedId(ticket.id)}
                    className={`w-full rounded-xl border p-4 text-left text-sm transition-all duration-normal ${
                      selectedTicket?.id === ticket.id
                        ? 'border-primary/40 bg-primary/10 shadow-xs ring-1 ring-primary/20'
                        : 'border-white/70 bg-white/50 hover:bg-white/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 font-bold text-foreground text-xs leading-snug">{ticket.subject}</p>
                      <StatusBadge status={ticket.status} size="sm" />
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {ticket.userName || ticket.userEmail || ticket.userId.slice(0, 8)} · {CATEGORY_LABEL[ticket.category]}
                    </p>
                  </button>
                ))}
              </div>

              {selectedTicket && (
                <div className="space-y-5 rounded-2xl border border-white/70 bg-white/60 p-6 shadow-xs">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between border-b border-white/50 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-foreground">{selectedTicket.subject}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {selectedTicket.userName || selectedTicket.userEmail || selectedTicket.userId} · {CATEGORY_LABEL[selectedTicket.category]} · {new Date(selectedTicket.createdAt).toLocaleString('vi-VN')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(['IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const).map((status) => (
                        <Button
                          key={status}
                          size="sm"
                          variant={selectedTicket.status === status ? 'default' : 'outline'}
                          className="rounded-xl text-xs font-semibold shadow-xs"
                          onClick={() => updateTicket(status)}
                          disabled={caseBusy || Boolean(contributionContext && (selectedTicket.caseVersion === undefined || (status !== 'IN_PROGRESS' && caseReason.trim().length < 5)))}
                        >
                          {STATUS_LABEL[status]}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/70 bg-white/70 p-4 text-xs text-foreground leading-relaxed shadow-xs">
                    {selectedTicket.description}
                  </div>

                  {Boolean(contributionContext) && (
                    <div className="space-y-3 text-sm">
                      <p>Contribution context · case version {selectedTicket.caseVersion}</p>
                      <pre className="overflow-x-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(contributionContext, null, 2)}</pre>
                      <p className="break-all text-xs">Evidence hash: {selectedTicket.contextEvidenceHash || 'Chưa xác minh'}</p>
                      <p>Owner snapshot của revision được kiểm tra:</p>
                      <pre className="overflow-x-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(contributionEvidence, null, 2)}</pre>
                      <p className="text-xs text-muted-foreground">Snapshot này không chứa body hoặc quyết định chuyên môn. Rights/relation dispute cần đối chiếu nội dung và quyền dùng của exact revision trước khi adjudicate.</p>
                      <label htmlFor="contribution-case-reason">Lý do quyết định hoặc xác minh lại</label>
                      <Textarea id="contribution-case-reason" value={caseReason} disabled={caseBusy} onChange={(event) => setCaseReason(event.target.value)} />
                      <Button variant="outline" disabled={caseBusy || selectedTicket.caseVersion === undefined || caseReason.trim().length < 5} onClick={() => updateTicket(undefined, true)}>Xác minh lại exact context</Button>
                      <p className="text-xs text-muted-foreground">Xác minh lại không đóng case và không thay đổi publication. Khi outcome chưa rõ, tải lại case trước khi gửi tiếp.</p>
                    </div>
                  )}

                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Lịch sử phản hồi</p>
                    {selectedTicket.replies.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">Chưa có phản hồi nào.</p>
                    ) : (
                      selectedTicket.replies.map((reply) => (
                        <div key={reply.id} className="rounded-xl border border-white/70 bg-white/80 p-3.5 shadow-xs">
                          <p className="text-xs font-bold text-foreground">
                            {reply.authorRole === 'ADMIN' ? 'Admin' : reply.authorName || reply.authorEmail || 'Người dùng'}
                            <span className="ml-2 font-normal text-muted-foreground text-[11px]">{new Date(reply.createdAt).toLocaleString('vi-VN')}</span>
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-foreground/90 leading-relaxed">{reply.message}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {selectedTicket.status !== 'CLOSED' && (
                    <div className="space-y-2.5 border-t border-white/50 pt-4">
                      <label htmlFor="admin-support-reply" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Phản hồi yêu cầu</label>
                      <Textarea
                        id="admin-support-reply"
                        className="min-h-24 rounded-xl text-xs"
                        placeholder="Nhập nội dung phản hồi cho học viên/creator..."
                        value={replyMessage}
                        disabled={caseBusy}
                        onChange={(event) => setReplyMessage(event.target.value)}
                      />
                      <Button className="rounded-xl font-bold shadow-xs text-xs gap-1.5" disabled={caseBusy || replyMessage.trim().length < 2} onClick={submitReply}>
                        <Send className="size-3.5" />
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

      <SupportEvidencePanel
        key={selectedTicket?.id || 'no-ticket'}
        selectedUserId={selectedTicket?.userId}
        selectedCourseId={selectedTicket?.courseId}
        selectedOrderId={selectedTicket?.orderId}
      />
    </div>
  );
}
