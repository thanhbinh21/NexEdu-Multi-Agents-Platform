import Link from 'next/link';
import type { PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';

export function PersonalContinue({ view, onCustomize }: { view: PersonalRoadmapView; onCustomize?: () => void }) {
  if (view.status !== 'ACTIVE') return null;
  const placementId = personalRoadmapNextPlacement(view.document, view.progress, view.resolutions);
  const placement = placementId ? view.document.placements.find((item) => item.id === placementId) : null;
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4" aria-label="Tiếp tục lộ trình">
    <div><h2 className="font-semibold">Tiếp tục lộ trình</h2><p className="text-sm text-muted-foreground">{view.summary.percent === null ? view.summary.unresolvedRequiredChoices.length ? 'Chọn nhánh để xác định tiến độ phần bắt buộc.' : 'Chưa có phần bắt buộc để tính tiến độ.' : `Đã hoàn thành ${view.summary.percent}% phần bắt buộc theo tự báo cáo.`}</p><p className="mt-1 text-xs text-muted-foreground">{view.summary.requiredCompleted + view.summary.recommendedCompleted + view.summary.optionalCompleted} / {view.summary.requiredTotal + view.summary.recommendedTotal + view.summary.optionalTotal} mục đã hoàn thành trên tuyến đã chọn.</p></div>
    {placement ? <Button asChild><Link prefetch={false} href={`/my-roadmaps/${view.id}/items/${encodeURIComponent(placement.id)}`}>Tiếp tục học</Link></Button> : view.document.placements.length === 0 && onCustomize ? <Button type="button" variant="outline" onClick={onCustomize}>Thêm mục học</Button> : <p className="text-sm text-muted-foreground">{view.summary.unresolvedRequiredChoices.length ? 'Chọn tuyến học bên dưới.' : 'Chọn mục trong bản đồ để đọc hoặc ôn lại.'}</p>}
  </section>;
}
