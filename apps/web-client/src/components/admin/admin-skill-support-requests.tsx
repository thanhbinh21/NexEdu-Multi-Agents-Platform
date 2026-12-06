'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderCheck,
  Hourglass,
  Link2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type {
  AdminSkillSupportRequestPage,
  AdminSkillSupportRequestStatus,
  AdminSkillSupportRequestView,
  SkillSupportRequestFilterStatus,
  SkillSupportRequestSource,
} from '@lms/types';
import { AdminPageHeader } from './AdminPageHeader';
import {
  AdminDataState,
  AdminDrawer,
  AdminMetricCard,
  AdminPaginationBar,
  AdminToolbar,
} from './admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import {
  buildAdminSupportRequestQuery,
  buildSkillSupportTriageInput,
  hasValidResolvedItemSelection,
  resolveSkillSupportDateWindow,
  type SkillSupportAgePreset,
} from './admin-skill-support-requests-utils';

const STATUS_LABELS: Record<AdminSkillSupportRequestStatus, string> = {
  OPEN: 'Đang chờ',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã có nội dung',
  CLOSED: 'Đã đóng',
};

const STATUS_VARIANT: Record<AdminSkillSupportRequestStatus, 'warning' | 'secondary' | 'success' | 'outline'> = {
  OPEN: 'warning',
  IN_PROGRESS: 'secondary',
  RESOLVED: 'success',
  CLOSED: 'outline',
};

const SOURCE_LABELS: Record<SkillSupportRequestSource, string> = {
  AI: 'Trợ lý AI',
  CV_JD: 'Phân tích CV/JD',
  CAREER: 'Career Intelligence',
  MY_ROADMAP: 'My Roadmap',
  OTHER: 'Khác',
};

function generateCommandId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000';
}

type CatalogItem = { id: string; title: string };

