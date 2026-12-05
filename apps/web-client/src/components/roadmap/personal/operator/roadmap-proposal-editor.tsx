'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import {
  searchCareerCatalog,
  type OperatorTaskView,
  type PersonalRoadmapDocument,
  type RoadmapDataset,
} from '@lms/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PersonalRoadmapGraph, type PersonalRoadmapPreviewResolution } from '../learning/personal-roadmap-graph';
import { formatOperatorSourceRefs, moveOperatorSkill } from './learning-operator-state';

export interface RoadmapProposalEditorProps {
  title: string;
  selectedSkills: string[];
  proposalTitle?: string;
  proposalSkillIds: string[];
  skillLimit: number;
  canEdit: boolean;
  busy: boolean;
  dataset: RoadmapDataset | null;
  documentData?: PersonalRoadmapDocument;
  hideSkillsSection?: boolean;
  previewLabels: Record<string, string>;
  previewResolutions: PersonalRoadmapPreviewResolution[];
  previewSourceRoadmapIds?: readonly string[];
  previewCatalogComplete: boolean;
  reasonClaims?: NonNullable<OperatorTaskView['proposal']>['reasonClaims'];
  onEdit: (nextTitle: string, nextSkillIds: string[]) => void;
  onSaveProposal: () => void;
  onOpenPreviewItem: (placementId: string) => void;
}

function canonicalFallbackLabel(value: string | undefined, itemId: string): string | undefined {
  const label = value?.trim();
  return label && !label.toLowerCase().includes(itemId.toLowerCase()) ? label : undefined;
}

