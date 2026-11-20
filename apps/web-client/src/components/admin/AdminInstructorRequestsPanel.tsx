'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  approveInstructorRequestAction,
  getInstructorRequestByIdAdminAction,
  getInstructorRequestStatsAction,
  listInstructorRequestsAdminAction,
  rejectInstructorRequestAction,
  type CreatorApplicationAnalyticsDto,
  type InstructorRequestDto,
  type ProfessionalEvidenceKind,
} from '@/app/actions/instructor';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart } from '@/components/admin/AdminTimeSeriesChart';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { Pagination } from '@/components/ui/pagination';
import { toast } from '@/components/ui/toast';
import { ArrowLeft, CheckCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, FileText, UserCheck, XCircle } from 'lucide-react';
import { DEFAULT_ADMIN_TIME_ZONE, getDefaultAdminTimeFilter, resolveAdminTimeRange, type AdminTimeFilterValue } from '@/lib/admin-time';

type AdminInstructorRequestsPanelProps = {
  requestId: string | null;
  onOpenDetail: (id: string) => void;
  onBackToList: () => void;
  timeFilter?: AdminTimeFilterValue;
  onApplyTimeFilter?: (value: AdminTimeFilterValue) => void;
  onResetTimeFilter?: () => void;
};

const PROFILE_PAGE_SIZE = 20;

function normalizeStatus(status?: string | null) {
  return (status || '').toUpperCase();
}

function Field({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap rounded-xl border border-white/70 bg-white/60 px-4 py-3 text-xs text-foreground leading-relaxed shadow-xs">{value}</p>
    </div>
  );
}

function EvidenceReferenceField({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  const isExternalReference = value.startsWith('EXTERNAL_REFERENCE:');
  const uri = isExternalReference ? value.slice('EXTERNAL_REFERENCE:'.length) : value;
  let safeHref: string | null = null;
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) safeHref = parsed.toString();
  } catch { /* Display the stored value without making it a link. */ }

  return (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="rounded-xl border border-white/70 bg-white/60 px-4 py-3 text-xs leading-relaxed shadow-xs">
        <p className="font-semibold text-foreground">{isExternalReference ? 'Tham chiếu HTTPS bên ngoài' : 'Tham chiếu cũ, chưa ghi nhận nguồn lưu trữ'}</p>
        <p className="mt-1 text-muted-foreground">
          {isExternalReference
            ? 'NexEdu không tải hoặc lưu tài liệu này. Kiểm tra nhà cung cấp và nội dung trước khi mở.'
            : 'Dữ liệu lịch sử chưa xác định URL này là tệp đã lưu hay liên kết bên ngoài.'}
        </p>
        {safeHref
          ? <a href={safeHref} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all font-medium text-primary underline underline-offset-2">Mở tham chiếu</a>
          : <p className="mt-2 break-all text-foreground">{uri}</p>}
      </div>
    </div>
  );
}

function EvidenceFileField({ label, mediaId }: { label: string; mediaId?: string | null }) {
  if (!mediaId) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="rounded-xl border border-white/70 bg-white/60 px-4 py-3 text-xs leading-relaxed shadow-xs">
        <p className="text-muted-foreground">Tệp riêng tư được lưu trong Media Service. Chỉ Creator sở hữu hồ sơ và Admin đã đăng nhập mới xem được.</p>
        <a
          href={`/api/media/${encodeURIComponent(mediaId)}/content`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block font-medium text-primary underline underline-offset-2"
        >
          Mở tệp đã tải lên
        </a>
      </div>
    </div>
  );
}