export function AdminSkillSupportRequests({
  actorId,
  items,
}: {
  actorId: string;
  items: CatalogItem[];
}) {
  const [resultPage, setResultPage] = useState<AdminSkillSupportRequestPage | null>(null);
  const [filter, setFilter] = useState<SkillSupportRequestFilterStatus | ''>('OPEN');
  const [sourceFilter, setSourceFilter] = useState<SkillSupportRequestSource | 'ALL'>('ALL');
  const [agePreset, setAgePreset] = useState<SkillSupportAgePreset>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [selectedRequest, setSelectedRequest] = useState<AdminSkillSupportRequestView | null>(null);
  const [savedMessage, setSavedMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === appliedSearch) return;
    const timer = setTimeout(() => {
      setAppliedSearch(trimmed);
      setPageNumber(1);
      setLoading(true);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, appliedSearch]);

  const dateWindow = useMemo(
    () => resolveSkillSupportDateWindow(agePreset, new Date(), customFrom, customTo),
    [agePreset, customFrom, customTo],
  );

  useEffect(() => {
    const controller = new AbortController();
    void personalApi<AdminSkillSupportRequestPage>(
      `/api/admin/skill-support-requests${buildAdminSupportRequestQuery({
        status: filter,
        source: sourceFilter,
        from: dateWindow.from,
        to: dateWindow.to,
        search: appliedSearch,
        page: pageNumber,
        pageSize: 20,
      })}`,
      { signal: controller.signal },
      actorId,
    ).then((result) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (!result.success || !result.data) {
        setError(result.message);
        return;
      }
      const lastPage = Math.max(1, Math.ceil(result.data.total / result.data.pageSize));
      if (pageNumber > lastPage) {
        setPageNumber(lastPage);
        return;
      }
      setResultPage(result.data);
      setError('');
    });
    return () => controller.abort();
  }, [actorId, filter, sourceFilter, dateWindow.from, dateWindow.to, appliedSearch, pageNumber, retry]);

  const requests = useMemo(() => resultPage?.entries ?? [], [resultPage]);
  const summary = resultPage?.summary;
  const itemTitles = useMemo(() => new Map(items.map((item) => [item.id, item.title])), [items]);

  async function reloadConflictRequest(id: string) {
    const query = buildAdminSupportRequestQuery({ status: '', search: id, page: 1, pageSize: 1 });
    const latest = await personalApi<AdminSkillSupportRequestPage>(
      `/api/admin/skill-support-requests${query}`,
      undefined,
      actorId,
    );
    if (!latest.success || !latest.data) return null;
    const request = latest.data.entries.find((entry) => entry.id === id) ?? null;
    if (request) {
      setSelectedRequest(request);
      setResultPage((current) =>
        current
          ? { ...current, entries: current.entries.map((entry) => (entry.id === id ? request : entry)) }
          : current,
      );
    }
    return request;
  }

  const hasActiveFilters = Boolean(
    filter || sourceFilter !== 'ALL' || agePreset !== 'ALL' || appliedSearch,
  );

  function clearAllFilters() {
    setFilter('');
    setSourceFilter('ALL');
    setAgePreset('ALL');
    setCustomFrom('');
    setCustomTo('');
    setSearch('');
    setAppliedSearch('');
    setPageNumber(1);
    setLoading(true);
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Tri thức chuẩn"
        title="Yêu cầu bổ sung kỹ năng"
        description="Tiếp nhận nhu cầu học kỹ năng mới từ Learner và liên kết vào canonical Roadmap & Item hiện có."
        actions={
          <Link href="/admin/roadmaps" className="inline-flex">
            <Button variant="outline" size="sm" className="gap-1.5">
              Mở Roadmap & Item
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <AdminMetricCard
          label="Tổng phù hợp"
          value={summary?.total ?? resultPage?.total ?? 0}
          hint="Theo nguồn, thời gian & từ khóa"
          icon={<ClipboardList className="size-4" />}
        />
        <AdminMetricCard
          label="Đang chờ"
          value={summary?.open ?? 0}
          hint="Chờ tiếp nhận xử lý"
          icon={<Clock className="size-4" />}
        />
        <AdminMetricCard
          label="Đang xử lý"
          value={summary?.inProgress ?? 0}
          hint="Đang đối chiếu catalog"
          icon={<Hourglass className="size-4" />}
        />
        <AdminMetricCard
          label="Đã liên kết"
          value={summary?.linked ?? summary?.resolved ?? 0}
          hint="Đã gắn Canonical Item"
          icon={<Link2 className="size-4" />}
        />
        <AdminMetricCard
          label="Đã đóng"
          value={summary?.rejected ?? summary?.closed ?? 0}
          hint="Ngoài phạm vi / đã đóng"
          icon={<XCircle className="size-4" />}
        />
        <AdminMetricCard
          label="Item công khai"
          value={items.length}
          hint="Item sẵn có để liên kết"
          icon={<FolderCheck className="size-4" />}
        />
      </div>

      <AdminToolbar
        searchValue={search}
        onSearchChange={(val) => setSearch(val)}
        searchPlaceholder="Tìm tên kỹ năng, Learner hoặc mã yêu cầu..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <div>
              <Label htmlFor="skill-request-filter" className="sr-only">
                Trạng thái yêu cầu
              </Label>
              <SoftSelect
                id="skill-request-filter"
                size="sm"
                className="w-44"
                value={filter}
                onValueChange={(value) => {
                  setFilter(value as SkillSupportRequestFilterStatus | '');
                  setPageNumber(1);
                  setLoading(true);
                  setSelectedRequest(null);
                }}
                options={[
                  { value: '', label: 'Tất cả trạng thái' },
                  ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
                ]}
              />
            </div>

            <div>
              <Label htmlFor="skill-request-source-filter" className="sr-only">
                Nguồn yêu cầu
              </Label>
              <SoftSelect
                id="skill-request-source-filter"
                size="sm"
                className="w-44"
                value={sourceFilter}
                onValueChange={(value) => {
                  setSourceFilter(value as SkillSupportRequestSource | 'ALL');
                  setPageNumber(1);
                  setLoading(true);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả nguồn' },
                  ...Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label })),
                ]}
              />
            </div>

            <div>
              <Label htmlFor="skill-request-age-filter" className="sr-only">
                Thời gian tạo
              </Label>
              <SoftSelect
                id="skill-request-age-filter"
                size="sm"
                className="w-40"
                value={agePreset}
                onValueChange={(value) => {
                  setAgePreset(value as SkillSupportAgePreset);
                  setPageNumber(1);
                  setLoading(true);
                }}
                options={[
                  { value: 'ALL', label: 'Mọi thời điểm' },
                  { value: '24H', label: '24 giờ qua' },
                  { value: '7D', label: '7 ngày qua' },
                  { value: '30D', label: '30 ngày qua' },
                  { value: 'CUSTOM', label: 'Tùy chỉnh ngày' },
                ]}
              />
            </div>

            {agePreset === 'CUSTOM' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  type="date"
                  aria-label="Từ ngày"
                  value={customFrom}
                  onChange={(event) => {
                    setCustomFrom(event.target.value);
                    setPageNumber(1);
                    setLoading(true);
                  }}
                  className="h-9 w-36 text-xs"
                />
                <span className="text-xs text-muted-foreground">–</span>
                <Input
                  type="date"
                  aria-label="Đến ngày"
                  value={customTo}
                  onChange={(event) => {
                    setCustomTo(event.target.value);
                    setPageNumber(1);
                    setLoading(true);
                  }}
                  className="h-9 w-36 text-xs"
                />
              </div>
            )}
          </div>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              setRetry((v) => v + 1);
            }}
          >
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Tải lại
          </Button>
        }
      />

      {savedMessage && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {savedMessage}
        </p>
      )}

      <AdminDataState
        loading={loading}
        loadingLabel="Đang tải yêu cầu"
        error={error || null}
        empty={!requests.length}
        isFiltered={hasActiveFilters}
        onClearFilters={clearAllFilters}
        onRetry={() => {
          setLoading(true);
          setRetry((v) => v + 1);
        }}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kỹ năng yêu cầu</TableHead>
              <TableHead>Người gửi</TableHead>
              <TableHead>Nguồn</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Liên kết Item</TableHead>
              <TableHead>Cập nhật</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request) => {
              const displayRequester = request.requesterDisplay || `Học viên #${request.ownerId.slice(0, 8)}`;
              return (
                <TableRow key={request.id}>
                  <TableCell className="max-w-xs font-semibold">
                    <p className="truncate">{request.label}</p>
                    {request.context?.roadmapTitle && (
                      <p className="truncate text-[11px] font-normal text-muted-foreground">
                        Bối cảnh: {request.context.roadmapTitle}
                      </p>
                    )}
                    <p className="font-mono text-[11px] font-normal text-muted-foreground">{request.id.slice(0, 8)}</p>
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-xs text-foreground">
                    {displayRequester}
                  </TableCell>
                  <TableCell className="text-xs">
                    {request.source ? (
                      <Badge variant="outline">{SOURCE_LABELS[request.source] ?? request.source}</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[request.status]}>{STATUS_LABELS[request.status]}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {request.resolvedCanonicalItemIds?.length
                      ? `${request.resolvedCanonicalItemIds.length} Item`
                      : 'Chưa liên kết'}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(request.updatedAt).toLocaleDateString('vi-VN')}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedRequest(request);
                        setSavedMessage('');
                      }}
                    >
                      Xem & xử lý
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {resultPage && (
          <div className="pt-3">
            <AdminPaginationBar
              page={resultPage.page}
              totalPages={Math.max(1, Math.ceil(resultPage.total / resultPage.pageSize))}
              total={resultPage.total}
              itemLabel="yêu cầu"
              loading={loading}
              onPageChange={(nextPage) => {
                setPageNumber(nextPage);
                setLoading(true);
              }}
            />
          </div>
        )}
      </AdminDataState>

      <AdminDrawer
        open={Boolean(selectedRequest)}
        onOpenChange={(open) => {
          if (!open) setSelectedRequest(null);
        }}
        title={selectedRequest?.label ?? 'Chi tiết yêu cầu kỹ năng'}
        subtitle={
          selectedRequest
            ? `Người gửi: ${selectedRequest.requesterDisplay || `Học viên #${selectedRequest.ownerId.slice(0, 8)}`}`
            : undefined
        }
        entityId={selectedRequest?.id}
      >
        {selectedRequest && (
          <TriageForm
            key={selectedRequest.id}
            request={selectedRequest}
            items={items}
            itemTitles={itemTitles}
            actorId={actorId}
            onSaved={(updated) => {
              setSelectedRequest(updated);
              setSavedMessage('Đã lưu trạng thái xử lý yêu cầu kỹ năng.');
              setLoading(true);
              setRetry((v) => v + 1);
            }}
            onConflict={reloadConflictRequest}
          />
        )}
      </AdminDrawer>
    </div>
  );
}