export function resolveRoadmapPreviewMetadata({
  documentData,
  dataset,
  previewLabels,
  previewResolutions,
  previewSourceRoadmapIds = [],
}: Pick<RoadmapProposalEditorProps, 'documentData' | 'dataset' | 'previewLabels' | 'previewResolutions' | 'previewSourceRoadmapIds'>) {
  if (!documentData) return { labels: previewLabels, resolutions: previewResolutions, catalogComplete: true };
  const providedByItem = new Map(previewResolutions.map((resolution) => [resolution.itemId, resolution]));
  const canonicalItemIds = [...new Set(documentData.placements.flatMap((placement) =>
    placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))];
  const resolutions: PersonalRoadmapPreviewResolution[] = canonicalItemIds.map((itemId) => {
    const item = dataset?.items.find((candidate) => candidate.id === itemId);
    const prior = providedByItem.get(itemId);
    const priorTitle = canonicalFallbackLabel(prior?.title, itemId);
    const originRoadmapId = documentData.placements.find((placement) =>
      placement.ref.kind === 'CANONICAL' && placement.ref.itemId === itemId)?.origin?.roadmapId;
    const sourceRoadmap = item && dataset
      ? dataset.roadmaps.find((roadmap) => roadmap.id === originRoadmapId
          && ['SUPPORTED', 'PREVIEW'].includes(roadmap.status)
          && roadmap.placements.some((placement) => placement.itemId === itemId))
        ?? previewSourceRoadmapIds.map((id) => dataset.roadmaps.find((roadmap) => roadmap.id === id))
        .find((roadmap) => roadmap?.placements.some((placement) => placement.itemId === itemId))
        ?? dataset.roadmaps.find((roadmap) => roadmap.placements.some((placement) => placement.itemId === itemId))
      : undefined;
    return {
      itemId,
      state: dataset ? item ? 'AVAILABLE' : 'UNAVAILABLE' : prior?.state ?? 'UNVERIFIED',
      ...(item?.title.trim() || priorTitle ? { title: item?.title.trim() || priorTitle } : {}),
      ...(sourceRoadmap ? { href: `/roadmaps/${encodeURIComponent(sourceRoadmap.slug)}/items/${encodeURIComponent(itemId)}` } : {}),
    };
  });
  const itemById = new Map((dataset?.items ?? []).map((item) => [item.id, item]));
  const privateItemById = new Map(documentData.privateItems.map((item) => [item.id, item]));
  const labels = Object.fromEntries(documentData.placements.map((placement) => {
    if (placement.ref.kind === 'CANONICAL') {
      const item = itemById.get(placement.ref.itemId);
      const priorTitle = canonicalFallbackLabel(providedByItem.get(placement.ref.itemId)?.title, placement.ref.itemId);
      const fallback = canonicalFallbackLabel(previewLabels[placement.id] || placement.context, placement.ref.itemId);
      return [placement.id, item?.title.trim() || priorTitle
        || fallback || (dataset ? 'Chủ đề chuẩn không khả dụng' : 'Chủ đề chuẩn chưa xác minh')];
    }
    return [placement.id, privateItemById.get(placement.ref.privateItemId)?.title?.trim()
      || previewLabels[placement.id]?.trim() || placement.context?.trim() || 'Mục cá nhân'];
  }));
  const sourceRoadmapsAvailable = previewSourceRoadmapIds.every((id) =>
    dataset?.roadmaps.some((roadmap) => roadmap.id === id && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW')));
  return {
    labels,
    resolutions,
    catalogComplete: Boolean(dataset && sourceRoadmapsAvailable && resolutions.every((resolution) => resolution.state === 'AVAILABLE')),
  };
}

export function RoadmapProposalEditor({
  title,
  selectedSkills,
  proposalTitle,
  proposalSkillIds,
  skillLimit,
  canEdit,
  busy,
  dataset,
  documentData,
  hideSkillsSection = false,
  previewLabels,
  previewResolutions,
  previewSourceRoadmapIds = [],
  previewCatalogComplete,
  reasonClaims = [],
  onEdit,
  onSaveProposal,
  onOpenPreviewItem,
}: RoadmapProposalEditorProps) {
  const [skillQuery, setSkillQuery] = useState('');

  const previewMetadata = useMemo(() => {
    return resolveRoadmapPreviewMetadata({ documentData, dataset, previewLabels, previewResolutions, previewSourceRoadmapIds });
  }, [dataset, documentData, previewLabels, previewResolutions, previewSourceRoadmapIds]);

  const proposalEdited = title.trim() !== (proposalTitle ?? '')
    || selectedSkills.join('|') !== proposalSkillIds.join('|');

  const selectedSkillLabels = useMemo(
    () => new Map((dataset?.roadmaps ?? []).map((roadmap) => [roadmap.id, roadmap.title])),
    [dataset],
  );

  const skillResults = useMemo(
    () => dataset ? searchCareerCatalog(dataset, skillQuery, 8, { includeItems: false }) : [],
    [dataset, skillQuery],
  );

  return (
    <div className="grid gap-4">
      <details className="rounded-xl border border-border/70 bg-muted/15 p-3.5 text-sm">
        <summary className="cursor-pointer font-medium text-foreground">
          {hideSkillsSection ? 'Chỉnh sửa tên lộ trình' : `Chỉnh sửa tên và danh sách Skill (${selectedSkills.length}/${skillLimit})`}
        </summary>
        <div className="mt-3.5 grid gap-4">
          <label htmlFor="operator-title" className="grid gap-1.5 text-sm font-medium">
            Tên lộ trình
            <Input
              id="operator-title"
              maxLength={200}
              value={title}
              onChange={(event) => onEdit(event.target.value, selectedSkills)}
              disabled={!canEdit}
              className="h-10 rounded-xl"
            />
          </label>

          {!hideSkillsSection && (
            <fieldset disabled={!canEdit} className="grid gap-2.5 disabled:opacity-70" aria-labelledby="operator-skills-heading">
            <legend id="operator-skills-heading" className="text-sm font-medium">
              Skill được chọn (tối đa {skillLimit})
            </legend>
            <ol className="grid gap-2">
              {selectedSkills.map((id, index) => {
                const label = selectedSkillLabels.get(id) ?? 'Skill công khai';
                return (
                  <li key={id} className="min-w-0 rounded-xl border border-border bg-card p-2.5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words text-sm font-medium">
                        {index + 1}. {label}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="min-h-11 min-w-11"
                          disabled={!canEdit || index === 0}
                          aria-label={`Học ${label} sớm hơn`}
                          onClick={() => onEdit(title, moveOperatorSkill(selectedSkills, index, -1))}
                        >
                          <ArrowUp className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="min-h-11 min-w-11"
                          disabled={!canEdit || index === selectedSkills.length - 1}
                          aria-label={`Học ${label} muộn hơn`}
                          onClick={() => onEdit(title, moveOperatorSkill(selectedSkills, index, 1))}
                        >
                          <ArrowDown className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          disabled={!canEdit}
                          onClick={() => onEdit(title, selectedSkills.filter((item) => item !== id))}
                        >
                          <Trash2 className="mr-1 size-3.5" aria-hidden="true" />
                          Bỏ chọn<span className="sr-only"> {label}</span>
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {!dataset && (
              <p role="alert" className="text-xs text-destructive">
                Chưa tải được catalog công khai; không thể thêm hoặc thay thế Skill lúc này.
              </p>
            )}

            <label htmlFor="operator-skill-search" className="grid gap-1.5 pt-1 text-sm font-medium">
              Tìm Skill để bổ sung hoặc thay thế
              <Input
                id="operator-skill-search"
                value={skillQuery}
                onChange={(event) => setSkillQuery(event.target.value)}
                autoComplete="off"
                maxLength={100}
                disabled={!canEdit || !dataset}
                placeholder="Ví dụ: SQL, Docker, Python"
                className="h-10 rounded-xl"
              />
            </label>

            {skillQuery.trim().length >= 2 && (
              <ul aria-label="Kết quả Skill công khai" className="grid gap-2">
                {skillResults.map((result) => {
                  const selected = selectedSkills.includes(result.id);
                  const unavailableAtLimit = !selected && selectedSkills.length >= skillLimit;
                  const source = dataset?.roadmaps.find((roadmap) => roadmap.id === result.id);
                  return (
                    <li key={result.id} className="flex flex-wrap items-center gap-x-3 rounded-xl border border-border bg-card px-3">
                      <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 py-2 text-left text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                        <span className="flex min-w-0 items-start gap-3">
                          <input
                            type="checkbox"
                            aria-label={result.label}
                            checked={selected}
                            disabled={!canEdit || unavailableAtLimit}
                            onChange={() => onEdit(
                              title,
                              selected ? selectedSkills.filter((id) => id !== result.id) : [...selectedSkills, result.id],
                            )}
                            className="mt-1 size-4 shrink-0 accent-primary"
                          />
                          <span className="min-w-0">
                            <span className="block font-medium">{result.label}</span>
                            <span className="block text-xs text-muted-foreground">{result.detail}</span>
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-xs font-semibold text-primary">
                          {selected ? 'Đã chọn' : 'Chọn'}
                        </span>
                      </label>
                      {source && (
                        <Link
                          href={`/roadmaps/${encodeURIComponent(source.slug)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center text-xs font-medium text-primary underline underline-offset-2"
                          aria-label={`Mở ${result.label} (tab mới)`}
                        >
                          Xem chi tiết
                        </Link>
                      )}
                    </li>
                  );
                })}
                {!skillResults.length && (
                  <li className="p-2 text-xs text-muted-foreground">Không tìm thấy Skill công khai phù hợp.</li>
                )}
              </ul>
            )}
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!canEdit || !title.trim() || (!hideSkillsSection && selectedSkills.length === 0) || !proposalEdited}
              loading={busy}
              onClick={onSaveProposal}
            >
              Cập nhật bản xem trước
            </Button>
            {proposalEdited && (
              <Button
                type="button"
                variant="ghost"
                disabled={!canEdit}
                onClick={() => onEdit(proposalTitle ?? '', proposalSkillIds)}
              >
                Bỏ thay đổi
              </Button>
            )}
          </div>
        </div>
      </details>

      {proposalEdited && (
        <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          Bạn vừa sửa đề xuất cục bộ. Hãy nhấn &ldquo;Cập nhật bản xem trước&rdquo; hoặc &ldquo;Bỏ thay đổi&rdquo; trước khi nhắn tiếp hay xác nhận.
        </p>
      )}

      {(!previewCatalogComplete || !previewMetadata.catalogComplete) && (
        <Alert variant="warning">
          <AlertTitle>Chưa thể kiểm tra đầy đủ catalog công khai</AlertTitle>
          <AlertDescription>
            Một số Skill hoặc chủ đề chưa thể phân giải từ catalog hiện tại. Không thể xác nhận tạo lộ trình khi bản xem trước chưa được kiểm tra đầy đủ.
          </AlertDescription>
        </Alert>
      )}

      {dataset && (
        <details className="rounded-xl border border-border/70 bg-muted/10 p-3.5 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">
            Phạm vi Skill &amp; khoảng trống công khai
          </summary>
          <div className="mt-3 grid gap-3">
            {proposalSkillIds.map((id) => {
              const roadmap = dataset.roadmaps.find((item) => item.id === id);
              if (!roadmap) {
                return (
                  <p key={id} className="text-xs text-destructive">
                    Không tìm thấy Skill công khai tương ứng trong catalog hiện tại.
                  </p>
                );
              }
              const gaps = roadmap.coverageManifest.requirements.filter(
                (req) => req.status === 'MISSING' || req.status === 'PARTIAL',
              );
              return (
                <article key={id} className="grid gap-1.5 border-t border-border/50 pt-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-foreground">{roadmap.title}</h4>
                    <Link
                      href={`/roadmaps/${encodeURIComponent(roadmap.slug)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Mở {roadmap.title}<span className="sr-only"> (tab mới)</span>
                    </Link>
                  </div>
                  <p className="text-muted-foreground"><strong className="text-foreground">Đối tượng:</strong> {roadmap.scope.audience}</p>
                  <p className="text-muted-foreground"><strong className="text-foreground">Trong phạm vi:</strong> {roadmap.scope.inScope.join(' · ') || 'Chưa mô tả'}</p>
                  <p className="text-muted-foreground"><strong className="text-foreground">Ngoài phạm vi:</strong> {roadmap.scope.outOfScope.join(' · ') || 'Chưa nêu'}</p>
                  {roadmap.scope.entryAssumptions.length > 0 && (
                    <p className="text-muted-foreground"><strong className="text-foreground">Giả định đầu vào:</strong> {roadmap.scope.entryAssumptions.join(' · ')}</p>
                  )}
                  <p className="text-muted-foreground">
                    <strong className="text-foreground">Khoảng trống công khai:</strong>{' '}
                    {gaps.length ? gaps.map((gap) => `${gap.topic} (${gap.status})`).join(' · ') : 'Catalog không đánh dấu chủ đề thiếu hụt.'}
                  </p>
                </article>
              );
            })}
          </div>
        </details>
      )}

      {documentData && (
        <details className="rounded-xl border border-border/70 bg-card/60 p-3.5 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">
            Cấu trúc bản xem trước ({documentData.groups.length} giai đoạn · {documentData.placements.length} mục)
          </summary>
          <div className="mt-3">
            <PersonalRoadmapGraph
              document={documentData}
              labels={previewMetadata.labels}
              savedPlacementIds={new Set(documentData.placements.map((placement) => placement.id))}
              resolutions={previewMetadata.resolutions}
              onOpen={onOpenPreviewItem}
              layout="sections"
              preview
            />
          </div>
        </details>
      )}

      {reasonClaims.length > 0 && (
        <details className="rounded-xl border border-border/70 p-3.5 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">Căn cứ lựa chọn</summary>
          <ul className="mt-2.5 grid gap-2 text-xs">
            {reasonClaims.map((claim, index) => {
              const sourceLabels = formatOperatorSourceRefs(claim.sourceRefs, dataset);
              return (
                <li key={`${claim.text}-${index}`} className="text-foreground/90">
                  <p>{claim.text}</p>
                  {sourceLabels.length > 0 && (
                    <p className="mt-0.5 text-muted-foreground">Nguồn: {sourceLabels.join(', ')}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
