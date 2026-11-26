'use client';

import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileDown,
  Layers,
  MessageSquarePlus,
  Milestone,
  ShieldCheck,
} from 'lucide-react';
import type { ResearchCapabilityViewV1, ResearchViewV1 } from '@lms/types';
import { Button } from '@/components/ui/button';
import {
  CATALOG_STATUS_LABELS,
  COMPARISON_RATING_LABELS,
  FINDING_STATUS_LABELS,
  RESEARCH_MODE_LABELS,
  RESULT_STATUS_LABELS,
  SKILL_PRIORITY_LABELS,
  STACK_LAYER_LABELS,
  formatPublisherLabel,
} from './research-labels';

function formatCitationNumbers(evidenceIds: string[], indexMap: Map<string, number>): string {
  const nums = evidenceIds
    .map((id) => indexMap.get(id))
    .filter((n): n is number => typeof n === 'number');
  if (nums.length === 0) return '—';
  return nums.map((n) => `[${n}]`).join(', ');
}

export function buildBlueprintMarkdown(
  task: ResearchViewV1,
  capabilities?: ResearchCapabilityViewV1 | null,
): string {
  const res = task.result;
  if (!res) return `# ${task.goal}`;

  const sourceIndexMap = new Map<string, number>();
  res.sources.forEach((src, idx) => sourceIndexMap.set(src.evidenceId, idx + 1));

  const modeLabel = res.reportMeta?.researchMode
    ? RESEARCH_MODE_LABELS[res.reportMeta.researchMode]
    : task.inputSnapshot?.researchMode
      ? RESEARCH_MODE_LABELS[task.inputSnapshot.researchMode]
      : 'Nghiên cứu công nghệ';
  const statusLabel = RESULT_STATUS_LABELS[res.status];

  const lines: string[] = [
    `# Báo cáo ${modeLabel} — ${task.goal}`,
    '',
    `- **Trạng thái:** ${statusLabel} | **Cập nhật:** ${res.asOf}`,
  ];

  if (res.reportMeta?.customConstraintsApplied?.length) {
    const chips = res.reportMeta.customConstraintsApplied.map((c) => `${c.label}: ${c.value}`).join(' · ');
    lines.push(`- **Ràng buộc tùy chỉnh:** ${chips}`);
  }

  if (res.methodologySummary) {
    const adaptiveText = res.methodologySummary.adaptiveFollowUpUsed ? ' (có đối chiếu bổ sung)' : '';
    lines.push(
      `- **Phương pháp:** ${res.methodologySummary.approach} (${res.methodologySummary.sourceCount} nguồn xác minh${adaptiveText})`,
    );
  }

  lines.push('', '## Kết luận chính', res.summary);

  const bp = res.blueprint;
  if (bp) {
    lines.push('', '## Khung dự án & Ràng buộc', `- **Mục tiêu:** ${bp.projectFrame.appGoal}`);
    if (bp.projectFrame.functionalRequirements.length) {
      lines.push(`- **Chức năng chính:** ${bp.projectFrame.functionalRequirements.join('; ')}`);
    }
    if (bp.projectFrame.nonFunctionalPriorities.length) {
      lines.push(`- **Ưu tiên phi chức năng:** ${bp.projectFrame.nonFunctionalPriorities.join('; ')}`);
    }
    if (bp.projectFrame.assumptionsAndConstraints.length) {
      lines.push(`- **Giả định & ràng buộc:** ${bp.projectFrame.assumptionsAndConstraints.join('; ')}`);
    }

    lines.push(
      '',
      `## Kiến trúc đề xuất: ${bp.architectureOverview.patternName}`,
      bp.architectureOverview.patternRationale,
    );
    if (bp.architectureOverview.componentFlow.length) {
      lines.push('', '**Luồng thành phần:**');
      bp.architectureOverview.componentFlow.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
    }

    if (bp.stackRecommendations.length) {
      lines.push(
        '',
        '## Tech Stack khuyến nghị & Đánh đổi',
        '| Tầng | Khuyến nghị | Phương án thay thế | Lý do phù hợp & Đánh đổi | Nguồn |',
        '|---|---|---|---|---|',
      );
      for (const item of bp.stackRecommendations) {
        const layerLabel = STACK_LAYER_LABELS[item.layer] ?? item.layer;
        const ver = item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : '';
        const citations = formatCitationNumbers(item.evidenceIds, sourceIndexMap);
        lines.push(
          `| ${layerLabel} | ${item.recommendedChoice}${ver} | ${item.alternativeChoice ?? '—'} | ${item.fitRationale} Đánh đổi: ${item.tradeoffs} | ${citations} |`,
        );
      }
    }

    if (bp.databaseAndDataModel) {
      lines.push(
        '',
        '## Cơ sở dữ liệu & Mô hình dữ liệu',
        `- **Chiến lược lưu trữ:** ${bp.databaseAndDataModel.storageStrategy}`,
      );
      if (bp.databaseAndDataModel.keyEntitiesOrPatterns.length) {
        lines.push(`- **Thực thể / Mẫu chính:** ${bp.databaseAndDataModel.keyEntitiesOrPatterns.join(', ')}`);
      }
      lines.push(`- **Sao lưu & Toàn vẹn:** ${bp.databaseAndDataModel.backupAndIntegrity}`);
    }

    if (bp.deliveryAndOps) {
      lines.push(
        '',
        '## Triển khai, Bảo mật & Chi phí có điều kiện',
        `- **Triển khai & Mở rộng:** ${bp.deliveryAndOps.deploymentAndScaling}`,
        `- **Bảo mật & Kiểm thử:** ${bp.deliveryAndOps.securityAndTestingBaseline}`,
        `- **Ước lượng chi phí:** ${bp.deliveryAndOps.conditionalCostEstimate}`,
      );
    }

    if (bp.mvpRoadmap) {
      lines.push('', '## Phạm vi MVP & Cột mốc');
      if (bp.mvpRoadmap.inScopeMvp.length) lines.push(`- **Trong MVP:** ${bp.mvpRoadmap.inScopeMvp.join('; ')}`);
      if (bp.mvpRoadmap.deferredPostMvp.length) lines.push(`- **Hoãn sau MVP:** ${bp.mvpRoadmap.deferredPostMvp.join('; ')}`);
      if (bp.mvpRoadmap.milestones.length) {
        lines.push('**Cột mốc:**');
        bp.mvpRoadmap.milestones.forEach((m) => lines.push(`- ${m}`));
      }
      if (bp.mvpRoadmap.technicalRisks.length) {
        lines.push('**Rủi ro kỹ thuật:**');
        bp.mvpRoadmap.technicalRisks.forEach((r) => lines.push(`- ${r}`));
      }
    }

    if (bp.skillLinks.length) {
      lines.push('', '## Kỹ năng cần học & Liên kết NexEdu');
      for (const sk of bp.skillLinks) {
        const prioLabel = SKILL_PRIORITY_LABELS[sk.priority].label;
        const catLabel = CATALOG_STATUS_LABELS[sk.catalogStatus].label;
        const cat = sk.roadmapOrItemTitle ? ` → NexEdu: ${sk.roadmapOrItemTitle} (${catLabel})` : ` (${catLabel})`;
        lines.push(`- [${prioLabel}] **${sk.skillName}**${cat}: ${sk.whyNeeded}`);
      }
    }
  }

  if (res.comparisonMatrix?.length) {
    lines.push('', '## Ma trận so sánh công nghệ');
    for (const option of res.comparisonMatrix) {
      lines.push(`### ${option.optionName}`);
      for (const c of option.criteria) {
        const ratingLabel = COMPARISON_RATING_LABELS[c.rating].label;
        lines.push(`- **${c.criterion}** (${ratingLabel}): ${c.assessment}`);
      }
      lines.push(`- **Phù hợp nhất cho:** ${option.bestFor}`);
      lines.push(`- **Hạn chế:** ${option.limitations}`);
    }
  }

  if (res.findings.length) {
    lines.push('', '## Phát hiện quan trọng');
    for (const f of res.findings) {
      const fStatus = FINDING_STATUS_LABELS[f.status].label;
      const citations = formatCitationNumbers(f.evidenceIds, sourceIndexMap);
      lines.push(`- [${fStatus}] (${f.scopeOrVersion}) ${f.claim} (${citations})`);
    }
  }

  if (res.conflicts.length || res.limitations.length) {
    lines.push('', '## Giới hạn & Điểm cần lưu ý');
    res.conflicts.forEach((c) => lines.push(`- Mâu thuẫn: ${c}`));
    res.limitations.forEach((l) => lines.push(`- ${l}`));
  }

  if (res.nextCheck) {
    lines.push('', `**Đề xuất tiếp theo:** ${res.nextCheck}`);
  }

  if (res.sources.length) {
    lines.push('', '## Nguồn tham khảo đã xác minh');
    res.sources.forEach((src, idx) => {
      const publisherLabel = formatPublisherLabel(src.publisherKey, capabilities);
      const versionPart = src.publishedAtOrVersion ? ` · ${src.publishedAtOrVersion}` : '';
      const linkPart = src.url ? `[${src.title}](${src.url})` : src.title;
      lines.push(`[${idx + 1}] ${linkPart} (${publisherLabel}${versionPart})`);
    });
  }

  return lines.join('\n');
}