function ProfessionalEvidenceField({ kind, description, url }: { kind: ProfessionalEvidenceKind; description: string; url: string }) {
  const labels: Record<ProfessionalEvidenceKind, string> = {
    TEACHING_SAMPLE: 'Bài dạy mẫu', PROJECT: 'Dự án đã thực hiện', ARTICLE: 'Bài viết chuyên môn',
    TEACHING_ORGANIZATION: 'Nơi từng giảng dạy', PROFESSIONAL_PROFILE: 'Hồ sơ chuyên môn',
  };
  let safeHref: string | null = null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) safeHref = parsed.toString();
  } catch { /* Keep invalid legacy evidence visible as plain text. */ }

  return <div className="space-y-1 md:col-span-2">
    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{labels[kind] || 'Minh chứng chuyên môn'}</p>
    <div className="rounded-xl border border-white/70 bg-white/60 px-4 py-3 text-xs leading-relaxed shadow-xs">
      <p className="whitespace-pre-wrap text-foreground">{description}</p>
      {safeHref ? <a href={safeHref} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all font-medium text-primary underline underline-offset-2">Mở liên kết minh chứng</a> : <p className="mt-2 break-all text-foreground">{url}</p>}
      <p className="mt-2 text-muted-foreground">Liên kết do ứng viên cung cấp; cần tự xem xét nội dung và không xem approval là xác minh độc lập.</p>
    </div>
  </div>;
}

