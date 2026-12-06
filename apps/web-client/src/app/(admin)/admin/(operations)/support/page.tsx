'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Headphones,
  Lock,
  MessageSquareText,
  Search,
  Send,
  ShieldAlert,
  Star,
  Unlock,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminPaginationBar, AdminToolbar } from '@/components/admin/admin-primitives';
import { CourseFaqReportQueue } from '@/components/admin/course-faq-report-queue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { SupportEvidencePanel } from '@/components/admin/support-evidence-panel';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import type { AdminTimeSeriesDataPoint } from '@/components/admin/AdminTimeSeriesChart';
import { AdminSupportOverview } from '@/components/admin/admin-support-overview';
import {
  getAdminQaDetailAction,
  getAdminQaQuestionsAction,
  moderateAdminQaAnswerAction,
  moderateAdminQaQuestionAction,
  type AdminQaDetailDto,
  type AdminQaQuestionItemDto,
} from '@/app/actions/admin/learning';
import { flagAdminReview, getAdminReviews } from '@/app/actions/admin/reviews';
import type { AdminReviewDto, PaginationDto } from '@/app/actions/admin/types';
import {
  getSupportTicketAction,
  getAdminSupportTicketsAction,
  replyAdminSupportTicketAction,
  updateAdminSupportTicketAction,
  type SupportTicketAnalyticsDto,
  type SupportTicketCategory,
  type SupportTicketDto,
  type SupportTicketStatus,
} from '@/app/actions/support/support';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
  type AdminTimeInterval,
  DEFAULT_ADMIN_TIME_ZONE,
} from '@/lib/admin-time';
import { resolveSupportTicketRequest } from '@/lib/support/support-ticket';
import { useAppSelector } from '@/lib/redux/hooks';

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
  OPEN: 'Mới',
  IN_PROGRESS: 'Đang xử lý',
  CLOSED: 'Đã đóng',
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  PAYMENT: 'Thanh toán',
  COURSE: 'Khóa học',
  ACCOUNT: 'Tài khoản',
  SYSTEM: 'Lỗi hệ thống',
  OTHER: 'Khác',
};
const ROLE_LABEL = { LEARNER: 'Học viên', CREATOR: 'Creator' } as const;

type AdminReplyCommand = { commandId: string; actorId: string; message: string };
type SupportListFilters = {
  statusFilter: string;
  categoryFilter: string;
  roleFilter: string;
  search: string;
  page: number;
  from: string;
  to: string;
  interval: AdminTimeInterval;
};

function supportListQuery(filters: SupportListFilters): string {
  return JSON.stringify([
    filters.statusFilter,
    filters.categoryFilter,
    filters.roleFilter,
    filters.search,
    filters.page,
    filters.from,
    filters.to,
    filters.interval,
  ]);
}

const SUPPORT_TIME_SERIES = [
  { key: 'OPEN', label: 'Mới', colorToken: 'primary' },
  { key: 'IN_PROGRESS', label: 'Đang xử lý', colorToken: 'info' },
  { key: 'CLOSED', label: 'Đã đóng', colorToken: 'success' },
] as const;

type SupportWorkspaceTab = 'tickets' | 'moderation' | 'faq-reports' | 'reviews';
type QaActionType = 'HIDE' | 'UNHIDE' | 'LOCK' | 'UNLOCK';

const QA_ACTION_LABELS: Record<QaActionType, string> = {
  HIDE: 'Ẩn câu hỏi',
  UNHIDE: 'Hiện lại câu hỏi',
  LOCK: 'Khóa thảo luận',
  UNLOCK: 'Mở khóa thảo luận',
};

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

