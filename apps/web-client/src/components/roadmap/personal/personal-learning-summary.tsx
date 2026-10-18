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
    return ref?.kind === 'PRIVATE' ? document.privateItems.find(item => item.id === ref.privateItemId)?.title ?? placement?.context ?? id
      : items.find(item => item.id === (ref?.kind === 'CANONICAL' ? ref.itemId : id))?.title
        ?? document.choiceSets.find(choice => choice.id === id)?.title ?? placement?.context ?? id;
  };
  return <details className="rounded-xl border border-warning/30 bg-warning/5 p-3">
    <summary className="cursor-pointer rounded-lg py-1 text-sm font-medium">{warnings.length} lưu ý về nền tảng và nội dung</summary>
    <ul className="mt-2 space-y-2 text-sm">{warnings.map((warning, index) => <li key={`${warning.reason}:${index}`}>
      {warning.placementId ? `${label(warning.placementId)}: ` : ''}{warningLabels[warning.reason]}{warning.relatedId ? ` · ${label(warning.relatedId)}` : ''}.
    </li>)}</ul>
    <p className="mt-2 text-xs text-muted-foreground">Cảnh báo không chặn thứ tự học bạn chọn. Kiểm tra lại quan hệ khi thay chủ đề.</p>
  </details>;
}

export function PersonalStageProgress({ view }: { view: PersonalRoadmapView }) {
  const unsupported = new Set(view.document.privateItems.filter(item => item.purpose === 'UNSUPPORTED_SKILL').map(item => item.id));
  const selected = personalSelectedPlacements(view).filter(p => p.ref.kind !== 'PRIVATE' || !unsupported.has(p.ref.privateItemId));
  if (!selected.length) return null;
  return <details className="rounded-xl border border-border bg-card/70 p-4">
    <summary className="cursor-pointer font-medium">Tiến độ từng giai đoạn</summary>
    <p className="mt-2 text-xs text-muted-foreground">Tiến độ tự báo cáo trên tuyến đã chọn. Bỏ qua và ôn tập không tự tính hoàn thành; kỹ năng chưa hỗ trợ không tính vào tổng.</p>
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">{orderedRoadmapGroups(view.document.groups).map(group => {
      const placements = selected.filter(p => p.groupId === group.id);
      const completed = placements.filter(p => view.progress.statuses?.[p.id] === 'COMPLETED').length;
      return <li key={group.id} className="flex flex-wrap justify-between gap-2 text-sm"><span>{group.title}</span><span className="tabular-nums text-muted-foreground">{`${completed}/${placements.length} mục đã học`}</span></li>;
    })}</ul>
  </details>;
}