function TriageForm({
  request,
  items,
  itemTitles,
  actorId,
  onSaved,
  onConflict,
}: {
  request: AdminSkillSupportRequestView;
  items: CatalogItem[];
  itemTitles: Map<string, string>;
  actorId: string;
  onSaved: (request: AdminSkillSupportRequestView) => void;
  onConflict: (id: string) => Promise<AdminSkillSupportRequestView | null>;
}) {
  const [status, setStatus] = useState<AdminSkillSupportRequestStatus>(request.status);
  const [note, setNote] = useState(request.adminNote ?? '');
  const [ids, setIds] = useState(request.resolvedCanonicalItemIds ?? []);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [conflictRequest, setConflictRequest] = useState<AdminSkillSupportRequestView | null>(null);
  const [conflictPending, setConflictPending] = useState(false);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(request.updatedAt);
  const [commandId, setCommandId] = useState(() => generateCommandId());
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    setExpectedUpdatedAt(request.updatedAt);
  }, [request.updatedAt]);

  useEffect(() => () => controller.current?.abort(), []);

  const visibleItems = items.filter(
    (item) =>
      !query ||
      `${item.title} ${item.id}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const hasAvailableResolution = hasValidResolvedItemSelection(ids, items);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    controller.current = new AbortController();
    const input = buildSkillSupportTriageInput(
      { ...request, updatedAt: expectedUpdatedAt },
      status,
      note,
      ids,
      commandId,
    );
    const result = await personalApi<AdminSkillSupportRequestView>(
      `/api/admin/skill-support-requests/${encodeURIComponent(request.id)}`,
      { method: 'PATCH', body: JSON.stringify(input), signal: controller.current.signal },
      actorId,
    );
    if (controller.current.signal.aborted) return;
    setBusy(false);
    if (!result.success || !result.data) {
      if (result.code === 409) {
        setConflictPending(true);
        const latest = await onConflict(request.id);
        if (latest) setConflictRequest(latest);
        setError(
          latest
            ? 'Yêu cầu đã thay đổi ở nơi khác. Đối chiếu bên dưới trước khi lưu lại.'
            : `${result.message} Không tải được bản mới nhất.`,
        );
      } else {
        setError(result.message);
      }
      return;
    }
    setConflictPending(false);
    setConflictRequest(null);
    setExpectedUpdatedAt(result.data.updatedAt);
    setCommandId(generateCommandId());
    onSaved(result.data);
    setSaved(true);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs">
        <p>
          <strong>Ngày tạo:</strong> {new Date(request.createdAt).toLocaleString('vi-VN')}
        </p>
        <p>
          <strong>Cập nhật cuối:</strong> {new Date(request.updatedAt).toLocaleString('vi-VN')}
        </p>
        {request.source && (
          <p>
            <strong>Nguồn gửi:</strong> {SOURCE_LABELS[request.source] ?? request.source}
          </p>
        )}
        {request.context && (
          <div className="space-y-0.5 text-muted-foreground">
            {request.context.roadmapTitle && (
              <p>
                <strong className="text-foreground">Roadmap liên quan:</strong> {request.context.roadmapTitle}
              </p>
            )}
            {request.context.planId && (
              <p>
                <strong className="text-foreground">My Roadmap ID:</strong>{' '}
                <code className="font-mono text-[11px]">{request.context.planId}</code>
              </p>
            )}
            {request.context.placementId && (
              <p>
                <strong className="text-foreground">Placement ID:</strong>{' '}
                <code className="font-mono text-[11px]">{request.context.placementId}</code>
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href={`/admin/roadmaps?q=${encodeURIComponent(request.label)}`}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            Kiểm tra kỹ năng trong Roadmap & Item
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        {ids.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {ids.map((itemId) => (
              <Link
                key={itemId}
                href={`/admin/roadmaps?q=${encodeURIComponent(itemId)}`}
                className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/5 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
              >
                {itemTitles.get(itemId) ?? itemId}
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="skill-triage-status" className="text-xs font-semibold">
          Trạng thái xử lý
        </Label>
        <Select
          id="skill-triage-status"
          disabled={busy}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as AdminSkillSupportRequestStatus);
            setCommandId(generateCommandId());
          }}
        >
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {status === 'RESOLVED' && (
        <fieldset className="flex flex-col gap-2.5 rounded-xl border border-border/70 p-3">
          <legend className="px-1 text-xs font-semibold">Liên kết Canonical Item công khai</legend>
          <Input
            id="skill-triage-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc ID Item..."
            className="h-9 text-xs"
          />
          {ids
            .filter((id) => !items.some((item) => item.id === id))
            .map((id) => (
              <div key={id} className="flex items-center justify-between gap-2 rounded-md bg-muted p-2 text-xs">
                <span>{id} · không còn công khai</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setIds((current) => current.filter((value) => value !== id));
                    setCommandId(generateCommandId());
                  }}
                >
                  Gỡ
                </Button>
              </div>
            ))}
          <div className="flex max-h-52 flex-col gap-2 overflow-y-auto pr-1">
            {visibleItems.map((item) => (
              <Checkbox
                key={item.id}
                label={item.title}
                checked={ids.includes(item.id)}
                disabled={busy}
                onChange={(event) => {
                  setIds((current) =>
                    event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id),
                  );
                  setCommandId(generateCommandId());
                }}
              />
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="skill-triage-note" className="text-xs font-semibold">
          Ghi chú nội bộ
        </Label>
        <Textarea
          id="skill-triage-note"
          value={note}
          maxLength={500}
          disabled={busy}
          onChange={(event) => {
            setNote(event.target.value);
            setCommandId(generateCommandId());
          }}
          placeholder="Ghi chú rà soát cho đội nội dung..."
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          Đã lưu xử lý.
        </p>
      )}

      {conflictPending && conflictRequest && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs">
          <p>
            <strong>Bản mới nhất:</strong> {STATUS_LABELS[conflictRequest.status]} ·{' '}
            {conflictRequest.adminNote || 'Không có ghi chú'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setStatus(conflictRequest.status);
                setNote(conflictRequest.adminNote ?? '');
                setIds(conflictRequest.resolvedCanonicalItemIds ?? []);
                setExpectedUpdatedAt(conflictRequest.updatedAt);
                setCommandId(generateCommandId());
                setConflictRequest(null);
                setConflictPending(false);
                setError('');
              }}
            >
              Dùng bản mới nhất
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setExpectedUpdatedAt(conflictRequest.updatedAt);
                setCommandId(generateCommandId());
                setConflictRequest(null);
                setConflictPending(false);
                setError('');
              }}
            >
              Giữ thay đổi của tôi
            </Button>
          </div>
        </div>
      )}

      <Button
        type="submit"
        loading={busy}
        disabled={busy || conflictPending || (status === 'RESOLVED' && !hasAvailableResolution)}
      >
        Lưu xử lý
      </Button>
    </form>
  );
}
