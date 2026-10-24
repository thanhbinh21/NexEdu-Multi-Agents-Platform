import Link from 'next/link';
import { ArrowRight, BookOpen, LockKeyhole } from 'lucide-react';
import { getPublicPrerequisiteUnits, resolvePublicLearningBridge, type LearningBridgeUnit } from '@/lib/learning/learning-resource-bridge';
import { normalizeReturnIntent } from '@/lib/return-intent';

function unitHref(unitId: string, returnTo: string) {
  return `/learn/unit/${encodeURIComponent(unitId)}?returnTo=${encodeURIComponent(returnTo)}`;
}

export function MappedLearningBridge({
  units,
  targetUnitIds = [],
  targetConceptKeys = [],
  returnTo,
  resourceLabel,
}: {
  units: LearningBridgeUnit[];
  targetUnitIds?: string[];
  targetConceptKeys?: string[];
  returnTo: string;
  resourceLabel: string;
}) {
  if (targetUnitIds.length === 0 && targetConceptKeys.length === 0) return null;

  const safeReturnTo = normalizeReturnIntent(returnTo) ?? '/learning-packs';
  const { available, gated, allAvailable } = resolvePublicLearningBridge(units, { unitIds: targetUnitIds, conceptKeys: targetConceptKeys });

  return (
    <section className="space-y-4 rounded-2xl border border-primary/25 bg-primary/[0.04] p-5" aria-labelledby="mapped-learning-bridge-title">
      <div>
        <h2 id="mapped-learning-bridge-title" className="flex items-center gap-2 text-base font-bold text-primary">
          <BookOpen className="size-4" aria-hidden="true" />
          Học tiếp từ {resourceLabel}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Chỉ hiện Unit được nối bằng ID hoặc concept key chính xác và mở công khai. Nội dung đang đọc không tự ghi tiến độ hay mastery.</p>
      </div>

      {available.length > 0 ? (
        <ol className="grid gap-3 md:grid-cols-2">
          {available.slice(0, 4).map((unit) => {
            const prerequisites = getPublicPrerequisiteUnits(unit, allAvailable);
            const unresolvedPrerequisites = (unit.prerequisiteKeys ?? []).filter((key) => !prerequisites.some((prerequisite) => prerequisite.key === key));
            return (
              <li key={unit.id} className="min-w-0 rounded-xl border border-primary/15 bg-white/80 p-4">
                <p className="text-xs font-semibold text-muted-foreground">{unit.packTitle}</p>
                <h3 className="mt-1 break-words text-sm font-bold text-slate-900">{unit.title}</h3>
                {prerequisites.length > 0 ? (
                  <div className="mt-3 space-y-1 text-sm">
                    <p className="text-xs font-semibold text-slate-600">Học trước</p>
                    {prerequisites.map((prerequisite) => (
                      <Link key={prerequisite.id} className="flex items-center gap-1.5 text-primary hover:underline" href={unitHref(prerequisite.id, safeReturnTo)}>
                        <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />{prerequisite.title}
                      </Link>
                    ))}
                  </div>
                ) : null}
                {unresolvedPrerequisites.length > 0 ? <p className="mt-2 text-xs text-amber-800">Một số kiến thức tiên quyết chưa có Unit công khai khả dụng: {unresolvedPrerequisites.join(', ')}.</p> : null}
                <Link className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline" href={unitHref(unit.id, safeReturnTo)}>
                  Mở Unit để học và tự kiểm chứng <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-sm text-slate-700">
          <p>{gated.length > 0 ? 'Mapping hiện có dẫn tới nội dung cần ghi danh Course; trang này không mở quyền truy cập.' : 'Chưa có Unit công khai nào được nối chính xác với tài nguyên này.'}</p>
          <Link className="mt-2 inline-flex font-semibold text-primary hover:underline" href="/learning-packs">Xem các gói kiến thức công khai</Link>
        </div>
      )}

      {gated.length > 0 && available.length > 0 ? (
        <p className="flex items-start gap-2 text-xs leading-5 text-slate-600"><LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{gated.length} Unit liên quan thuộc Course và vẫn cần ghi danh. Các Unit công khai phía trên là lựa chọn có thể mở ngay.</p>
      ) : null}
      <p className="text-xs leading-5 text-slate-600">Hãy thử các dấu hiệu kiểm chứng trong Unit. Đọc thảo luận hoặc Unit không tự ghi mastery; dashboard chọn bước tiếp theo theo mục tiêu và evidence đã xác nhận.</p>
    </section>
  );
}
