'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminSkillSupportRequestPage, AdminSkillSupportRequestView, SkillSupportRequestStatus } from '@lms/types';
import { AdminPageHeader } from './AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { personalApi } from '@/components/roadmap/personal/personal-client';
import { buildAdminSupportRequestQuery, buildSkillSupportTriageInput, hasValidResolvedItemSelection } from './admin-skill-support-requests-utils';

const STATUS_LABELS: Record<SkillSupportRequestStatus, string> = { OPEN: 'Đang chờ', RESOLVED: 'Đã có nội dung', CLOSED: 'Đã đóng' };
type CatalogItem = { id: string; title: string };

export function AdminSkillSupportRequests({ actorId, items }: { actorId: string; items: CatalogItem[] }) {
  const [resultPage, setResultPage] = useState<AdminSkillSupportRequestPage | null>(null);
  const [filter, setFilter] = useState<SkillSupportRequestStatus | ''>('OPEN');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<AdminSkillSupportRequestView | null>(null);
  const [savedMessage, setSavedMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void personalApi<AdminSkillSupportRequestPage>(`/api/admin/skill-support-requests${buildAdminSupportRequestQuery({ status: filter, search: appliedSearch, page: pageNumber })}`, { signal: controller.signal }, actorId).then((result) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (!result.success || !result.data) { setError(result.message); return; }
      const lastPage = Math.max(1, Math.ceil(result.data.total / result.data.pageSize));
      if (pageNumber > lastPage) { setPageNumber(lastPage); return; }
      setResultPage(result.data); setError('');
    });
    return () => controller.abort();
  }, [actorId, filter, appliedSearch, pageNumber, retry]);
  const requests = resultPage?.entries ?? [];
  async function reloadConflictRequest(id: string) {
    const query = buildAdminSupportRequestQuery({ status: '', search: id, page: 1, pageSize: 1 });
    const latest = await personalApi<AdminSkillSupportRequestPage>(`/api/admin/skill-support-requests${query}`, undefined, actorId);
    if (!latest.success || !latest.data) return null;
    const request = latest.data.entries.find(entry => entry.id === id) ?? null;
    if (request) {
      setSelectedRequest(request);
      setResultPage(current => current ? { ...current, entries: current.entries.map(entry => entry.id === id ? request : entry) } : current);
    }
    return request;
  }
  function clearSelection() { setSelectedId(null); setSelectedRequest(null); setSavedMessage(''); }
  return <div className="flex flex-col gap-6">
    <AdminPageHeader title="Yêu cầu bổ sung kỹ năng" description="Xem xét nhu cầu từ Learner. Không có CV/JD đính kèm; trạng thái xử lý không phải cam kết thời hạn hay thao tác xuất bản." />
    <div className="flex flex-wrap items-center gap-3">
      <Label htmlFor="skill-request-filter">Trạng thái yêu cầu</Label>
      <SoftSelect
        id="skill-request-filter"
        size="sm"
        className="w-auto min-w-44"
        value={filter}
        onValueChange={value => { setFilter(value as SkillSupportRequestStatus | ''); setPageNumber(1); setLoading(true); clearSelection(); }}
        options={[{ value: '', label: 'Tất cả' }, ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))]}
      />
      <form className="flex flex-1 flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); setAppliedSearch(search.trim()); setPageNumber(1); setLoading(true); clearSelection(); }}>
        <Label htmlFor="skill-request-search" className="sr-only">Tìm yêu cầu</Label>
        <Input id="skill-request-search" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} placeholder="Tìm tên kỹ năng, Learner hoặc mã yêu cầu" className="max-w-md" />
        <Button type="submit" variant="outline">Tìm kiếm</Button>
      </form>
      <Button variant="outline" onClick={() => { setLoading(true); setRetry(value => value + 1); }}>Tải lại</Button>
    </div>
    {savedMessage && <p role="status" className="text-sm text-foreground">{savedMessage}</p>}
    {loading ? <LoadingState title="Đang tải yêu cầu" /> : error ? <ErrorState description={error} onRetry={() => { setLoading(true); setRetry(value => value + 1); }} /> : !requests.length ? <EmptyState title="Chưa có yêu cầu" description="Các yêu cầu có trạng thái đã chọn sẽ xuất hiện tại đây." /> : <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-3">
      <ul aria-label="Yêu cầu kỹ năng" className="divide-y divide-border rounded-xl border border-border bg-card">
        {requests.map(request => <li key={request.id} className="p-4">
          <Button variant={selectedId === request.id ? 'secondary' : 'ghost'} className="h-auto max-w-full justify-start whitespace-normal text-left" onClick={() => { setSelectedId(request.id); setSelectedRequest(request); setSavedMessage(''); }}>{request.label}</Button>
          <p className="mt-2 text-sm text-muted-foreground">{STATUS_LABELS[request.status]} · {new Date(request.createdAt).toLocaleDateString('vi-VN')}</p>
        </li>)}
      </ul>
      {resultPage && <div className="flex items-center justify-between gap-3 text-sm" aria-label="Phân trang yêu cầu">
        <span>{resultPage.total} yêu cầu · Trang {resultPage.page} / {Math.max(1, Math.ceil(resultPage.total / resultPage.pageSize))}</span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={loading || pageNumber <= 1} onClick={() => { setPageNumber(value => value - 1); setLoading(true); clearSelection(); }}>Trang trước</Button>
          <Button type="button" variant="outline" disabled={loading || pageNumber >= Math.ceil(resultPage.total / resultPage.pageSize)} onClick={() => { setPageNumber(value => value + 1); setLoading(true); clearSelection(); }}>Trang sau</Button>
        </div>
      </div>}
      </div>
      {selectedRequest ? <TriageForm key={selectedRequest.id} request={selectedRequest} items={items} actorId={actorId} onSaved={updated => {
        setSelectedRequest(updated);
        setSavedMessage('Đã lưu xử lý.');
        setLoading(true);
        setRetry(value => value + 1);
      }} onConflict={reloadConflictRequest} /> : <p className="text-sm text-muted-foreground">Chọn một yêu cầu để xem và xử lý.</p>}
    </div>}
  </div>;
}