export function ResearchResultSummary({
  task,
  capabilities,
  copied,
  downloadingPdf = false,
  onCopy,
  onDownloadPdf,
  onAskFollowUp,
}: {
  task: ResearchViewV1;
  capabilities?: ResearchCapabilityViewV1 | null;
  copied: boolean;
  downloadingPdf?: boolean;
  onCopy: (task: ResearchViewV1) => Promise<void>;
  onDownloadPdf?: (task: ResearchViewV1) => Promise<void>;
  onAskFollowUp?: (task: ResearchViewV1) => void;
}) {
  const res = task.result;
  if (!res) return null;

  const bp = res.blueprint;
  const sourceIndexMap = new Map<string, number>();
  res.sources.forEach((src, idx) => sourceIndexMap.set(src.evidenceId, idx + 1));

  const isPartialOrInsufficient = res.status !== 'COMPLETE';

  return (
    <div className="space-y-3 border-t border-border/60 pt-3 text-xs">
      {isPartialOrInsufficient && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-950"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {res.status === 'PARTIAL'
                ? 'Kết quả hoàn thành một phần'
                : 'Chưa đủ bằng chứng xác minh đầy đủ'}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-900">
              Báo cáo dưới đây chỉ trình bày các nội dung đã được kiểm chứng từ nguồn tài liệu chính thức; hãy xem kỹ mục Giới hạn bên dưới.
            </p>
          </div>
        </div>
      )}

      {/* Executive Summary + Action Bar */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Kết luận chính
            </p>
            {res.methodologySummary && (
              <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {res.methodologySummary.sourceCount} nguồn xác minh
                {res.methodologySummary.adaptiveFollowUpUsed ? ' · Đối chiếu mở rộng' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onDownloadPdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={downloadingPdf}
                onClick={() => void onDownloadPdf(task)}
                className="h-7 gap-1 bg-background/90 px-2.5 text-[11px]"
              >
                <FileDown className="size-3" aria-hidden="true" />
                <span>Tải báo cáo PDF</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void onCopy(task)}
              className="h-7 gap-1 bg-background/90 px-2.5 text-[11px]"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-emerald-700" aria-hidden="true" />
                  <span>Đã sao chép</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" aria-hidden="true" />
                  <span>Sao chép Markdown</span>
                </>
              )}
            </Button>
            {onAskFollowUp && (
              <Button
                type="button"
                size="sm"
                onClick={() => onAskFollowUp(task)}
                className="h-7 gap-1 px-2.5 text-[11px]"
              >
                <MessageSquarePlus className="size-3" aria-hidden="true" />
                <span>Hỏi tiếp trong hội thoại</span>
              </Button>
            )}
          </div>
        </div>

        <p className="mt-1.5 leading-relaxed text-foreground">{res.summary}</p>

        {res.reportMeta?.customConstraintsApplied && res.reportMeta.customConstraintsApplied.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {res.reportMeta.customConstraintsApplied.map((c, idx) => (
              <span
                key={`${c.label}-${idx}`}
                className="rounded-full border border-primary/20 bg-background/80 px-2 py-0.5 text-[10px] text-foreground"
              >
                <span className="font-medium">{c.label}:</span> {c.value}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Comparison Matrix */}
      {res.comparisonMatrix && res.comparisonMatrix.length > 0 && (
        <div>
          <p className="mb-1.5 font-semibold text-foreground">Ma trận so sánh công nghệ</p>
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2 font-medium">Phương án</th>
                  <th className="px-2.5 py-2 font-medium">Tiêu chí đánh giá</th>
                  <th className="px-2.5 py-2 font-medium">Phù hợp nhất</th>
                  <th className="px-2.5 py-2 font-medium">Hạn chế</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {res.comparisonMatrix.map((opt, idx) => (
                  <tr key={`${opt.optionName}-${idx}`} className="align-top">
                    <td className="whitespace-nowrap px-2.5 py-2 font-semibold text-primary">
                      {opt.optionName}
                    </td>
                    <td className="px-2.5 py-2">
                      <ul className="space-y-1">
                        {opt.criteria.map((c, cIdx) => {
                          const badge = COMPARISON_RATING_LABELS[c.rating];
                          return (
                            <li key={`${c.criterion}-${cIdx}`} className="flex flex-wrap items-baseline gap-1.5">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}>
                                {badge.label}
                              </span>
                              <span className="font-medium text-foreground">{c.criterion}:</span>
                              <span className="text-muted-foreground">{c.assessment}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                    <td className="px-2.5 py-2 text-foreground">{opt.bestFor}</td>
                    <td className="px-2.5 py-2 text-muted-foreground">{opt.limitations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {bp && (
        <div className="space-y-3">
          <div className="rounded-xl border border-border/70 bg-background/80 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="size-3.5 text-primary" aria-hidden="true" />
              <p className="font-semibold text-foreground">
                Kiến trúc đề xuất: {bp.architectureOverview.patternName}
              </p>
            </div>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {bp.architectureOverview.patternRationale}
            </p>
            {bp.architectureOverview.componentFlow.length > 0 && (
              <ol className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Luồng kiến trúc hệ thống">
                {bp.architectureOverview.componentFlow.map((step, idx) => (
                  <li
                    key={`${step}-${idx}`}
                    className="rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11px] text-foreground"
                  >
                    <span className="mr-1 font-semibold text-primary">{idx + 1}.</span>
                    {step}
                  </li>
                ))}
              </ol>
            )}
            {bp.projectFrame.assumptionsAndConstraints.length > 0 && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Ràng buộc áp dụng:</span>{' '}
                {bp.projectFrame.assumptionsAndConstraints.join(' · ')}
              </p>
            )}
          </div>

          {bp.stackRecommendations.length > 0 && (
            <div>
              <p className="mb-1.5 font-semibold text-foreground">Tech Stack đề xuất &amp; Đánh đổi</p>
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2 font-medium">Tầng</th>
                      <th className="px-2.5 py-2 font-medium">Lựa chọn chính</th>
                      <th className="px-2.5 py-2 font-medium">Thay thế</th>
                      <th className="px-2.5 py-2 font-medium">Lý do khớp &amp; Đánh đổi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {bp.stackRecommendations.map((item, idx) => (
                      <tr key={`${item.layer}-${idx}`} className="align-top">
                        <td className="whitespace-nowrap px-2.5 py-2 font-medium text-foreground">
                          {STACK_LAYER_LABELS[item.layer] ?? item.layer}
                        </td>
                        <td className="px-2.5 py-2 font-medium text-primary">
                          {item.recommendedChoice}
                          {item.recommendedVersionOrTier && (
                            <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                              {item.recommendedVersionOrTier}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-muted-foreground">
                          {item.alternativeChoice ?? '—'}
                        </td>
                        <td className="px-2.5 py-2 text-foreground">
                          <p>{item.fitRationale}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            <span className="font-medium">Đánh đổi:</span> {item.tradeoffs}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {bp.databaseAndDataModel && (
            <div className="rounded-xl border border-border/70 bg-background/80 p-3">
              <div className="flex items-center gap-1.5">
                <Database className="size-3.5 text-primary" aria-hidden="true" />
                <p className="font-semibold text-foreground">Cơ sở dữ liệu &amp; Mô hình dữ liệu</p>
              </div>
              <p className="mt-1 text-[11px] text-foreground">{bp.databaseAndDataModel.storageStrategy}</p>
              {bp.databaseAndDataModel.keyEntitiesOrPatterns.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {bp.databaseAndDataModel.keyEntitiesOrPatterns.map((entity, idx) => (
                    <span
                      key={`${entity}-${idx}`}
                      className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                    >
                      {entity}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Sao lưu &amp; Toàn vẹn:</span>{' '}
                {bp.databaseAndDataModel.backupAndIntegrity}
              </p>
            </div>
          )}

          {bp.deliveryAndOps && (
            <div className="rounded-xl border border-border/70 bg-background/80 p-3">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                <p className="font-semibold text-foreground">Triển khai, Bảo mật &amp; Chi phí có điều kiện</p>
              </div>
              <dl className="mt-2 grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-muted/35 p-2">
                  <dt className="text-[11px] font-medium text-foreground">Triển khai &amp; Mở rộng</dt>
                  <dd className="mt-0.5 text-[11px] text-muted-foreground">{bp.deliveryAndOps.deploymentAndScaling}</dd>
                </div>
                <div className="rounded-lg bg-muted/35 p-2">
                  <dt className="text-[11px] font-medium text-foreground">Bảo mật &amp; Kiểm thử</dt>
                  <dd className="mt-0.5 text-[11px] text-muted-foreground">{bp.deliveryAndOps.securityAndTestingBaseline}</dd>
                </div>
                <div className="rounded-lg bg-muted/35 p-2">
                  <dt className="text-[11px] font-medium text-foreground">Ước lượng chi phí</dt>
                  <dd className="mt-0.5 text-[11px] text-muted-foreground">{bp.deliveryAndOps.conditionalCostEstimate}</dd>
                </div>
              </dl>
            </div>
          )}

          {bp.mvpRoadmap && (
            <div className="rounded-xl border border-border/70 bg-background/80 p-3">
              <div className="flex items-center gap-1.5">
                <Milestone className="size-3.5 text-primary" aria-hidden="true" />
                <p className="font-semibold text-foreground">Phạm vi MVP, Cột mốc &amp; Rủi ro kỹ thuật</p>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {bp.mvpRoadmap.inScopeMvp.length > 0 && (
                  <div className="rounded-lg bg-emerald-500/5 p-2">
                    <p className="text-[11px] font-semibold text-emerald-800">Làm trong MVP</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-foreground">
                      {bp.mvpRoadmap.inScopeMvp.map((item, i) => <li key={`in-${i}`}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {bp.mvpRoadmap.deferredPostMvp.length > 0 && (
                  <div className="rounded-lg bg-muted/40 p-2">
                    <p className="text-[11px] font-semibold text-muted-foreground">Hoãn sau MVP</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                      {bp.mvpRoadmap.deferredPostMvp.map((item, i) => <li key={`def-${i}`}>{item}</li>)}
                    </ul>
                  </div>
                )}
              </div>
              {bp.mvpRoadmap.milestones.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-foreground">
                  {bp.mvpRoadmap.milestones.map((m, i) => <li key={`ms-${i}`}>{m}</li>)}
                </ul>
              )}
              {bp.mvpRoadmap.technicalRisks.length > 0 && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">Rủi ro chính:</span>{' '}
                  {bp.mvpRoadmap.technicalRisks.join(' · ')}
                </p>
              )}
            </div>
          )}

          {bp.skillLinks.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5">
                <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                <p className="font-semibold text-foreground">Kỹ năng cần học &amp; Liên kết Catalog NexEdu</p>
              </div>
              <ul className="space-y-1.5">
                {bp.skillLinks.map((sk, idx) => {
                  const prio = SKILL_PRIORITY_LABELS[sk.priority];
                  const cat = CATALOG_STATUS_LABELS[sk.catalogStatus];
                  const matchedSrc = sk.evidenceId
                    ? res.sources.find((s) => s.evidenceId === sk.evidenceId)
                    : undefined;
                  return (
                    <li key={`${sk.skillName}-${idx}`} className="rounded-xl border border-border/60 bg-background/80 px-2.5 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${prio.badgeClass}`}>
                          {prio.label}
                        </span>
                        <span className="font-medium text-foreground">{sk.skillName}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}>
                          {cat.label}
                        </span>
                        {sk.roadmapOrItemTitle && matchedSrc?.url && (
                          <a
                            href={matchedSrc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary underline hover:opacity-80"
                          >
                            <span>{sk.roadmapOrItemTitle}</span>
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">{sk.whyNeeded}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {res.findings.length > 0 && (
        <div>
          <p className="mb-1.5 font-semibold text-foreground">Phát hiện quan trọng</p>
          <ul className="space-y-1.5">
            {res.findings.map((finding) => {
              const badge = FINDING_STATUS_LABELS[finding.status];
              const citations = formatCitationNumbers(finding.evidenceIds, sourceIndexMap);
              return (
                <li key={finding.findingId} className="rounded-xl bg-muted/40 px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}>
                      {badge.label}
                    </span>
                    {finding.candidateId && (
                      <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                        {finding.candidateId}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">{finding.scopeOrVersion}</span>
                    {citations !== '—' && (
                      <span className="text-[10px] font-medium text-primary">{citations}</span>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed text-foreground">{finding.claim}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {(res.conflicts.length > 0 || res.limitations.length > 0) && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-amber-950">
          <p className="font-semibold">Giới hạn &amp; điểm cần lưu ý:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {res.conflicts.map((conflict, i) => (
              <li key={`c-${i}`}>
                <span className="font-medium">Mâu thuẫn:</span> {conflict}
              </li>
            ))}
            {res.limitations.map((lim, i) => (
              <li key={`l-${i}`}>{lim}</li>
            ))}
          </ul>
        </div>
      )}

      {res.nextCheck && (
        <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
          <p className="font-semibold text-foreground">Đề xuất tiếp theo:</p>
          <p className="mt-0.5 text-muted-foreground">{res.nextCheck}</p>
        </div>
      )}

      {res.sources.length > 0 && (
        <div>
          <p className="mb-1 font-semibold text-foreground">
            Nguồn tham khảo ({res.sources.length}):
          </p>
          <ol className="space-y-1.5">
            {res.sources.map((src, idx) => (
              <li key={`${src.evidenceId}-${idx}`} className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                  [{idx + 1}]
                </span>
                {src.url ? (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 truncate text-primary underline hover:opacity-80"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="truncate text-foreground">{src.title}</span>
                )}
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  ({formatPublisherLabel(src.publisherKey, capabilities)}
                  {src.publishedAtOrVersion ? ` · ${src.publishedAtOrVersion}` : ''})
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
