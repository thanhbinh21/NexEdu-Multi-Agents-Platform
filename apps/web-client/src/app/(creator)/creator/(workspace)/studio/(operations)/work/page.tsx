'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ClipboardList, RefreshCw } from 'lucide-react';
import { useCreatorWork } from '@/components/creator-content/creator-work-provider';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { creatorWorkLabels, type CreatorWorkGroup } from '@/lib/creator/work-inbox';
import { formatDateTimeVi } from '@/lib/format';

export default function CreatorWorkPage() {
  const { data, loading, error, refresh } = useCreatorWork();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<CreatorWorkGroup | 'all' | 'high'>('all');
  const failed = data?.sources.filter(source => !source.ok) ?? [];
  const partial = failed.length > 0 || data?.sources.some(source => source.truncated);
  const total = data?.sources.filter(source => source.ok).reduce((sum, source) => sum + source.total, 0) ?? 0;
  const items = data?.items ?? [];
  const groupCount = (value: CreatorWorkGroup) => {
    const sources = data?.sources.filter(source => source.group === value) ?? [];
    if (!sources.length || sources.every(source => !source.ok)) return '—';
    const count = sources.filter(source => source.ok).reduce((sum, source) => sum + source.total, 0);
    return `${count}${sources.some(source => !source.ok || source.truncated) ? '+' : ''}`;
  };
  const visible = items.filter(item => (group === 'all' || group === 'high' && item.priority === 'HIGH' || item.group === group) && `${item.title} ${item.detail} ${item.state}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
  return <div className="flex min-w-0 flex-col gap-5 pb-4">
    <PageHeader title="Việc cần xử lý" variant="workspace" description="Theo dõi câu hỏi, góp ý và bài nộp đang chờ bạn xử lý." actions={<Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading}><RefreshCw className="size-4" aria-hidden="true" />Tải lại hàng đợi</Button>} />
    {data && <p className="text-xs text-muted-foreground">Cập nhật {formatDateTimeVi(data.capturedAt)} · tự làm mới khi quay lại trang</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <MetricCard loading={loading} label="Tổng công việc" value={data?.sources.some(source => source.ok) ? `${total}${partial ? '+' : ''}` : '—'} hint={partial ? 'Chưa gồm đầy đủ nguồn chưa tải được' : 'Công việc thực tế đang chờ xử lý'} icon={<ClipboardList className="size-4" />} />
      <MetricCard loading={loading} label="Ưu tiên cao đã nạp" value={data ? items.filter(item => item.priority === 'HIGH').length : '—'} hint="Câu hỏi học viên và yêu cầu từ Admin" icon={<AlertTriangle className="size-4" />} tone="warning" />
      <MetricCard loading={loading} label="Nguồn dữ liệu sẵn sàng" value={data ? `${data.sources.filter(source => source.ok).length}/${data.sources.length}` : '—'} hint="Giữ lại công việc từ các nguồn còn khả dụng" icon={<CheckCircle2 className="size-4" />} />
    </div>
    {(error || partial) && <div role="alert" className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">{error ? 'Chưa cập nhật được công việc. Hãy thử lại.' : `Chưa có đầy đủ dữ liệu${failed.length ? `: ${failed.map(source => source.label).join(', ')}` : ''}. Số lượng hiện tại có thể chưa đầy đủ.`}</div>}
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-white/80 p-4">
      <Input aria-label="Tìm công việc" placeholder="Tìm công việc, học viên hoặc nội dung" value={query} onChange={event => setQuery(event.target.value)} />
      <div role="group" aria-label="Nhóm công việc" className="flex flex-wrap gap-2">{(['all', 'high', 'qa', 'paths', 'content', 'practice'] as const).map(value => <Button key={value} type="button" size="sm" variant={value === group ? 'default' : 'outline'} aria-pressed={value === group} onClick={() => setGroup(value)}>{value === 'all' ? 'Tất cả' : value === 'high' ? 'Ưu tiên cao' : `${creatorWorkLabels[value]} (${groupCount(value)})`}</Button>)}</div>
    </div>
    {loading && !data ? <div role="status" aria-label="Đang tải công việc" className="flex flex-col gap-3">{[0, 1, 2].map(key => <Skeleton key={key} className="h-20" />)}</div> : !visible.length ? <EmptyState icon={ClipboardList} title={error ? 'Chưa tải được công việc' : query || group !== 'all' ? 'Không có công việc phù hợp' : partial ? 'Chưa có công việc trong các nguồn đã tải' : 'Không có công việc tồn đọng'} description={partial || error ? 'Hãy tải lại để kiểm tra các nguồn chưa khả dụng.' : 'Công việc mới sẽ tự xuất hiện khi cần bạn xử lý.'} /> : <div className="max-w-full overflow-x-auto rounded-2xl border border-border/60 bg-white/80">
      <table aria-label="Danh sách việc cần xử lý" className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-border/60 bg-muted/30 text-xs text-muted-foreground"><tr>{['Công việc', 'Nhóm', 'Mức độ', 'Trạng thái', 'Phát sinh', 'Thao tác'].map(label => <th key={label} scope="col" className={`p-4 font-medium ${label === 'Thao tác' ? 'text-right' : ''}`}>{label}</th>)}</tr></thead><tbody className="divide-y divide-border/60">{visible.map(item => <tr key={item.id} className="align-top hover:bg-muted/20"><td className="max-w-80 p-4"><p className="break-words font-medium">{item.title}</p><p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{item.detail}</p></td><td className="p-4">{creatorWorkLabels[item.group]}</td><td className="p-4"><Badge variant={item.priority === 'HIGH' ? 'warning' : 'secondary'}>{item.priority === 'HIGH' ? 'Cao' : 'Thông thường'}</Badge></td><td className="p-4">{item.state}</td><td className="whitespace-nowrap p-4 text-xs text-muted-foreground">{formatDateTimeVi(item.createdAt)}</td><td className="p-4 text-right"><Button asChild variant="outline" size="sm"><Link href={item.href}>Xử lý<ArrowUpRight className="size-4" aria-hidden="true" /></Link></Button></td></tr>)}</tbody></table>
    </div>}
    {data && <p className="text-xs text-muted-foreground">Đang hiển thị {items.length} công việc chi tiết. Q&A nạp tối đa 50 câu hỏi lâu nhất; mở hàng đợi tương ứng để xem đầy đủ.</p>}
  </div>;
}