export default function AdminSupportPage() {
  const userId = useAppSelector((state) => state.auth.user?.id);
  const currentUserId = useRef(userId);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParamString = searchParams.toString();
  const rawTab = searchParams.get('tab');
  const activeTab: SupportWorkspaceTab =
    rawTab === 'moderation' || rawTab === 'faq-reports' || rawTab === 'reviews' ? rawTab : 'tickets';

  function switchTab(nextTab: SupportWorkspaceTab) {
    const next = new URLSearchParams(searchParamString);
    if (nextTab === 'tickets') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }
  const timeFilter = parseAdminTimeFilter(new URLSearchParams(searchParamString));
  const timeRange = resolveAdminTimeRange(timeFilter);
  const { from: timeFrom, to: timeTo, interval: timeInterval, buckets: timeBuckets } = timeRange;
  const timeFilterKey = `${timeFilter.preset}:${timeFilter.startDate}:${timeFilter.endDate}`;
  const requestedTicketValues = searchParams.getAll('ticketId');
  const requestedTicketQuery = JSON.stringify(requestedTicketValues);
  const currentTicketQuery = useRef(requestedTicketQuery);
  const loadVersion = useRef(0);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyCommands, setReplyCommands] = useState<Record<string, AdminReplyCommand>>({});
  const replyCommandsRef = useRef(replyCommands);
  const initialSearchQuery = searchParams.get('search') ?? '';
  const [search, setSearch] = useState(initialSearchQuery);
  const [appliedSearch, setAppliedSearch] = useState(initialSearchQuery);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [analytics, setAnalytics] = useState<SupportTicketAnalyticsDto | null>(null);
  const [listError, setListError] = useState('');
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [linkedTicketId, setLinkedTicketId] = useState('');
  const listFilters = useMemo<SupportListFilters>(() => ({
    statusFilter,
    categoryFilter,
    roleFilter,
    search: appliedSearch,
    page,
    from: timeFrom,
    to: timeTo,
    interval: timeInterval,
  }), [statusFilter, categoryFilter, roleFilter, appliedSearch, page, timeFrom, timeTo, timeInterval]);
  const listQuery = supportListQuery(listFilters);
  const viewQuery = JSON.stringify([userId, requestedTicketQuery, listQuery]);
  const currentListQuery = useRef(listQuery);
  const currentFilters = useRef<SupportListFilters>(listFilters);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [caseBusy, setCaseBusy] = useState(false);
  const [reconciliationTicketId, setReconciliationTicketId] = useState<string | null>(null);
  const mutationInFlight = useRef<object | null>(null);
  const mutationGeneration = useRef(0);
  const currentSelection = useRef(selectedId);
  const previousReplyOwnerId = useRef(userId);
  const replyMessage = replyDrafts[selectedId] || '';
  const pendingReply = selectedId ? replyCommands[selectedId] : undefined;
  useLayoutEffect(() => {
    replyCommandsRef.current = replyCommands;
  }, [replyCommands]);

  useLayoutEffect(() => {
    currentUserId.current = userId;
    currentTicketQuery.current = requestedTicketQuery;
    currentSelection.current = selectedId;
    mutationGeneration.current += 1;
    if (previousReplyOwnerId.current !== userId) {
      previousReplyOwnerId.current = userId;
      replyCommandsRef.current = {};
      setReplyDrafts({});
      setReplyCommands({});
      setReconciliationTicketId(null);
      setMessage(null);
      if (!mutationInFlight.current) setCaseBusy(false);
    }
    const cancel = scheduleTask(() => {
      if (!mutationInFlight.current) setCaseBusy(false);
    });
    return () => { mutationGeneration.current += 1; cancel(); };
  }, [selectedId, requestedTicketQuery, userId]);

  useLayoutEffect(() => {
    currentListQuery.current = listQuery;
    currentFilters.current = listFilters;
  }, [listQuery, listFilters]);

  const loadTickets = useCallback(async () => {
    const version = ++loadVersion.current;
    const ticketRequestNow = resolveSupportTicketRequest(JSON.parse(currentTicketQuery.current) as string[]);
    const requestUserId = userId;
    const filters = currentFilters.current;
    const requestTicketQuery = currentTicketQuery.current;
    const requestListQuery = currentListQuery.current;
    const isCurrent = () => version === loadVersion.current && currentTicketQuery.current === requestTicketQuery
      && currentListQuery.current === requestListQuery && currentUserId.current === requestUserId;
    setLoading(true);
    setAnalytics(null);
    setListError('');
    try {
    const result = await getAdminSupportTicketsAction({
      page: filters.page,
      limit: 20,
      status: filters.statusFilter ? filters.statusFilter as SupportTicketStatus : undefined,
      category: filters.categoryFilter ? filters.categoryFilter as SupportTicketCategory : undefined,
      role: filters.roleFilter ? filters.roleFilter as 'LEARNER' | 'CREATOR' : undefined,
      search: filters.search || undefined,
      from: filters.from,
      to: filters.to,
      interval: filters.interval,
    });
    if (!isCurrent()) return;
    if (result.success && result.data) {
      const data = result.data;
      setPagination(data.pagination);
      setAnalytics(data.analytics ?? null);
      let items = data.items;
      let ticketLookupMessage = '';
      let linkedId = '';
      if (ticketRequestNow.kind === 'ticket' && !items.some((ticket) => ticket.id === ticketRequestNow.id)) {
        const ticketResult = await getSupportTicketAction(ticketRequestNow.id, requestUserId);
        if (!isCurrent()) return;
        if (ticketResult.success && ticketResult.data) { items = [ticketResult.data, ...items]; linkedId = ticketRequestNow.id; }
        else ticketLookupMessage = ticketResult.message || 'Không thể mở yêu cầu qua liên kết. Hãy tải lại danh sách.';
      }
      setTickets(items);
      setLinkedTicketId(linkedId);
      setLoadedQuery(JSON.stringify([requestUserId, requestTicketQuery, requestListQuery]));
      if (reconciliationTicketId && replyCommandsRef.current[reconciliationTicketId]?.actorId !== requestUserId
        && items.some((ticket) => ticket.id === reconciliationTicketId)) setReconciliationTicketId(null);
      setSelectedId((current) => {
        if (ticketRequestNow.kind === 'invalid') return '__invalid_requested_ticket__';
        if (ticketRequestNow.kind === 'ticket') return ticketRequestNow.id;
        return items.some((ticket) => ticket.id === current) ? current : items[0]?.id || '';
      });
      if (ticketRequestNow.kind === 'invalid' || (ticketRequestNow.kind === 'ticket' && !items.some((ticket) => ticket.id === ticketRequestNow.id))) {
        setMessage({
          type: 'error',
          text: ticketLookupMessage || 'Không tìm thấy yêu cầu hoặc yêu cầu không có trong bộ lọc hiện tại.',
        });
      } else {
        setMessage(null);
      }
    } else {
      setListError('Không thể tải danh sách hỗ trợ theo bộ lọc hiện tại. Hãy thử tải lại.');
      setLoadedQuery(null);
    }
    } catch {
      if (isCurrent()) { setListError('Không thể tải danh sách hỗ trợ. Nội dung phản hồi đã nhập được giữ lại; hãy thử tải lại.'); setLoadedQuery(null); }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [userId, reconciliationTicketId]);

  // Q&A moderation state (Learning owner, reportedOnly: true by default)
  const [qaItems, setQaItems] = useState<AdminQaQuestionItemDto[]>([]);
  const [qaPagination, setQaPagination] = useState<PaginationDto | null>(null);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaSearch, setQaSearch] = useState('');
  const [qaStatusFilter, setQaStatusFilter] = useState('');
  const [qaPage, setQaPage] = useState(1);
  const [qaPendingModeration, setQaPendingModeration] = useState<{ item: AdminQaQuestionItemDto; action: QaActionType } | null>(null);
  const [qaReason, setQaReason] = useState('');
  const [qaModerating, setQaModerating] = useState(false);
  const [qaDetailOpen, setQaDetailOpen] = useState(false);
  const [qaDetailLoading, setQaDetailLoading] = useState(false);
  const [qaDetailError, setQaDetailError] = useState<string | null>(null);
  const [qaDetailId, setQaDetailId] = useState<string | null>(null);
  const [qaDetailData, setQaDetailData] = useState<AdminQaDetailDto | null>(null);
  const [qaAnswerTarget, setQaAnswerTarget] = useState<{ answerId: string; action: 'HIDE' | 'UNHIDE' } | null>(null);
  const [qaAnswerReason, setQaAnswerReason] = useState('');

  // Course reviews moderation state (Catalog owner)
  const [reviews, setReviews] = useState<AdminReviewDto[]>([]);
  const [reviewsPagination, setReviewsPagination] = useState<PaginationDto | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [reviewsSearch, setReviewsSearch] = useState('');
  const [reviewsFlagFilter, setReviewsFlagFilter] = useState('true');
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewModTarget, setReviewModTarget] = useState<{ review: AdminReviewDto; nextFlagged: boolean } | null>(null);
  const [reviewModReason, setReviewModReason] = useState('');
  const [reviewModBusy, setReviewModBusy] = useState(false);

  const loadQaQuestions = useCallback(async () => {
    if (activeTab !== 'moderation') return;
    setQaLoading(true);
    setQaError(null);
    try {
      const res = await getAdminQaQuestionsAction({
        page: qaPage,
        limit: 20,
        status: qaStatusFilter || undefined,
        search: qaSearch.trim() || undefined,
        reportedOnly: true,
      });
      if (res.success && res.data) {
        setQaItems(res.data.items);
        setQaPagination(res.data.pagination);
      } else {
        setQaError(res.message || 'Chưa thể tải danh sách Q&A bị báo cáo.');
      }
    } catch {
      setQaError('Chưa thể tải danh sách Q&A bị báo cáo.');
    } finally {
      setQaLoading(false);
    }
  }, [activeTab, qaPage, qaSearch, qaStatusFilter]);

  const loadReviews = useCallback(async () => {
    if (activeTab !== 'reviews') return;
    setReviewsLoading(true);
    setReviewsError(null);
    try {
      const res = await getAdminReviews({
        page: reviewsPage,
        limit: 15,
        isFlagged: reviewsFlagFilter === 'true' ? true : reviewsFlagFilter === 'false' ? false : undefined,
        search: reviewsSearch.trim() || undefined,
      });
      if (res.success && res.data) {
        setReviews(res.data.reviews);
        setReviewsPagination(res.data.pagination);
      } else {
        setReviewsError(res.message || 'Không thể tải danh sách đánh giá.');
      }
    } catch {
      setReviewsError('Không thể tải danh sách đánh giá.');
    } finally {
      setReviewsLoading(false);
    }
  }, [activeTab, reviewsPage, reviewsFlagFilter, reviewsSearch]);

  useEffect(() => {
    if (activeTab === 'moderation') return scheduleTask(() => void loadQaQuestions());
  }, [activeTab, loadQaQuestions]);

  useEffect(() => {
    if (activeTab === 'reviews') return scheduleTask(() => void loadReviews());
  }, [activeTab, loadReviews]);

  async function openQaDetail(item: AdminQaQuestionItemDto) {
    setQaDetailId(item.id);
    setQaDetailOpen(true);
    setQaDetailData(null);
    setQaDetailError(null);
    setQaDetailLoading(true);
    const res = await getAdminQaDetailAction(item.id);
    setQaDetailLoading(false);
    if (res.success && res.data) setQaDetailData(res.data);
    else setQaDetailError(res.message || 'Chưa tải được chi tiết Hỏi đáp.');
  }

  async function handleConfirmQaModeration() {
    if (!qaPendingModeration || qaModerating) return false;
    setQaModerating(true);
    try {
      const res = await moderateAdminQaQuestionAction(qaPendingModeration.item.id, {
        action: qaPendingModeration.action,
        reason: qaReason.trim(),
      });
      if (res.success) {
        toast('success', 'Đã cập nhật kiểm duyệt Q&A', QA_ACTION_LABELS[qaPendingModeration.action]);
        setQaReason('');
        await loadQaQuestions();
        return true;
      }
      toast('error', 'Kiểm duyệt thất bại', res.message || 'Vui lòng thử lại.');
      return false;
    } finally {
      setQaModerating(false);
    }
  }

  async function handleConfirmReviewModeration() {
    if (!reviewModTarget || reviewModBusy) return false;
    setReviewModBusy(true);
    try {
      const { review, nextFlagged } = reviewModTarget;
      const res = await flagAdminReview(
        review.id,
        nextFlagged,
        reviewModReason.trim(),
        `admin-review:${review.id}:${nextFlagged ? 'HIDE' : 'REINSTATE'}:${Date.now()}`,
      );
      if (res.success) {
        toast('success', nextFlagged ? 'Đã ẩn / gắn cờ đánh giá' : 'Đã khôi phục đánh giá');
        setReviewModReason('');
        await loadReviews();
        return true;
      }
      toast('error', 'Cập nhật đánh giá thất bại', res.message || 'Vui lòng thử lại.');
      return false;
    } finally {
      setReviewModBusy(false);
    }
  }

  useEffect(() => {
    if (activeTab !== 'tickets') return;
    const cancel = scheduleTask(() => void loadTickets());
    return () => { loadVersion.current += 1; cancel(); };
  }, [activeTab, loadTickets, statusFilter, categoryFilter, roleFilter, appliedSearch, page, requestedTicketQuery, timeFilterKey]);

  function applySearch() {
    const nextFilters = { ...currentFilters.current, statusFilter, categoryFilter, roleFilter, search, page: 1 };
    currentFilters.current = nextFilters;
    currentListQuery.current = supportListQuery(nextFilters);
    const changed = appliedSearch !== search || page !== 1;
    setAppliedSearch(search);
    setPage(1);
    if (!changed) void loadTickets();
  }

  function applyTimeFilter(value: AdminTimeFilterValue) {
    const range = resolveAdminTimeRange(value);
    const nextFilters = { ...currentFilters.current, page: 1, from: range.from, to: range.to, interval: range.interval };
    currentFilters.current = nextFilters;
    currentListQuery.current = supportListQuery(nextFilters);
    setPage(1);
    const params = serializeAdminTimeFilter(value, searchParamString);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const selectedTicket = useMemo(
    () => tickets.find((ticket) => ticket.id === selectedId) || (selectedId ? null : tickets[0] || null),
    [selectedId, tickets],
  );
  const valuesByBucketAndStatus = new Map<string, number>();
  for (const point of analytics?.timeSeries ?? []) {
    const bucketStart = new Date(point.bucketStart).toISOString();
    const key = `${bucketStart}:${point.status}`;
    valuesByBucketAndStatus.set(key, (valuesByBucketAndStatus.get(key) ?? 0) + point.count);
  }
  const timeSeriesChartData = timeBuckets.map((bucket) => ({
    bucketKey: bucket.key,
    values: Object.fromEntries(SUPPORT_TIME_SERIES.map((series) => [
      series.key,
      valuesByBucketAndStatus.get(`${bucket.start}:${series.key}`) ?? 0,
    ])),
  }));
  const hasAdminReply = selectedTicket?.replies.some((reply) => reply.authorRole === 'ADMIN') ?? false;
  const closedTicketCannotReopen = selectedTicket?.status === 'CLOSED';


  function setReplyCommand(ticketId: string, attempt: { commandId: string; actorId: string; message: string } | null) {
    const next = { ...replyCommandsRef.current };
    if (attempt) next[ticketId] = attempt;
    else delete next[ticketId];
    replyCommandsRef.current = next;
    setReplyCommands(next);
  }

  function clearReplyCommand(ticketId: string, commandId: string) {
    if (replyCommandsRef.current[ticketId]?.commandId !== commandId) return;
    setReplyCommand(ticketId, null);
  }

  function beginMutation() {
    if (mutationInFlight.current) return null;
    const token = {};
    mutationInFlight.current = token;
    setCaseBusy(true);
    return token;
  }

  function finishMutation(token: object) {
    if (mutationInFlight.current !== token) return;
    mutationInFlight.current = null;
    setCaseBusy(false);
  }

  async function reconcileTicket(
    ticketId: string,
    expectedUserId: string | undefined,
    expectedTicketQuery = currentTicketQuery.current,
    expectedListQuery = currentListQuery.current,
  ) {
    const result = await getSupportTicketAction(ticketId, expectedUserId);
    if (!result.success || !result.data) return false;
    if (currentUserId.current !== expectedUserId
      || currentTicketQuery.current !== expectedTicketQuery
      || currentListQuery.current !== expectedListQuery) return false;
    setTickets((items) => items.some((item) => item.id === ticketId)
      ? items.map((item) => item.id === ticketId ? result.data! : item)
      : [result.data!, ...items]);
    setReconciliationTicketId((current) => current === ticketId ? null : current);
    return true;
  }

  async function updateTicket(status: SupportTicketStatus) {
    if (!selectedTicket || caseBusy || mutationInFlight.current || reconciliationTicketId === selectedTicket.id
      || (closedTicketCannotReopen && status !== undefined && status !== 'CLOSED')) return;
    const ticketId = selectedTicket.id;
    const query = requestedTicketQuery;
    const filters = listQuery;
    const requestUserId = userId;
    const generation = ++mutationGeneration.current;
    const isCurrent = () => generation === mutationGeneration.current && currentSelection.current === ticketId && currentTicketQuery.current === query && currentUserId.current === requestUserId;
    const isWorkspaceCurrent = () => currentTicketQuery.current === query && currentListQuery.current === filters && currentUserId.current === requestUserId;
    const mutationToken = beginMutation();
    if (!mutationToken) return;
    try {
    const result = await updateAdminSupportTicketAction(ticketId, {
      status,
      expectedCaseVersion: selectedTicket.caseVersion,
    }, requestUserId);
    if (result.success && result.data) {
      if (!isWorkspaceCurrent()) {
        if (currentUserId.current === requestUserId) {
          setReconciliationTicketId(ticketId);
          if (currentListQuery.current === filters) await reconcileTicket(ticketId, requestUserId);
          else await loadTickets();
        }
        return;
      }
      loadVersion.current += 1;
      setLoading(false);
      setReconciliationTicketId(ticketId);
      if (await reconcileTicket(ticketId, requestUserId)) await loadTickets();
      if (isCurrent()) setMessage({ type: 'success', text: 'Đã cập nhật trạng thái ticket.' });
    } else {
      if (result.code >= 500 || result.code === 409) {
        if (currentUserId.current === requestUserId) setReconciliationTicketId(ticketId);
        if (isWorkspaceCurrent()) await reconcileTicket(ticketId, requestUserId);
      }
      if (isCurrent()) setMessage({ type: 'error', text: result.message || 'Không thể cập nhật ticket.' });
    }
    } catch {
    if (currentUserId.current === requestUserId) setReconciliationTicketId(ticketId);
    if (isWorkspaceCurrent()) await reconcileTicket(ticketId, requestUserId);
    if (isCurrent()) setMessage({ type: 'error', text: 'Outcome chưa rõ. Tải lại case để đối chiếu trước khi gửi lại quyết định.' });
    } finally {
      finishMutation(mutationToken);
    }
  }

  async function reconcilePendingReply(
    ticketId: string,
    attempt: { commandId: string; actorId: string; message: string },
    expectedUserId: string | undefined,
    expectedTicketQuery = currentTicketQuery.current,
    expectedListQuery = currentListQuery.current,
  ) {
    try {
      const result = await getSupportTicketAction(ticketId, expectedUserId);
      if (!result.success || !result.data
        || currentUserId.current !== expectedUserId
        || currentTicketQuery.current !== expectedTicketQuery
        || currentListQuery.current !== expectedListQuery) return false;
      setTickets((items) => items.some((ticket) => ticket.id === ticketId)
        ? items.map((ticket) => ticket.id === ticketId ? result.data! : ticket)
        : [result.data!, ...items]);
      const replyFound = result.data.replies.some((reply) => reply.id === attempt.commandId
        && reply.authorId === attempt.actorId
        && reply.message === attempt.message);
      if (replyFound) {
        clearReplyCommand(ticketId, attempt.commandId);
        setReplyDrafts((current) => current[ticketId] === attempt.message ? { ...current, [ticketId]: '' } : current);
        setReconciliationTicketId((current) => current === ticketId ? null : current);
        if (currentSelection.current === ticketId) setMessage({ type: 'success', text: 'Đã gửi phản hồi cho người dùng.' });
        return true;
      }
      setReconciliationTicketId(ticketId);
      if (currentSelection.current === ticketId) setMessage({ type: 'error', text: 'Chưa thấy phản hồi trong ticket. Gửi lại cùng yêu cầu để tránh tạo bản trùng lặp.' });
      return false;
    } catch {
      if (currentUserId.current === expectedUserId) {
        setReconciliationTicketId(ticketId);
        if (currentSelection.current === ticketId) setMessage({ type: 'error', text: 'Outcome chưa rõ. Giữ yêu cầu và thử đối chiếu ticket lại.' });
      }
      return false;
    }
  }

  async function submitReply() {
    if (!selectedTicket || caseBusy || mutationInFlight.current || (reconciliationTicketId === selectedTicket.id && !replyCommands[selectedTicket.id]) || replyMessage.trim().length < 2) return;
    const ticketId = selectedTicket.id;
    const query = requestedTicketQuery;
    const filters = listQuery;
    const requestUserId = userId;
    const messageText = replyMessage.trim();
    const existingCommand = replyCommandsRef.current[ticketId];
    if (existingCommand && (existingCommand.actorId !== requestUserId || existingCommand.message !== messageText)) return;
    const attempt = { commandId: existingCommand?.commandId || globalThis.crypto.randomUUID(), actorId: requestUserId || '', message: messageText };
    const generation = ++mutationGeneration.current;
    const isCurrent = () => generation === mutationGeneration.current && currentSelection.current === ticketId && currentTicketQuery.current === query && currentUserId.current === requestUserId;
    const isWorkspaceCurrent = () => currentTicketQuery.current === query && currentListQuery.current === filters && currentUserId.current === requestUserId;
    const mutationToken = beginMutation();
    if (!mutationToken) return;
    setReplyCommand(ticketId, attempt);
    try {
    const result = await replyAdminSupportTicketAction(ticketId, messageText, requestUserId, attempt.commandId);
    if (result.success && result.data) {
      if (!isWorkspaceCurrent()) {
        if (currentUserId.current === requestUserId) setReconciliationTicketId(ticketId);
        return;
      }
      clearReplyCommand(ticketId, attempt.commandId);
      setReplyDrafts((current) => current[ticketId] === messageText ? { ...current, [ticketId]: '' } : current);
      loadVersion.current += 1;
      setLoading(false);
      setReconciliationTicketId(ticketId);
      if (await reconcileTicket(ticketId, requestUserId)) await loadTickets();
      if (isCurrent()) setMessage({ type: 'success', text: 'Đã gửi phản hồi cho người dùng.' });
    } else {
      if (currentUserId.current !== requestUserId) return;
      let replyConfirmed = false;
      if (result.code >= 500 || result.code === 409) {
        if (isWorkspaceCurrent()) replyConfirmed = await reconcilePendingReply(ticketId, attempt, requestUserId, query, filters);
        if (!replyConfirmed) setReconciliationTicketId(ticketId);
      } else {
        clearReplyCommand(ticketId, attempt.commandId);
      }
      if (isCurrent() && !replyConfirmed) setMessage({ type: 'error', text: result.message || 'Không thể gửi phản hồi.' });
    }
    } catch {
    if (currentUserId.current === requestUserId) {
      const replyConfirmed = isWorkspaceCurrent()
        ? await reconcilePendingReply(ticketId, attempt, requestUserId, query, filters)
        : false;
      if (!replyConfirmed) setReconciliationTicketId(ticketId);
      if (isCurrent() && !replyConfirmed) setMessage({ type: 'error', text: 'Outcome chưa rõ. Giữ nội dung và tải lại case trước khi gửi lại phản hồi.' });
    }
    } finally {
      finishMutation(mutationToken);
    }
  }

  async function reloadPendingTicket(ticketId = reconciliationTicketId) {
    if (!ticketId || caseBusy || mutationInFlight.current) return;
    const requestUserId = userId;
    const requestTicketQuery = requestedTicketQuery;
    const requestListQuery = listQuery;
    const mutationToken = beginMutation();
    if (!mutationToken) return;
    try {
      setReconciliationTicketId(ticketId);
      const pending = replyCommandsRef.current[ticketId];
      const loaded = pending
        ? await reconcilePendingReply(ticketId, pending, requestUserId, requestTicketQuery, requestListQuery)
        : await reconcileTicket(ticketId, requestUserId, requestTicketQuery, requestListQuery);
      if (!loaded && currentUserId.current === requestUserId && currentTicketQuery.current === requestTicketQuery
        && currentListQuery.current === requestListQuery) {
        setMessage({ type: 'error', text: 'Chưa xác minh được trạng thái ticket. Không gửi lại thao tác; hãy thử tải lại.' });
      }
    } catch {
      if (currentUserId.current === requestUserId && currentTicketQuery.current === requestTicketQuery
        && currentListQuery.current === requestListQuery) {
        setMessage({ type: 'error', text: 'Chưa xác minh được trạng thái ticket. Không gửi lại thao tác; hãy thử tải lại.' });
      }
    } finally {
      finishMutation(mutationToken);
    }
  }

  const listDataFresh = loadedQuery === viewQuery && !listError;
  const listPending = loading || (!listError && !listDataFresh);
  const visibleAnalytics = listDataFresh ? analytics : null;

  return (
    <div className="min-w-0 space-y-5 pb-2">
      <AdminPageHeader
        eyebrow="Hỗ trợ & Kiểm duyệt"
        title="Hỗ trợ & Kiểm duyệt"
        description="Xử lý yêu cầu hỗ trợ từ học viên/Creator và kiểm duyệt Q&A bị báo cáo, báo cáo FAQ, đánh giá khóa học theo đúng service sở hữu."
      />

      <nav
        aria-label="Phân mục hỗ trợ và kiểm duyệt"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
      >
        {[
          { id: 'tickets' as const, label: 'Yêu cầu hỗ trợ', icon: Headphones },
          { id: 'moderation' as const, label: 'Kiểm duyệt Q&A', icon: MessageSquareText },
          { id: 'faq-reports' as const, label: 'Báo cáo FAQ', icon: ShieldAlert },
          { id: 'reviews' as const, label: 'Đánh giá', icon: Star },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'tickets' && (
        <>

      {message && <StatusMessage type={message.type} message={message.text} />}
      <AdminTimeFilter compact
        value={timeFilter}
        onApply={applyTimeFilter}
        onReset={() => applyTimeFilter(getDefaultAdminTimeFilter())}
      />
      <AdminSupportOverview
        analytics={visibleAnalytics} buckets={timeBuckets} chartData={timeSeriesChartData}
        loading={listPending} error={listError || (!listPending && !visibleAnalytics ? 'Chưa tải được thống kê yêu cầu hỗ trợ.' : '')}
        onRetry={() => void loadTickets()}
      />
      {listDataFresh && !caseBusy && selectedTicket && (reconciliationTicketId === selectedTicket.id || replyCommands[selectedTicket.id]?.actorId === userId) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
          <span>Kết quả gửi chưa được xác minh. Đối chiếu ticket này trước khi thử lại cùng yêu cầu.</span>
          <Button variant="outline" size="sm" disabled={caseBusy} onClick={() => void reloadPendingTicket(selectedTicket.id)}>Tải lại ticket</Button>
        </div>
      )}

      <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
        <CardHeader className="border-b border-border/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-sm font-bold text-foreground">Danh sách yêu cầu</CardTitle>{listDataFresh && !listPending && <span className="text-xs tabular-nums text-muted-foreground">{pagination.total.toLocaleString('vi-VN')} yêu cầu phù hợp</span>}</div>
          <CardDescription className="text-xs text-muted-foreground">Lọc theo trạng thái, nhóm vấn đề, vai trò người gửi hoặc từ khóa.</CardDescription>
          <form onSubmit={(event) => { event.preventDefault(); applySearch(); }} className="mt-4 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_170px_170px_170px_auto]">
            <div className="relative min-w-0 md:col-span-2 xl:col-span-1">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Tìm yêu cầu hỗ trợ theo tiêu đề hoặc mô tả" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tiêu đề hoặc mô tả..." className="h-10 rounded-xl bg-muted/40 pl-9" />
            </div>
            <SoftSelect
              aria-label="Lọc theo trạng thái"
              size="sm"
              value={statusFilter}
              onValueChange={(nextStatus) => {
                const nextFilters = { ...listFilters, statusFilter: nextStatus, page: 1 };
                currentFilters.current = nextFilters;
                currentListQuery.current = supportListQuery(nextFilters);
                setPage(1);
                setStatusFilter(nextStatus);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                ...Object.entries(STATUS_LABEL).map(([val, lab]) => ({ label: lab, value: val })),
              ]}
            />
            <SoftSelect
              aria-label="Lọc theo nhóm"
              size="sm"
              value={categoryFilter}
              onValueChange={(nextCategory) => {
                const nextFilters = { ...listFilters, categoryFilter: nextCategory, page: 1 };
                currentFilters.current = nextFilters;
                currentListQuery.current = supportListQuery(nextFilters);
                setPage(1);
                setCategoryFilter(nextCategory);
              }}
              options={[
                { label: 'Tất cả nhóm', value: '' },
                ...Object.entries(CATEGORY_LABEL).map(([val, lab]) => ({ label: lab, value: val })),
              ]}
            />
            <SoftSelect
              aria-label="Lọc theo vai trò người gửi"
              size="sm"
              value={roleFilter}
              onValueChange={(nextRole) => {
                const nextFilters = { ...listFilters, roleFilter: nextRole, page: 1 };
                currentFilters.current = nextFilters;
                currentListQuery.current = supportListQuery(nextFilters);
                setPage(1);
                setRoleFilter(nextRole);
              }}
              options={[
                { label: 'Mọi vai trò', value: '' },
                ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })),
              ]}
            />
            <Button type="submit" variant="outline" className="rounded-xl font-semibold">Tìm kiếm</Button>
          </form>
          {search !== appliedSearch && <p role="status" className="text-xs leading-relaxed text-muted-foreground">Nhấn Tìm kiếm để áp dụng từ khóa mới. Thống kê và danh sách vẫn theo từ khóa đã áp dụng.</p>}
        </CardHeader>
        <CardContent className="min-w-0 p-5">
          {listPending ? (
            <LoadingState title="Đang tải danh sách yêu cầu hỗ trợ..." />
          ) : listError ? (
            <ErrorState title="Chưa tải được yêu cầu hỗ trợ" description={listError} onRetry={() => void loadTickets()} />
          ) : tickets.length === 0 ? (
            <EmptyState
              icon={Headphones}
              title="Không có yêu cầu hỗ trợ nào"
              description="Hiện tại không có ticket hỗ trợ nào phù hợp với bộ lọc."
            />
          ) : (
            <>
            <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-2">
                {tickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    aria-pressed={selectedTicket?.id === ticket.id}
                    title={ticket.subject}
                    onClick={() => setSelectedId(ticket.id)}
                    className={`w-full min-w-0 rounded-xl border p-4 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                      selectedTicket?.id === ticket.id
                        ? 'border-primary/30 bg-primary/5 ring-1 ring-primary/15'
                        : 'border-border/70 bg-background/40 hover:bg-primary/[0.03]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 font-bold text-foreground text-xs leading-snug">{ticket.subject}</p>
                      <StatusBadge status={ticket.status} customLabel={STATUS_LABEL[ticket.status]} size="sm" className="shrink-0 text-xs normal-case tracking-normal" />
                    </div>
                    <p className="mt-2 break-words text-xs leading-relaxed text-muted-foreground">
                      {ROLE_LABEL[ticket.userRole as keyof typeof ROLE_LABEL] || 'Người dùng'} · {ticket.userName || ticket.userEmail || ticket.userId.slice(0, 8)} · {CATEGORY_LABEL[ticket.category]}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">{new Date(ticket.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</p>
                    {ticket.id === linkedTicketId && <p className="mt-2 text-xs font-semibold text-primary">Mở riêng từ liên kết</p>}
                  </button>
                ))}
              </div>

              {selectedTicket && (
                <div className="min-w-0 space-y-5 rounded-2xl border border-border/70 bg-background/50 p-4 md:p-5">
                  <div className="flex min-w-0 flex-col gap-3 border-b border-border/60 pb-4">
                    <div>
                      <h2 className="break-words text-base font-bold text-foreground">{selectedTicket.subject}</h2>
                      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                        {ROLE_LABEL[selectedTicket.userRole as keyof typeof ROLE_LABEL] || 'Người dùng'} · {selectedTicket.userName || selectedTicket.userEmail || selectedTicket.userId} · {CATEGORY_LABEL[selectedTicket.category]} · {new Date(selectedTicket.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}
                      </p>
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {(['IN_PROGRESS', 'CLOSED'] as const).map((status) => (
                          <Button
                            key={status}
                            size="sm"
                            variant={selectedTicket.status === status ? 'default' : 'outline'}
                            className="rounded-xl text-xs font-semibold shadow-xs"
                            onClick={() => updateTicket(status)}
                            aria-describedby={status === 'IN_PROGRESS' && closedTicketCannotReopen
                              ? 'support-closed-ticket-reopen-locked'
                              : status === 'CLOSED' && !hasAdminReply
                                ? 'support-close-requirement'
                                : undefined}
                            disabled={caseBusy || reconciliationTicketId === selectedTicket.id || (closedTicketCannotReopen && status !== 'CLOSED') || (status === 'CLOSED' && !hasAdminReply)}
                          >
                            {STATUS_LABEL[status]}
                          </Button>
                        ))}
                      </div>
                      {closedTicketCannotReopen && (
                        <p id="support-closed-ticket-reopen-locked" className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                          Yêu cầu đã đóng và không thể chuyển lại sang trạng thái đang xử lý.
                        </p>
                      )}
                      {!hasAdminReply && (
                        <p id="support-close-requirement" className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                          Cần gửi ít nhất một phản hồi cho người dùng trước khi đóng yêu cầu.
                        </p>
                      )}
                    </div>
                  </div>

                  {selectedTicket.id === linkedTicketId && <p role="note" className="rounded-xl border border-primary/15 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">Yêu cầu này được mở riêng từ liên kết, ngoài trang kết quả hoặc bộ lọc hiện tại. Thống kê và phân trang vẫn tính theo bộ lọc, không theo số yêu cầu đang mở.</p>}
                  <div className="whitespace-pre-wrap break-words rounded-xl border border-border/60 bg-muted/30 p-4 text-sm leading-relaxed text-foreground">
                    {selectedTicket.description}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-foreground">Lịch sử phản hồi</h3>
                    {selectedTicket.replies.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">Chưa có phản hồi nào.</p>
                    ) : (
                      selectedTicket.replies.map((reply) => (
                        <div key={reply.id} className={`min-w-0 rounded-xl border p-4 ${reply.authorRole === 'ADMIN' ? 'border-primary/15 bg-primary/5' : 'border-border/60 bg-background/70'}`}>
                          <p className="text-xs font-bold text-foreground">
                            {reply.authorRole === 'ADMIN' ? 'Admin' : reply.authorName || reply.authorEmail || 'Người dùng'}
                            <span className="ml-2 font-normal text-muted-foreground text-xs">{new Date(reply.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</span>
                          </p>
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{reply.message}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {selectedTicket.status !== 'CLOSED' && (
                    <div className="space-y-2.5 border-t border-border/60 pt-4">
                      <label htmlFor="admin-support-reply" className="text-sm font-semibold text-foreground">Phản hồi yêu cầu</label>
                      <Textarea
                        id="admin-support-reply"
                        className="min-h-28 rounded-xl bg-background/80 text-sm"
                        placeholder="Nhập nội dung phản hồi cho học viên/creator..."
                        value={replyMessage}
                        disabled={caseBusy || Boolean(pendingReply)}
                        onChange={(event) => setReplyDrafts((current) => ({ ...current, [selectedTicket.id]: event.target.value }))}
                      />
                      <Button className="rounded-xl font-bold shadow-xs text-xs gap-1.5" disabled={caseBusy || (reconciliationTicketId === selectedTicket.id && !pendingReply) || replyMessage.trim().length < 2} onClick={submitReply}>
                        <Send className="size-3.5" />
                        {pendingReply ? 'Thử lại cùng yêu cầu' : 'Gửi phản hồi'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {pagination.totalPages > 1 && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
                <p className="text-sm text-muted-foreground">
                  Trang {pagination.page}/{pagination.totalPages} · {pagination.total} yêu cầu
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                    <ChevronLeft aria-hidden="true" className="mr-1 size-4" /> Trước
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}>
                    Sau <ChevronRight aria-hidden="true" className="ml-1 size-4" />
                  </Button>
                </div>
              </div>
            )}
            </>
          )}
        </CardContent>
      </Card>

      <fieldset disabled={!listDataFresh || listPending} className="min-w-0 space-y-3 border-0 p-0 [&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm [&>div]:backdrop-blur-none">
        <legend className="sr-only">Đối chiếu thông tin và quyền học của yêu cầu đã chọn</legend>
        {(!listDataFresh || listPending) && <p role="status" className="text-xs leading-relaxed text-muted-foreground">Hãy tải lại danh sách trước khi đối chiếu. Nội dung đã nhập vẫn được giữ lại.</p>}
        <SupportEvidencePanel
          key={selectedTicket?.id || 'no-ticket'}
          selectedUserId={selectedTicket?.userId}
          selectedCourseId={selectedTicket?.courseId}
          selectedOrderId={selectedTicket?.orderId}
          ticketId={selectedTicket?.id}
          ticketStatus={selectedTicket?.status}
        />
      </fieldset>
        </>
      )}

      {activeTab === 'moderation' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3 text-xs text-foreground">
            Chỉ hiển thị các câu hỏi Q&amp;A có báo cáo vi phạm từ người học. Hỏi đáp thông thường do Creator phụ trách tại Creator Studio.
          </div>

          <AdminToolbar
            searchValue={qaSearch}
            onSearchChange={(val) => {
              setQaSearch(val);
              setQaPage(1);
            }}
            searchPlaceholder="Tìm tiêu đề, nội dung, mã người dùng hoặc khóa học..."
            filters={
              <SoftSelect
                aria-label="Lọc trạng thái câu hỏi Q&A"
                size="sm"
                value={qaStatusFilter}
                onValueChange={(val) => {
                  setQaStatusFilter(val);
                  setQaPage(1);
                }}
                options={[
                  { label: 'Tất cả trạng thái', value: '' },
                  { label: 'Đang hiển thị', value: 'VISIBLE' },
                  { label: 'Đã ẩn', value: 'HIDDEN' },
                  { label: 'Đã khóa thảo luận', value: 'LOCKED' },
                ]}
              />
            }
            activeChips={[
              ...(qaSearch.trim()
                ? [{ key: 'search', label: `Từ khóa: ${qaSearch.trim()}`, onRemove: () => setQaSearch('') }]
                : []),
              ...(qaStatusFilter
                ? [{ key: 'status', label: `Trạng thái: ${qaStatusFilter}`, onRemove: () => setQaStatusFilter('') }]
                : []),
            ]}
            onReset={() => {
              setQaSearch('');
              setQaStatusFilter('');
              setQaPage(1);
            }}
          />

          <AdminDataState
            loading={qaLoading}
            error={qaError}
            onRetry={() => void loadQaQuestions()}
            empty={!qaLoading && !qaError && qaItems.length === 0}
            isFiltered={Boolean(qaSearch.trim() || qaStatusFilter)}
            onClearFilters={() => {
              setQaSearch('');
              setQaStatusFilter('');
              setQaPage(1);
            }}
            emptyTitle="Không có câu hỏi Q&A bị báo cáo"
            emptyDescription="Hiện chưa có câu hỏi Q&A nào bị báo cáo cần kiểm duyệt."
          >
            <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
              <CardContent className="p-0">
                <Table className="min-w-[880px]" aria-label="Danh sách câu hỏi Q&A bị báo cáo">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Câu hỏi &amp; Nội dung</TableHead>
                      <TableHead className="text-xs">Người hỏi</TableHead>
                      <TableHead className="text-xs">Tương tác</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Ngày tạo</TableHead>
                      <TableHead className="text-right text-xs">Kiểm duyệt</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {qaItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="max-w-md text-xs">
                          <p className="font-semibold text-foreground">{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.content}</p>
                          {item.courseId && (
                            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                              Course: {item.courseId.slice(0, 10)}…
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Link href={`/admin/users/${item.userId}`} className="font-semibold text-primary hover:underline">
                            {item.userId.slice(0, 12)}…
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item._count.answers} trả lời · {item._count.reports} báo cáo
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge status={item.isHidden ? 'HIDDEN' : 'VISIBLE'} size="sm" />
                            {item.lockedAt && <StatusBadge status="LOCKED" size="sm" />}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {ICT_DATE_TIME.format(new Date(item.createdAt))}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void openQaDetail(item)}
                              className="h-8 px-2.5 text-xs"
                            >
                              Chi tiết ({item._count.answers})
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setQaReason('');
                                setQaPendingModeration({ item, action: item.isHidden ? 'UNHIDE' : 'HIDE' });
                              }}
                              className="h-8 gap-1 px-2.5 text-xs"
                            >
                              {item.isHidden ? (
                                <>
                                  <Eye className="size-3.5" aria-hidden="true" />
                                  Hiện
                                </>
                              ) : (
                                <>
                                  <EyeOff className="size-3.5" aria-hidden="true" />
                                  Ẩn
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setQaReason('');
                                setQaPendingModeration({ item, action: item.lockedAt ? 'UNLOCK' : 'LOCK' });
                              }}
                              className="h-8 gap-1 px-2.5 text-xs"
                            >
                              {item.lockedAt ? (
                                <>
                                  <Unlock className="size-3.5" aria-hidden="true" />
                                  Mở khóa
                                </>
                              ) : (
                                <>
                                  <Lock className="size-3.5" aria-hidden="true" />
                                  Khóa
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            {qaPagination && (
              <AdminPaginationBar
                page={qaPagination.page}
                totalPages={qaPagination.totalPages}
                total={qaPagination.total}
                itemLabel="câu hỏi"
                onPageChange={setQaPage}
              />
            )}
          </AdminDataState>

          <ConfirmDialog
            isOpen={Boolean(qaPendingModeration)}
            onClose={() => {
              if (!qaModerating) setQaPendingModeration(null);
            }}
            onConfirm={handleConfirmQaModeration}
            title={qaPendingModeration ? QA_ACTION_LABELS[qaPendingModeration.action] : 'Kiểm duyệt Q&A'}
            message={
              qaPendingModeration
                ? `Xác nhận ${QA_ACTION_LABELS[qaPendingModeration.action].toLowerCase()} cho "${qaPendingModeration.item.title}". Hành động được ghi vào lịch sử kiểm duyệt của Learning.`
                : ''
            }
            variant={
              qaPendingModeration?.action === 'HIDE' || qaPendingModeration?.action === 'LOCK'
                ? 'danger'
                : 'default'
            }
            confirmLabel={qaPendingModeration ? QA_ACTION_LABELS[qaPendingModeration.action] : 'Xác nhận'}
            loading={qaModerating}
            confirmationReason={{
              value: qaReason,
              onChange: setQaReason,
              label: 'Lý do kiểm duyệt (tối thiểu 5 ký tự)',
              minLength: 5,
            }}
          />

          <AdminDrawer
            open={qaDetailOpen}
            onOpenChange={setQaDetailOpen}
            title={qaDetailData?.title ?? 'Chi tiết Hỏi đáp'}
            subtitle={qaDetailData ? `Tác giả câu hỏi · #${qaDetailData.userId.slice(0, 8)}` : undefined}
            entityId={qaDetailData?.id}
          >
            <AdminDataState
              loading={qaDetailLoading}
              error={qaDetailError}
              onRetry={qaDetailId ? () => void openQaDetail({ id: qaDetailId } as AdminQaQuestionItemDto) : undefined}
            >
              {qaDetailData && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge status={qaDetailData.isHidden ? 'HIDDEN' : 'VISIBLE'} size="sm" />
                      {qaDetailData.lockedAt && <StatusBadge status="LOCKED" size="sm" />}
                    </div>
                    <p className="whitespace-pre-wrap text-foreground leading-relaxed">{qaDetailData.content}</p>
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold">Câu trả lời ({qaDetailData.answers.length})</p>
                    {qaDetailData.answers.length === 0 ? (
                      <p className="text-muted-foreground">Chưa có câu trả lời nào.</p>
                    ) : (
                      qaDetailData.answers.map((ans) => (
                        <div key={ans.id} className="rounded-xl border border-border/70 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-muted-foreground">{ans.userId.slice(0, 12)}…</span>
                            <div className="flex items-center gap-2">
                              <Badge variant={ans.isHidden ? 'danger' : 'outline'}>
                                {ans.isHidden ? 'Đã ẩn' : 'Hiển thị'}
                              </Badge>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setQaAnswerReason('');
                                  setQaAnswerTarget({ answerId: ans.id, action: ans.isHidden ? 'UNHIDE' : 'HIDE' });
                                }}
                              >
                                {ans.isHidden ? 'Hiện trả lời' : 'Ẩn trả lời'}
                              </Button>
                            </div>
                          </div>
                          <p className="whitespace-pre-wrap text-foreground">{ans.content}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {(qaDetailData.moderationHistory ?? []).length > 0 && (
                    <div className="space-y-2 border-t border-border/70 pt-3">
                      <p className="font-semibold">Lịch sử kiểm duyệt ({(qaDetailData.moderationHistory ?? []).length})</p>
                      {(qaDetailData.moderationHistory ?? []).map((h) => (
                        <div key={h.id} className="rounded-xl border border-border/60 p-2.5">
                          <p className="font-semibold">{h.action}</p>
                          <p className="text-muted-foreground">{h.reason || '—'} · {ICT_DATE_TIME.format(new Date(h.createdAt))}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </AdminDataState>
          </AdminDrawer>

          <ConfirmDialog
            isOpen={Boolean(qaAnswerTarget)}
            onClose={() => setQaAnswerTarget(null)}
            onConfirm={async () => {
              if (!qaAnswerTarget || !qaDetailData) return false;
              const res = await moderateAdminQaAnswerAction(qaAnswerTarget.answerId, {
                action: qaAnswerTarget.action,
                reason: qaAnswerReason.trim(),
              });
              if (!res.success) {
                toast('error', 'Không cập nhật được câu trả lời', res.message);
                return false;
              }
              toast('success', qaAnswerTarget.action === 'HIDE' ? 'Đã ẩn câu trả lời' : 'Đã hiện lại câu trả lời');
              const refreshed = await getAdminQaDetailAction(qaDetailData.id);
              if (refreshed.success && refreshed.data) setQaDetailData(refreshed.data);
              return true;
            }}
            title={qaAnswerTarget?.action === 'HIDE' ? 'Ẩn câu trả lời' : 'Hiện lại câu trả lời'}
            message="Nhập lý do kiểm duyệt tối thiểu 5 ký tự."
            variant={qaAnswerTarget?.action === 'HIDE' ? 'danger' : 'default'}
            confirmationReason={{ value: qaAnswerReason, onChange: setQaAnswerReason, minLength: 5 }}
          />
        </div>
      )}

      {activeTab === 'faq-reports' && <CourseFaqReportQueue />}

      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <AdminToolbar
            searchValue={reviewsSearch}
            onSearchChange={(val) => {
              setReviewsSearch(val);
              setReviewsPage(1);
            }}
            searchPlaceholder="Tìm theo khóa học, người đánh giá hoặc nội dung..."
            filters={
              <SoftSelect
                aria-label="Lọc đánh giá gắn cờ"
                size="sm"
                value={reviewsFlagFilter}
                onValueChange={(val) => {
                  setReviewsFlagFilter(val);
                  setReviewsPage(1);
                }}
                options={[
                  { label: 'Đã gắn cờ / Ẩn', value: 'true' },
                  { label: 'Tất cả đánh giá', value: '' },
                  { label: 'Chưa gắn cờ', value: 'false' },
                ]}
              />
            }
            activeChips={[
              ...(reviewsSearch.trim()
                ? [{ key: 'search', label: `Từ khóa: ${reviewsSearch.trim()}`, onRemove: () => setReviewsSearch('') }]
                : []),
              ...(reviewsFlagFilter
                ? [{ key: 'flag', label: reviewsFlagFilter === 'true' ? 'Đã gắn cờ' : 'Chưa gắn cờ', onRemove: () => setReviewsFlagFilter('') }]
                : []),
            ]}
            onReset={() => {
              setReviewsSearch('');
              setReviewsFlagFilter('true');
              setReviewsPage(1);
            }}
          />

          <AdminDataState
            loading={reviewsLoading}
            error={reviews.length === 0 ? reviewsError : null}
            onRetry={() => void loadReviews()}
            empty={!reviewsLoading && !reviewsError && reviews.length === 0}
            isFiltered={Boolean(reviewsSearch.trim() || reviewsFlagFilter)}
            onClearFilters={() => {
              setReviewsSearch('');
              setReviewsFlagFilter('');
              setReviewsPage(1);
            }}
            emptyTitle="Không tìm thấy đánh giá nào"
            emptyDescription="Hiện tại không có đánh giá nào phù hợp với bộ lọc."
          >
            <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
              <CardContent className="p-0">
                <Table aria-label="Danh sách đánh giá khóa học">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Khóa học</TableHead>
                      <TableHead className="text-xs">Người đánh giá</TableHead>
                      <TableHead className="text-xs">Điểm</TableHead>
                      <TableHead className="text-xs">Nội dung</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Ngày</TableHead>
                      <TableHead className="text-right text-xs">Hành động</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reviews.map((r) => {
                      const isHidden = r.moderationStatus === 'HIDDEN' || (r.moderationStatus === undefined && r.isFlagged);
                      return (
                        <TableRow key={r.id}>
                          <TableCell className="max-w-44 truncate text-xs font-semibold text-foreground">
                            {r.course?.title || r.courseTitle || 'Khóa học'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {r.user?.name || r.userName || 'Học viên'}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${r.rating} trên 5 sao`}>
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span key={i} className={i < r.rating ? 'opacity-100' : 'opacity-25'}>★</span>
                              ))}
                            </span>
                          </TableCell>
                          <TableCell className="max-w-64 truncate text-xs text-foreground">
                            {r.comment || 'Không có bình luận'}
                          </TableCell>
                          <TableCell>
                            <StatusBadge
                              status={isHidden ? 'HIDDEN' : 'VISIBLE'}
                              customLabel={isHidden ? 'HIDDEN' : 'VISIBLE'}
                              size="sm"
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant={isHidden ? 'outline' : 'secondary'}
                              size="sm"
                              className="h-8 gap-1 rounded-xl text-xs font-semibold"
                              onClick={() => {
                                setReviewModReason('');
                                setReviewModTarget({ review: r, nextFlagged: !isHidden });
                              }}
                            >
                              <Flag className="size-3" aria-hidden="true" />
                              {isHidden ? 'Khôi phục' : 'Ẩn review'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            {reviewsPagination && (
              <AdminPaginationBar
                page={reviewsPagination.page}
                totalPages={reviewsPagination.totalPages}
                total={reviewsPagination.total}
                itemLabel="đánh giá"
                onPageChange={setReviewsPage}
              />
            )}
          </AdminDataState>

          <ConfirmDialog
            isOpen={Boolean(reviewModTarget)}
            onClose={() => {
              if (!reviewModBusy) setReviewModTarget(null);
            }}
            onConfirm={handleConfirmReviewModeration}
            title={reviewModTarget?.nextFlagged ? 'Ẩn / gắn cờ đánh giá' : 'Khôi phục đánh giá'}
            message={
              reviewModTarget?.nextFlagged
                ? 'Đánh giá sẽ bị ẩn khỏi khóa học theo quyết định kiểm duyệt của Catalog owner.'
                : 'Đánh giá sẽ được hiển thị lại công khai trên khóa học.'
            }
            variant={reviewModTarget?.nextFlagged ? 'danger' : 'default'}
            confirmLabel={reviewModTarget?.nextFlagged ? 'Ẩn đánh giá' : 'Khôi phục'}
            loading={reviewModBusy}
            confirmationReason={{
              value: reviewModReason,
              onChange: setReviewModReason,
              label: 'Lý do kiểm duyệt (tối thiểu 5 ký tự)',
              minLength: 5,
            }}
          />
        </div>
      )}
    </div>
  );
}