function TriageForm({ request, items, actorId, onSaved, onConflict }: { request: AdminSkillSupportRequestView; items: CatalogItem[]; actorId: string; onSaved: (request: AdminSkillSupportRequestView) => void; onConflict: (id: string) => Promise<AdminSkillSupportRequestView | null> }) {
  const [status, setStatus] = useState(request.status);
  const [note, setNote] = useState(request.adminNote ?? '');
  const [ids, setIds] = useState(request.resolvedCanonicalItemIds ?? []);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [conflictRequest, setConflictRequest] = useState<AdminSkillSupportRequestView | null>(null);
  const [conflictPending, setConflictPending] = useState(false);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(request.updatedAt);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const visibleItems = items.filter(item => !query || `${item.title} ${item.id}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const hasAvailableResolution = hasValidResolvedItemSelection(ids, items);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setSaved(false);
    controller.current = new AbortController();
    const input = buildSkillSupportTriageInput({ ...request, updatedAt: expectedUpdatedAt }, status, note, ids);
    const result = await personalApi<AdminSkillSupportRequestView>(`/api/admin/skill-support-requests/${encodeURIComponent(request.id)}`, { method: 'PATCH', body: JSON.stringify(input), signal: controller.current.signal }, actorId);
    if (controller.current.signal.aborted) return;
    setBusy(false);
    if (!result.success || !result.data) {
      if (result.code === 409) {
        setConflictPending(true);
        const latest = await onConflict(request.id);
        if (latest) setConflictRequest(latest);
        setError(latest ? 'Yêu cầu đã thay đổi ở nơi khác. So sánh bên dưới rồi chọn dùng bản mới hoặc thử lại thay đổi của bạn.' : `${result.message} Không tải được bản mới nhất.`);
      } else setError(result.message);
      return;
    }
    setConflictPending(false);
    setConflictRequest(null);
    onSaved(result.data); setSaved(true);
  }
  return <Card>
    <CardHeader><CardTitle>{request.label}</CardTitle><CardDescription>Người gửi: <span className="break-all">{request.ownerId}</span>. Ghi chú chỉ hiển thị cho Admin.</CardDescription></CardHeader>
    <CardContent><form onSubmit={save} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2"><Label htmlFor="skill-triage-status">Trạng thái xử lý</Label><Select id="skill-triage-status" disabled={busy} value={status} onChange={event => setStatus(event.target.value as SkillSupportRequestStatus)} className="rounded-lg border border-input bg-background p-2 text-sm">{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></div>
      {status === 'RESOLVED' && <fieldset className="flex flex-col gap-3"><legend className="mb-2 text-sm font-medium">Kiến thức công khai liên quan</legend><Label htmlFor="skill-triage-search">Tìm Item</Label><Input id="skill-triage-search" value={query} onChange={event => setQuery(event.target.value)} />
        {ids.filter(id => !items.some(item => item.id === id)).map(id => <div key={id} className="flex items-center justify-between gap-2 rounded-md bg-muted p-2 text-xs"><span>{id} · không còn công khai</span><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setIds(current => current.filter(value => value !== id))}>Gỡ Item không còn công khai</Button></div>)}
        <div className="flex max-h-64 flex-col gap-3 overflow-y-auto">{visibleItems.map(item => <Checkbox key={item.id} label={item.title} checked={ids.includes(item.id)} disabled={busy} onChange={event => setIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} />)}{!visibleItems.length && <p className="text-sm text-muted-foreground">Không có Item công khai phù hợp. Chưa thể liên kết nội dung.</p>}</div>
        <p className="text-xs text-muted-foreground">Learner tự chọn thay node. Thao tác này không sửa lộ trình hoặc nội dung chuẩn.</p>
      </fieldset>}
      <div className="flex flex-col gap-2"><Label htmlFor="skill-triage-note">Ghi chú nội bộ</Label><Textarea id="skill-triage-note" value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{saved && <p role="status" className="text-sm">Đã lưu xử lý.</p>}
      {conflictPending && <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm" role="group" aria-label="Đối chiếu xung đột">
        {conflictRequest ? <>
          <p><strong>Bản mới nhất:</strong> {STATUS_LABELS[conflictRequest.status]} · cập nhật {new Date(conflictRequest.updatedAt).toLocaleString('vi-VN')} · Item {conflictRequest.resolvedCanonicalItemIds?.join(', ') || 'chưa liên kết'} · ghi chú: {conflictRequest.adminNote || 'chưa có'}.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => {
              setStatus(conflictRequest.status); setNote(conflictRequest.adminNote ?? ''); setIds(conflictRequest.resolvedCanonicalItemIds ?? []);
              setExpectedUpdatedAt(conflictRequest.updatedAt); setConflictRequest(null); setConflictPending(false); setError('');
            }}>Dùng bản mới nhất</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => {
              setExpectedUpdatedAt(conflictRequest.updatedAt); setConflictRequest(null); setConflictPending(false); setError('');
            }}>Thử lại thay đổi của tôi</Button>
          </div>
        </> : <>
          <p>Không tải được bản mới nhất. Thay đổi của bạn vẫn được giữ và chưa thể lưu cho đến khi tải được bản hiện tại.</p>
          <Button type="button" variant="outline" disabled={busy} onClick={async () => {
            setBusy(true);
            const latest = await onConflict(request.id);
            setBusy(false);
            if (latest) { setConflictRequest(latest); setError('So sánh bản mới nhất rồi chọn cách tiếp tục.'); }
            else setError('Không tải được bản mới nhất. Hãy thử tải lại.');
          }}>Tải bản mới nhất</Button>
        </>}
      </div>}
      {status === 'RESOLVED' && !hasAvailableResolution && <p role="alert" className="text-sm text-destructive">Chọn ít nhất một Item công khai hiện tại và gỡ mọi Item không còn công khai trước khi lưu.</p>}
      <Button type="submit" loading={busy} disabled={busy || conflictPending || status === 'RESOLVED' && !hasAvailableResolution}>Lưu xử lý</Button>
    </form></CardContent>
  </Card>;
}