export function AdminInstructorRequestsPanel({ requestId, onOpenDetail, onBackToList, timeFilter, onApplyTimeFilter, onResetTimeFilter }: AdminInstructorRequestsPanelProps) {
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState('');
  const [requests, setRequests] = useState<InstructorRequestDto[]>([]);
  const [listTotal, setListTotal] = useState(0);
  const [listTotalPages, setListTotalPages] = useState(1);
  const [listPage, setListPage] = useState(1);
  const [localTimeFilter, setLocalTimeFilter] = useState(getDefaultAdminTimeFilter);
  const appliedTimeFilter = timeFilter ?? localTimeFilter;
  const [stats, setStats] = useState<CreatorApplicationAnalyticsDto | null>(null);
  const range = useMemo(
    () => resolveAdminTimeRange(appliedTimeFilter),
    [appliedTimeFilter],
  );

  const [detail, setDetail] = useState<InstructorRequestDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ isOpen: boolean; mode: 'approve' | 'reject' | null }>({ isOpen: false, mode: null });

  const listVersion = useRef(0);
  const loadList = useCallback(async () => {
    const version = ++listVersion.current;
    setLoadingList(true);
    setError('');
    try {
      const [statsRes, listRes] = await Promise.all([
        getInstructorRequestStatsAction(range),
        listInstructorRequestsAdminAction({ ...range, page: listPage, limit: PROFILE_PAGE_SIZE }),
      ]);

      if (version !== listVersion.current) return;
      if (!statsRes.success || !statsRes.stats) {
        setError('Không tải được thống kê hồ sơ Creator. Hãy thử tải lại.');
        setStats(null);
      } else {
        setStats(statsRes.stats);
      }

      if (!listRes.success) {
        setError((prev) => {
          const listError = 'Không tải được danh sách hồ sơ Creator. Hãy thử tải lại.';
          return prev ? `${prev} ${listError}` : listError;
        });
        setRequests([]);
        setListTotal(0);
        setListTotalPages(1);
      } else {
        setRequests(listRes.requests);
        setListTotal(listRes.total);
        setListTotalPages(listRes.totalPages);
      }
    } catch {
      if (version !== listVersion.current) return;
      setError('Chưa thể tải hồ sơ Creator. Hãy thử lại sau.');
      setRequests([]);
      setListTotal(0);
      setListTotalPages(1);
      setStats(null);
    } finally {
      if (version === listVersion.current) setLoadingList(false);
    }
  }, [listPage, range]);

  useEffect(() => {
    if (requestId) return;
    const cancel = scheduleTask(() => void loadList());
    return () => { cancel(); listVersion.current += 1; };
  }, [requestId, loadList]);

  useEffect(() => {
    let cancelled = false;
    async function loadDetail() {
      setLoadingDetail(true);
      setDetailError('');
      try {
        const result = await getInstructorRequestByIdAdminAction(requestId as string);
        if (cancelled) return;
        if (!result.success || !result.request) {
          setDetailError('Không tìm thấy hồ sơ hoặc hồ sơ không còn khả dụng.');
          setDetail(null);
        } else {
          setDetail(result.request);
          setRejectReason(result.request.rejectionReason || '');
        }
      } catch {
        if (!cancelled) {
          setDetailError('Không thể kết nối để tải hồ sơ Creator.');
          setDetail(null);
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    }
    const cancelScheduled = scheduleTask(() => {
      if (!requestId) {
        setDetail(null);
        setDetailError('');
        setRejectReason('');
        return;
      }
      void loadDetail();
    });
    return () => {
      cancelled = true;
      cancelScheduled();
    };
  }, [requestId]);

  const canReview = useMemo(() => normalizeStatus(detail?.status) === 'PENDING', [detail?.status]);
  const isLearnerApplicant = ['LEARNER', 'STUDENT'].includes((detail?.applicantRole || '').toUpperCase());
  const hasAlternateLearnerEmail = Boolean(
    detail?.applicantEmail
      && detail.email.trim().toLowerCase() !== detail.applicantEmail.trim().toLowerCase(),
  );
  const canApprove = canReview && (!isLearnerApplicant || hasAlternateLearnerEmail);

  const chartData = useMemo(() => {
    const statusCounts = new Map<string, Record<string, number>>();
    for (const bucket of stats?.series ?? []) {
      const values = statusCounts.get(bucket.bucketKey) ?? { pending: 0, approved: 0, rejected: 0 };
      if (bucket.status in values) values[bucket.status] += bucket.count;
      statusCounts.set(bucket.bucketKey, values);
    }
    return range.buckets.map((bucket) => ({
      bucketKey: bucket.key,
      values: statusCounts.get(bucket.key) ?? { pending: 0, approved: 0, rejected: 0 },
    }));
  }, [range.buckets, stats?.series]);

  const handleApprove = async () => {
    if (!requestId || !detail || !canApprove) return false;
    setActionLoading(true);
    setDetailError('');
    try {
      const result = await approveInstructorRequestAction(requestId);
      if (!result.success) {
        const message = 'Chưa thể duyệt hồ sơ. Hãy tải lại trang và thử lại.';
        setDetailError(message);
        toast('error', 'Duyệt thất bại', message);
        return false;
      }
      toast(
        'success',
        detail.requestType === 'EVIDENCE_UPDATE' ? 'Đã xử lý cập nhật hồ sơ' : 'Đã duyệt hồ sơ Creator',
        detail.requestType === 'EVIDENCE_UPDATE'
          ? `Cập nhật hồ sơ của ${detail.fullName} đã được xử lý; quyền publish hiện tại được giữ nguyên. Thao tác này không chứng nhận chuyên môn độc lập.`
          : isLearnerApplicant
            ? `Lời mời tạo tài khoản Creator riêng đang được gửi đến ${detail.email}. Tài khoản Learner và lịch sử học của ${detail.fullName} được giữ nguyên.`
            : `${detail.fullName} được phép publish nội dung; loại tài khoản Creator không thay đổi.`,
      );
      onBackToList();
      return true;
    } catch {
      setDetailError('Không thể kết nối để duyệt hồ sơ Creator.');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!requestId || !detail || !canReview) return false;
    const reason = rejectReason.trim();
    if (reason.length < 10) {
      const message = 'Lý do từ chối phải có ít nhất 10 ký tự.';
      setDetailError(message);
      toast('error', 'Thiếu lý do', message);
      return false;
    }

    setActionLoading(true);
    setDetailError('');
    try {
      const result = await rejectInstructorRequestAction(requestId, reason);
      if (!result.success) {
        const message = 'Chưa thể cập nhật hồ sơ. Hãy tải lại trang và thử lại.';
        setDetailError(message);
        toast('error', 'Từ chối thất bại', message);
        return false;
      }
      toast('info', 'Đã từ chối đơn', `${detail.fullName} đã được thông báo.`);
      onBackToList();
      return true;
    } catch {
      setDetailError('Không thể kết nối để cập nhật hồ sơ Creator.');
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const openRejectConfirm = () => {
    if (rejectReason.trim().length < 10) {
      const message = 'Lý do từ chối phải có ít nhất 10 ký tự.';
      setDetailError(message);
      toast('error', 'Thiếu lý do', message);
      return;
    }
    setConfirmDialog({ isOpen: true, mode: 'reject' });
  };

  if (requestId) {
    return (
      <div className="space-y-8">
        <Button type="button" variant="ghost" className="w-fit gap-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground" onClick={onBackToList}>
          <ArrowLeft className="size-4" />
          Quay lại danh sách đơn
        </Button>

        {detailError && !detail && <StatusMessage type="error" message={detailError} />}

        {loadingDetail ? (
          <LoadingState title="Đang tải chi tiết hồ sơ Creator..." />
        ) : detail ? (
          <>
            {detailError && <StatusMessage type="error" message={detailError} />}
            {canReview && isLearnerApplicant && <div role="note" className={`rounded-xl px-4 py-3 text-sm ${hasAlternateLearnerEmail ? 'border border-primary/20 bg-primary/5 text-foreground' : 'border border-amber-300 bg-amber-50 text-amber-950'}`}>
              {hasAlternateLearnerEmail
                ? 'Duyệt một lần sẽ xét hồ sơ, cho phép email đăng ký Creator tạo tài khoản và gửi lời mời. Tài khoản Learner cùng lịch sử học vẫn được giữ nguyên.'
                : 'Hồ sơ này dùng email tài khoản Learner cũ. Từ chối hồ sơ với hướng dẫn cập nhật email khác để ứng viên gửi lại; không duyệt vào tài khoản Learner.'}
            </div>}

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">{detail.fullName}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Mã đơn: <span className="font-mono text-foreground font-semibold">{detail.id}</span> · User ID:{' '}
                  <span className="font-mono text-foreground font-semibold">{detail.userId}</span>
                </p>
                <div className="mt-3">
                  <StatusBadge status={detail.status} />
                </div>
              </div>

              {canReview && (
                <div className="flex w-full flex-col gap-3 sm:w-auto">
                  <div className="sm:max-w-sm">
                    <label htmlFor="reject-reason" className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Lý do từ chối
                    </label>
                    <textarea
                      id="reject-reason"
                      rows={3}
                      value={rejectReason}
                      onChange={(event) => setRejectReason(event.target.value)}
                      placeholder="Nhập lý do để Creator bổ sung hồ sơ..."
                      className="w-full resize-none rounded-xl border border-white/70 bg-white/70 px-3 py-2 text-xs outline-none focus:border-primary shadow-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" disabled={actionLoading || !canApprove} title={isLearnerApplicant && !hasAlternateLearnerEmail ? 'Hồ sơ cần email Creator khác với email tài khoản Learner.' : undefined} className="gap-1.5 rounded-xl font-bold text-xs shadow-xs" onClick={() => setConfirmDialog({ isOpen: true, mode: 'approve' })}>
                      <CheckCircle className="size-3.5" />
                      Duyệt
                    </Button>
                    <Button type="button" variant="destructive" disabled={actionLoading} className="gap-1.5 rounded-xl font-bold text-xs shadow-xs" onClick={openRejectConfirm}>
                      <XCircle className="size-3.5" />
                      Từ chối
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">{detail.requestType === 'EVIDENCE_UPDATE' ? 'Cập nhật hồ sơ Creator' : 'Hồ sơ Creator'}</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  {detail.requestType === 'EVIDENCE_UPDATE' ? 'Admin xử lý bản cập nhật hồ sơ; trạng thái này không xác nhận chuyên môn độc lập hoặc chất lượng nội dung.' : null}
                  {normalizeStatus(detail.status) === 'PENDING' && 'Đơn đang chờ Admin xử lý.'}
                  {normalizeStatus(detail.status) === 'APPROVED' && (detail.requestType === 'EVIDENCE_UPDATE' ? 'Bản cập nhật hồ sơ đã được Admin xử lý; quyền publish đã có không đổi.' : isLearnerApplicant ? `Đơn đã được duyệt; lời mời tạo tài khoản Creator riêng được gửi đến ${detail.email}. Tài khoản Learner hiện tại không thay đổi.` : 'Đơn đã được duyệt; Creator có thể xuất bản nội dung. Việc duyệt cấp quyền publish, không xác nhận mọi nội dung.')}
                  {normalizeStatus(detail.status) === 'REJECTED' && (detail.requestType === 'EVIDENCE_UPDATE' ? 'Yêu cầu cập nhật này bị từ chối; quyền publish đã có vẫn được giữ.' : 'Đơn đã bị từ chối. Lý do từ chối hiển thị trực tiếp cho Creator.')}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5 md:grid-cols-2 pt-5">
                <Field label="Loại hồ sơ" value={detail.requestType === 'EVIDENCE_UPDATE' ? 'Cập nhật thông tin Creator' : 'Đăng ký Creator'} />
                <Field label="Loại tài khoản" value={detail.applicantRole || 'Không xác định'} />
                <Field label={isLearnerApplicant ? 'Email đăng ký Creator' : 'Email'} value={detail.email} />
                {isLearnerApplicant && <Field label="Email tài khoản Learner" value={detail.applicantEmail} />}
                <Field label="Điện thoại" value={detail.phone} />
                <Field label="Chuyên môn" value={detail.expertise} />
                <Field label="Số năm kinh nghiệm" value={detail.experienceYears} />
                <div className="md:col-span-2"><Field label="Giới thiệu bản thân" value={detail.bio} /></div>
                <div className="md:col-span-2"><Field label="Tên khóa học dự kiến" value={detail.courseTitle} /></div>
                <Field label="Danh mục" value={detail.courseCategory} />
                <Field label="Đối tượng học viên" value={detail.targetStudents} />
                <div className="md:col-span-2"><Field label="Mô tả khóa học" value={detail.courseDescription} /></div>
                {detail.rejectionReason && <div className="md:col-span-2"><Field label="Lý do từ chối" value={detail.rejectionReason} /></div>}
                <Field label="GitHub" value={detail.github} />
                <Field label="LinkedIn" value={detail.linkedin} />
                <Field label="Website cá nhân" value={detail.website} />
                <Field label="Kênh YouTube" value={detail.youtube} />
                <EvidenceFileField label="Tệp CV" mediaId={detail.cvMediaId} />
                <EvidenceFileField label="Tệp chứng chỉ chuyên môn" mediaId={detail.certificateMediaId} />
                {detail.supportingDocumentMediaIds?.map((mediaId, index) => (
                  <EvidenceFileField key={mediaId} label={`Tệp hồ sơ ${index + 1}`} mediaId={mediaId} />
                ))}
                <EvidenceReferenceField label="Tham chiếu CV lịch sử" value={detail.cvFile} />
                <EvidenceReferenceField label="Tham chiếu chứng chỉ lịch sử" value={detail.certificateFile} />
                <EvidenceReferenceField label="Tham chiếu giấy tờ chuyên môn" value={detail.identityCard} />
                <EvidenceReferenceField label="Tham chiếu ảnh đại diện" value={detail.avatar} />
                {detail.professionalEvidence?.map((evidence, index) => <ProfessionalEvidenceField key={`${evidence.kind}-${index}`} kind={evidence.kind} description={evidence.description} url={evidence.url} />)}
                <div className="text-xs font-semibold text-muted-foreground md:col-span-2">
                  Ngày gửi: {new Date(detail.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}
                </div>
              </CardContent>
            </Card>

            <ConfirmDialog
              isOpen={confirmDialog.isOpen}
              onClose={() => setConfirmDialog({ isOpen: false, mode: null })}
              onConfirm={confirmDialog.mode === 'reject' ? handleReject : handleApprove}
              title={confirmDialog.mode === 'reject'
                ? detail.requestType === 'EVIDENCE_UPDATE' ? 'Từ chối cập nhật hồ sơ' : 'Từ chối hồ sơ Creator'
                : detail.requestType === 'EVIDENCE_UPDATE' ? 'Duyệt cập nhật hồ sơ' : 'Duyệt hồ sơ Creator'}
              message={
                confirmDialog.mode === 'reject'
                  ? detail.requestType === 'EVIDENCE_UPDATE'
                    ? 'Bạn có chắc muốn từ chối yêu cầu cập nhật này? Lý do sẽ được gửi cho Creator; quyền publish đã có vẫn được giữ.'
                    : 'Bạn có chắc muốn từ chối hồ sơ này? Lý do sẽ được gửi cho Creator để họ bổ sung.'
                  : detail.requestType === 'EVIDENCE_UPDATE'
                    ? 'Duyệt yêu cầu sẽ ghi nhận trạng thái xử lý hồ sơ. Quyền publish hiện tại của Creator không đổi; thao tác này không chứng nhận chuyên môn độc lập.'
                    : isLearnerApplicant
                      ? `Duyệt sẽ hoàn tất xét hồ sơ một lần, cho phép ${detail.email} tạo tài khoản và gửi lời mời Creator riêng. Tài khoản Learner cùng lịch sử học của ${detail.fullName} không thay đổi.`
                    : 'Duyệt hồ sơ này sẽ cấp quyền publish nội dung cho Creator. Tài khoản vẫn giữ loại Creator; nội dung vẫn cần đáp ứng policy riêng.'
              }
              variant={confirmDialog.mode === 'reject' ? 'danger' : 'default'}
              confirmLabel={confirmDialog.mode === 'reject' ? 'Từ chối' : detail.requestType === 'EVIDENCE_UPDATE' ? 'Duyệt cập nhật' : 'Duyệt hồ sơ'}
              loading={actionLoading}
            />
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Người dùng"
        title="Quản lý đơn đăng ký Creator"
        description="Xem hồ sơ và quyết định một lần. Với Learner, email Creator được cho phép đăng ký và nhận lời mời riêng; tài khoản cùng lịch sử học hiện tại được giữ nguyên. Lọc theo ngày gửi; thống kê dùng trạng thái hiện tại."
        variant="workspace"
      />

      <AdminTimeFilter
        value={appliedTimeFilter}
        onApply={(value) => { setListPage(1); (onApplyTimeFilter ?? setLocalTimeFilter)(value); }}
        onReset={() => { setListPage(1); if (onResetTimeFilter) onResetTimeFilter(); else setLocalTimeFilter(getDefaultAdminTimeFilter()); }}
        disabled={loadingList}
      />

      {error && <StatusMessage type="error" message={error} />}

      {loadingList ? (
        <LoadingState title="Đang tải dữ liệu đơn đăng ký Creator..." />
      ) : error ? (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardContent className="py-12 text-center">
            <p className="text-sm font-bold text-destructive">Không thể tải danh sách đơn</p>
            <p className="mt-1 text-xs text-muted-foreground">Vui lòng thử lại sau.</p>
            <Button className="mt-4 rounded-xl font-bold shadow-xs text-xs" onClick={() => void loadList()}>Thử tải lại</Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {stats && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Tổng hồ sơ" value={stats.total} hint="Trong khoảng thời gian đã chọn" icon={<FileText className="size-5" />} tone="default" />
              <MetricCard label="Chờ xem xét" value={stats.pending} hint="Cần thẩm định" icon={<Clock className="size-5" />} tone="warning" />
              <MetricCard label="Đã duyệt" value={stats.approved} hint="Hồ sơ hoặc cập nhật đã xử lý" icon={<CheckCircle2 className="size-5" />} tone="success" />
              <MetricCard label="Đã từ chối" value={stats.rejected} hint="Không đủ điều kiện" icon={<XCircle className="size-5" />} tone={stats.rejected > 0 ? 'danger' : 'default'} />
            </div>
          )}

          {stats && (
            <AdminTimeSeriesChart
              title="Hồ sơ gửi theo thời gian"
              buckets={range.buckets}
              series={[
                { key: 'pending', label: 'Chờ xem xét', colorToken: 'warning' },
                { key: 'approved', label: 'Đã duyệt', colorToken: 'success' },
                { key: 'rejected', label: 'Đã từ chối', colorToken: 'destructive' },
              ]}
              data={chartData}
              kind="stacked-bar"
            />
          )}

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Danh sách hồ sơ</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Sắp xếp theo thời gian gửi mới nhất.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {requests.length === 0 ? (
                <EmptyState
                  icon={UserCheck}
                  title="Chưa có hồ sơ trong khoảng thời gian này"
                  description="Hãy chọn khoảng thời gian khác để xem hồ sơ Creator đã gửi."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/70">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-white/50 hover:bg-transparent">
                        <TableHead className="font-bold text-muted-foreground">Họ tên</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Loại hồ sơ</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Email</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Chuyên môn</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Gửi lúc</TableHead>
                        <TableHead className="font-bold text-muted-foreground text-right">Thao tác</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {requests.map((request) => (
                        <TableRow key={request.id} className="border-b border-white/40 hover:bg-white/50">
                          <TableCell className="font-bold text-foreground">{request.fullName}</TableCell>
                          <TableCell className="text-xs font-medium text-foreground">{request.requestType === 'EVIDENCE_UPDATE' ? 'Cập nhật bằng chứng' : 'Đăng ký'}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{request.email}</TableCell>
                          <TableCell className="text-xs font-medium text-foreground">{request.expertise}</TableCell>
                          <TableCell><StatusBadge status={request.status} size="sm" /></TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(request.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</TableCell>
                          <TableCell className="text-right">
                            <Button type="button" size="sm" variant="outline" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs gap-1" onClick={() => onOpenDetail(request.id)}>
                              <Eye className="size-3.5" />
                              Chi tiết
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {requests.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
                    <span className="hidden sm:inline">Hiển thị {(listPage - 1) * PROFILE_PAGE_SIZE + 1}–{Math.min(listPage * PROFILE_PAGE_SIZE, listTotal)} trong </span>
                    {listTotal.toLocaleString('vi-VN')} hồ sơ
                  </p>
                  {listTotalPages > 1 && (
                    <>
                      <div className="flex items-center gap-2 sm:hidden" aria-label="Phân trang hồ sơ Creator">
                        <Button type="button" size="icon" variant="outline" aria-label="Trang trước" disabled={listPage <= 1 || loadingList} onClick={() => setListPage((page) => Math.max(1, page - 1))} className="size-11">
                          <ChevronLeft className="size-4" aria-hidden="true" />
                        </Button>
                        <span className="text-sm tabular-nums text-muted-foreground">Trang {listPage} / {listTotalPages}</span>
                        <Button type="button" size="icon" variant="outline" aria-label="Trang sau" disabled={listPage >= listTotalPages || loadingList} onClick={() => setListPage((page) => Math.min(listTotalPages, page + 1))} className="size-11">
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                      <Pagination
                        page={listPage}
                        totalPages={listTotalPages}
                        onPageChange={setListPage}
                        className="hidden shrink-0 pt-0 sm:flex"
                      />
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
