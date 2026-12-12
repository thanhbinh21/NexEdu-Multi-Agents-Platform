import { AlertTriangle, ChevronDown, Layers } from 'lucide-react';
import type { PersonalRoadmapDocument, PersonalRoadmapView, PersonalRoadmapWarning, RoadmapItem } from '@lms/types';
import { orderedRoadmapGroups } from '@lms/types';
import { personalSelectedPlacements } from './personal-learning';

const warningLabels: Record<PersonalRoadmapWarning['reason'], string> = {
  MISSING_PREREQUISITE: 'Thiếu nền tảng trong lộ trình',
  INACTIVE_PREREQUISITE: 'Nền tảng thuộc tuyến chưa chọn',
  ITEM_UNAVAILABLE: 'Nội dung hiện không khả dụng',
  CURSOR_UNAVAILABLE: 'Nội dung tại vị trí đã lưu hiện không khả dụng',
  ITEM_UNVERIFIED: 'Chưa xác minh được nội dung',
  UNRESOLVED_REQUIRED_CHOICE: 'Chưa chọn tuyến học bắt buộc',
  RELATION_REVERSES_ORDER: 'Thứ tự hiện tại ngược với quan hệ gợi ý',
};

export function PersonalRoadmapWarnings({ document, warnings, items }: {
  document: PersonalRoadmapDocument; warnings: PersonalRoadmapWarning[]; items: Pick<RoadmapItem, 'id' | 'title'>[];
}) {
  if (!warnings.length) return null;
  const label = (id: string) => {
    const placement = document.placements.find(p => p.id === id);
    const ref = placement?.ref;
    return ref?.kind === 'PRIVATE' ? document.privateItems.find(item => item.id === ref.privateItemId)?.title ?? placement?.context ?? 'Mục học'
      : items.find(item => item.id === (ref?.kind === 'CANONICAL' ? ref.itemId : id))?.title
        ?? document.choiceSets.find(choice => choice.id === id)?.title ?? placement?.context ?? 'Mục học';
  };
  return (
    <details className="group rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 shadow-2xs backdrop-blur-xs transition-all duration-200 open:bg-amber-50/90">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-lg">
        <span className="flex items-center gap-2">
          <AlertTriangle className="size-4.5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>{warnings.length} lưu ý về nền tảng và nội dung</span>
        </span>
        <ChevronDown className="size-4 text-amber-700 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-3.5 space-y-2.5 border-t border-amber-200/70 pt-3">
        <ul className="space-y-2 text-sm text-amber-950">
          {warnings.map((warning, index) => (
            <li key={`${warning.reason}:${index}`} className="flex items-start gap-2 rounded-xl bg-amber-100/60 px-3 py-2 text-xs sm:text-sm">
              <span className="mt-1 size-1.5 shrink-0 rounded-full bg-amber-600" />
              <span>
                {warning.placementId ? <strong className="font-semibold">{label(warning.placementId)}: </strong> : ''}
                {warningLabels[warning.reason] ?? 'Cần kiểm tra nội dung'}
                {warning.relatedId ? ` · ${label(warning.relatedId)}` : ''}.
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-amber-800/80">Cảnh báo không chặn thứ tự học bạn chọn. Kiểm tra lại quan hệ khi thay chủ đề.</p>
      </div>
    </details>
  );
}

export function PersonalStageProgress({ view }: { view: PersonalRoadmapView }) {
  const unsupported = new Set(view.document.privateItems.filter(item => item.purpose === 'UNSUPPORTED_SKILL').map(item => item.id));
  const selected = personalSelectedPlacements(view).filter(p => p.ref.kind !== 'PRIVATE' || !unsupported.has(p.ref.privateItemId));
  if (!selected.length) return null;
  return (
    <details className="group rounded-2xl border border-border/80 bg-card/80 p-4 shadow-2xs backdrop-blur-xs transition-all duration-200">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg">
        <span className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Layers className="size-4" aria-hidden="true" />
          </span>
          <span>Tiến độ từng giai đoạn</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-3.5 border-t border-border/60 pt-3">
        <p className="text-xs text-muted-foreground">Tiến độ tự báo cáo trên tuyến đã chọn. Bỏ qua và ôn tập không tự tính hoàn thành; mục chưa có nội dung học không tính vào tổng.</p>
        <ul className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          {orderedRoadmapGroups(view.document.groups).map((group, groupIdx) => {
            const placements = selected.filter(p => p.groupId === group.id);
            const completed = placements.filter(p => view.progress.statuses?.[p.id] === 'COMPLETED').length;
            const stagePercent = placements.length ? Math.round((completed / placements.length) * 100) : 0;
            return (
              <li key={group.id} className="flex flex-col gap-1.5 rounded-xl border border-border/50 bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-semibold text-foreground truncate flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-muted-foreground">0{groupIdx + 1}</span>
                    <span className="truncate">{group.title}</span>
                  </span>
                  <span className="tabular-nums text-xs font-medium text-muted-foreground shrink-0">{`${completed}/${placements.length} mục đã học`}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/80">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${stagePercent === 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                    style={{ width: `${stagePercent}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
