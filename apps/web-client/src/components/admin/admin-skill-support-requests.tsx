'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminSkillSupportRequestView, SkillSupportRequestStatus, SkillSupportRequestTriageInput } from '@lms/types';
import { AdminPageHeader } from './AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { personalApi } from '@/components/roadmap/personal/personal-client';

const STATUS_LABELS: Record<SkillSupportRequestStatus, string> = { OPEN: 'Đang chờ', RESOLVED: 'Đã có nội dung', CLOSED: 'Đã đóng' };
type CatalogItem = { id: string; title: string };

export function AdminSkillSupportRequests({ actorId, items }: { actorId: string; items: CatalogItem[] }) {
  const [requests, setRequests] = useState<AdminSkillSupportRequestView[]>([]);
  const [filter, setFilter] = useState('OPEN');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void personalApi<AdminSkillSupportRequestView[]>(`/api/admin/skill-support-requests${filter ? `?status=${filter}` : ''}`, { signal: controller.signal }, actorId).then((result) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (!result.success || !result.data) { setError(result.message); return; }
      setRequests(result.data); setError('');
    });
    return () => controller.abort();
  }, [actorId, filter, retry]);
  const selected = requests.find(request => request.id === selectedId);
  return <div className="flex flex-col gap-6">
    <AdminPageHeader title="Yêu cầu bổ sung kỹ năng" description="Xem xét nhu cầu từ Learner. Không có CV/JD đính kèm; trạng thái xử lý không phải cam kết thời hạn hay thao tác xuất bản." />
    <div className="flex flex-wrap items-center gap-3">
      <Label htmlFor="skill-request-filter">Trạng thái yêu cầu</Label>
      <select id="skill-request-filter" value={filter} className="rounded-lg border border-input bg-background p-2 text-sm" onChange={event => { setFilter(event.target.value); setLoading(true); setSelectedId(null); }}>
        <option value="">Tất cả</option>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <Button variant="outline" onClick={() => { setLoading(true); setRetry(value => value + 1); }}>Tải lại</Button>
    </div>
    {loading ? <LoadingState title="Đang tải yêu cầu" /> : error ? <ErrorState description={error} onRetry={() => { setLoading(true); setRetry(value => value + 1); }} /> : !requests.length ? <EmptyState title="Chưa có yêu cầu" description="Các yêu cầu có trạng thái đã chọn sẽ xuất hiện tại đây." /> : <div className="grid items-start gap-6 lg:grid-cols-2">
      <ul aria-label="Yêu cầu kỹ năng" className="divide-y divide-border rounded-xl border border-border bg-card">
        {requests.map(request => <li key={request.id} className="p-4">
          <Button variant={selectedId === request.id ? 'secondary' : 'ghost'} className="h-auto max-w-full justify-start whitespace-normal text-left" onClick={() => setSelectedId(request.id)}>{request.label}</Button>
          <p className="mt-2 text-sm text-muted-foreground">{STATUS_LABELS[request.status]} · {new Date(request.createdAt).toLocaleDateString('vi-VN')}</p>
        </li>)}
      </ul>
      {selected ? <TriageForm key={selected.id} request={selected} items={items} actorId={actorId} onSaved={updated => setRequests(current => current.map(request => request.id === updated.id ? updated : request))} /> : <p className="text-sm text-muted-foreground">Chọn một yêu cầu để xem và xử lý.</p>}
    </div>}
  </div>;
}

function TriageForm({ request, items, actorId, onSaved }: { request: AdminSkillSupportRequestView; items: CatalogItem[]; actorId: string; onSaved: (request: AdminSkillSupportRequestView) => void }) {
  const [status, setStatus] = useState(request.status);
  const [note, setNote] = useState(request.adminNote ?? '');
  const [ids, setIds] = useState(request.resolvedCanonicalItemIds ?? []);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const visibleItems = items.filter(item => !query || `${item.title} ${item.id}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setSaved(false);
    controller.current = new AbortController();
    const input: SkillSupportRequestTriageInput = { status, note, ...(status === 'RESOLVED' ? { resolvedCanonicalItemIds: ids } : {}) };
    const result = await personalApi<AdminSkillSupportRequestView>(`/api/admin/skill-support-requests/${encodeURIComponent(request.id)}`, { method: 'PATCH', body: JSON.stringify(input), signal: controller.current.signal }, actorId);
    if (controller.current.signal.aborted) return;
    setBusy(false);
    if (!result.success || !result.data) { setError(result.message); return; }
    onSaved(result.data); setSaved(true);
  }
  return <Card>
    <CardHeader><CardTitle>{request.label}</CardTitle><CardDescription>Người gửi: <span className="break-all">{request.ownerId}</span>. Ghi chú chỉ hiển thị cho Admin.</CardDescription></CardHeader>
    <CardContent><form onSubmit={save} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2"><Label htmlFor="skill-triage-status">Trạng thái xử lý</Label><select id="skill-triage-status" disabled={busy} value={status} onChange={event => setStatus(event.target.value as SkillSupportRequestStatus)} className="rounded-lg border border-input bg-background p-2 text-sm">{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      {status === 'RESOLVED' && <fieldset className="flex flex-col gap-3"><legend className="mb-2 text-sm font-medium">Kiến thức công khai liên quan</legend><Label htmlFor="skill-triage-search">Tìm Item</Label><Input id="skill-triage-search" value={query} onChange={event => setQuery(event.target.value)} />
        <div className="flex max-h-64 flex-col gap-3 overflow-y-auto">{visibleItems.map(item => <Checkbox key={item.id} label={item.title} checked={ids.includes(item.id)} disabled={busy} onChange={event => setIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} />)}{!visibleItems.length && <p className="text-sm text-muted-foreground">Không có Item công khai phù hợp. Chưa thể liên kết nội dung.</p>}</div>
        <p className="text-xs text-muted-foreground">Learner tự chọn thay node. Thao tác này không sửa lộ trình hoặc nội dung chuẩn.</p>
      </fieldset>}
      <div className="flex flex-col gap-2"><Label htmlFor="skill-triage-note">Ghi chú nội bộ</Label><Textarea id="skill-triage-note" value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{saved && <p role="status" className="text-sm">Đã lưu xử lý.</p>}
      <Button type="submit" loading={busy}>Lưu xử lý</Button>
    </form></CardContent>
  </Card>;
}
