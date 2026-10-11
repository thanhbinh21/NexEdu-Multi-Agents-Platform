import Link from 'next/link';
import type { PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';

export function PersonalContinue({ view }: { view: PersonalRoadmapView }) {
  if (view.status !== 'ACTIVE') return null;
  const placementId = personalRoadmapNextPlacement(view.document, view.progress, view.resolutions);
  const placement = placementId ? view.document.placements.find((item) => item.id === placementId) : null;
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4" aria-label="Tiếp tục lộ trình">
    <div><h2 className="font-semibold">Tiếp tục lộ trình</h2><p className="text-sm text-muted-foreground">{view.summary.percent === null ? 'Chọn nhánh hoặc thêm mục học để bắt đầu.' : `Đã hoàn thành ${view.summary.percent}% phần bắt buộc theo tự báo cáo.`}</p></div>
    {placement ? <Button asChild><Link prefetch={false} href={`/my-roadmaps/${view.id}/items/${encodeURIComponent(placement.id)}`}>Mở mục tiếp theo</Link></Button> : <Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${view.id}#personal-item-picker`}>Thêm hoặc chọn mục học</Link></Button>}
  </section>;
}
