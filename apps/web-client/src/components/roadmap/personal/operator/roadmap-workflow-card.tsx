'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, Loader2, RefreshCw } from 'lucide-react';
import type {
  OperatorCapabilities,
  OperatorTaskView,
  PersonalRoadmapEditPreviewV1,
  PersonalRoadmapItemActionPreviewV2,
  RoadmapDataset,
} from '@lms/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { unifiedWorkspaceActions } from './unified-workspace-actions';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { InferenceRecoveryStatus } from './inference-recovery-status';
import {
  canConfirmOperatorTask,
  isOperatorTaskActive,
  operatorOutcomeMessage,
  operatorTaskNeedsRecovery,
  operatorTraceSummary,
  operatorVisibleStatus,
} from './learning-operator-state';
import { operatorWorkflowStatusLabels } from './companion-workspace-helpers';
import { PersonalRoadmapGraph, type PersonalRoadmapPreviewResolution } from '../learning/personal-roadmap-graph';
import { RoadmapProposalEditor, resolveRoadmapPreviewMetadata } from './roadmap-proposal-editor';
import { isCurrentOperatorConfirmationTarget, operatorConfirmationTarget, type OperatorConfirmationTarget } from './operator-confirmation-target';

const editConfirmationLabels = {
  ITEM_ADD: 'Xác nhận thêm mục',
  ITEM_REMOVE: 'Xác nhận xóa mục',
  ITEM_UPDATE: 'Xác nhận cập nhật mục',
  ITEM_REORDER: 'Xác nhận sắp xếp mục',
  EDIT_COMPOSED_STRUCTURE: 'Xác nhận cập nhật cấu trúc My Roadmap',
  REMOVE_PLACEMENTS: 'Xác nhận xóa mục khỏi My Roadmap',
  RENAME_TITLE: 'Xác nhận đổi tên My Roadmap',
  REORDER_PLACEMENTS: 'Xác nhận sắp xếp lại mục',
} as const;

type OwnerEditPreview = PersonalRoadmapEditPreviewV1 | PersonalRoadmapItemActionPreviewV2;
const itemImportanceLabels = { REQUIRED: 'Bắt buộc', RECOMMENDED: 'Nên học', OPTIONAL: 'Tùy chọn' } as const;

function EditPreviewBlock({
  edit,
  dataset,
  labels,
  groupLabels,
  previewIdentityReady,
}: {
  edit: OwnerEditPreview;
  dataset: RoadmapDataset | null;
  labels: Record<string, string>;
  groupLabels: Record<string, string>;
  previewIdentityReady: boolean;
}) {
  const op = edit.operation;
  const groupLabel = (id: string) => groupLabels[id] ?? dataset?.roadmaps.flatMap((roadmap) => roadmap.groups)
    .find((group) => group.id === id)?.title ?? 'Nhóm đã chọn';
  const removedLabels = op.kind === 'REMOVE_PLACEMENTS' || op.kind === 'ITEM_REMOVE'
    ? Object.fromEntries(op.removedPlacements.map((row) => [
        row.placementId,
        (row.itemId ? dataset?.items.find((item) => item.id === row.itemId)?.title : undefined)
          ?? ('private' in row && row.private ? 'Mục cá nhân' : 'Mục kiến thức'),
      ]))
    : {};
  const label = (id: string) => labels[id] ?? removedLabels[id] ?? 'Mục học đã chọn';

  return (
    <Alert variant={op.kind === 'REMOVE_PLACEMENTS' || op.kind === 'ITEM_REMOVE' ? 'warning' : 'info'}>
      <AlertTitle>{edit.title} · phiên bản {edit.revision}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        {op.kind === 'RENAME_TITLE' && (
          <p>
            Tên hiện tại: <strong>{op.beforeTitle}</strong>
            <br />
            Tên mới: <strong>{op.afterTitle}</strong>
          </p>
        )}
        {op.kind === 'ITEM_ADD' && (
          <div className="grid gap-2">
            <p>
              Thêm <strong>{dataset?.items.find((item) => item.id === op.addedPlacement.itemId)?.title ?? 'mục kiến thức'}</strong>
              {' '}vào nhóm <strong>{groupLabel(op.addedPlacement.groupId)}</strong>, vị trí {op.addedPlacement.order + 1}.
            </p>
            <p>Độ ưu tiên: {itemImportanceLabels[op.addedPlacement.importance]}.</p>
            {op.addedPlacement.context && <p>Bối cảnh: {op.addedPlacement.context}</p>}
          </div>
        )}
        {op.kind === 'ITEM_REMOVE' && (
          <>
            <p>Chỉ xóa {op.removedPlacements.length} mục đã chọn khỏi lộ trình này.</p>
            <ul aria-label="Các mục sẽ bị xóa" className="flex flex-col gap-1">
              {op.removedPlacements.map((row) => (
                <li key={row.placementId}>{label(row.placementId)} · {groupLabel(row.groupId)} · vị trí {row.order + 1}</li>
              ))}
            </ul>
            <p className="text-xs">
              Tiến độ học toàn cục được giữ nguyên. Giữ lại {op.learningRetention.contextNotesRetained} ghi chú bối cảnh
              {' '}và {op.learningRetention.existingNotesRetained} ghi chú hiện có.
            </p>
            <p className="text-xs">
              Quan hệ bị xóa: {op.removedRelations.length}; lựa chọn bị lọc: {op.removedChoiceCandidates.length};
              {' '}tài nguyên được lưu trữ: {op.archivedResourceSelections.length}; vị trí được xếp lại: {op.orderChanges.length}.
              {op.learningRetention.cursorWillBeFiltered ? ' Vị trí học hiện tại sẽ được lọc.' : ''}
            </p>
          </>
        )}
        {op.kind === 'ITEM_UPDATE' && (
          <div className="grid gap-2">
            <p>{label(op.placementId)}</p>
            {op.before.importance !== op.after.importance && (
              <p>Độ ưu tiên: {itemImportanceLabels[op.before.importance]} → {itemImportanceLabels[op.after.importance]}.</p>
            )}
            {op.contextChanged && <p>Bối cảnh mới: {op.after.context ?? 'Đã xóa bối cảnh.'}</p>}
            {op.after.privateTitle && <p>Tiêu đề cá nhân mới: {op.after.privateTitle}</p>}
            {op.after.privateDescription !== undefined && <p>Mô tả cá nhân mới: {op.after.privateDescription || 'Đã xóa mô tả.'}</p>}
          </div>
        )}
        {(op.kind === 'REORDER_PLACEMENTS' || op.kind === 'ITEM_REORDER') && (
          op.kind === 'ITEM_REORDER' && !previewIdentityReady ? (
            <p role="alert" className="text-sm">
              Chưa thể xác minh tên các mục từ phiên bản hiện tại của My Roadmap. Làm mới bản xem trước trước khi xác nhận.
            </p>
          ) : <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="text-left text-xs text-muted-foreground">
                {op.kind === 'ITEM_REORDER' && `Nhóm: ${groupLabel(op.groupId)}. `}
                Chỉ đổi thứ tự trong nhóm đã chọn; không chuyển nhóm hoặc thay điều kiện học.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Mục học</th>
                  <th scope="col">Trước</th>
                  <th scope="col">Sau</th>
                </tr>
              </thead>
              <tbody>
                {op.after.map((row) => (
                  <tr key={row.placementId}>
                    <th scope="row" className="font-medium">{label(row.placementId)}</th>
                    <td>{(op.before.find((b) => b.placementId === row.placementId)?.order ?? row.order) + 1}</td>
                    <td>{row.order + 1}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {op.kind === 'REMOVE_PLACEMENTS' && (
          <>
            <p>Chỉ xóa {op.removedPlacements.length} mục dưới đây khỏi lộ trình này. Không có thao tác hoàn tác tự động.</p>
            <ul aria-label="Các mục sẽ bị xóa" className="flex flex-col gap-1">
              {op.removedPlacements.map((row) => (
                <li key={row.placementId}>{label(row.placementId)} · vị trí {row.order + 1}</li>
              ))}
            </ul>
            <p className="text-xs">Giữ nguyên tiến độ học, ghi chú cá nhân và lịch sử tài nguyên.</p>
          </>
        )}
        {op.noOp && <p role="status">Nội dung đã giống đề xuất. Không cần lưu thay đổi.</p>}
      </AlertDescription>
    </Alert>
  );
}

export interface RoadmapWorkflowCardProps {
  task: OperatorTaskView;
  actorId: string | null;
  capabilities: OperatorCapabilities | null;
  catalog: { dataset: RoadmapDataset } | null;
  busy: boolean;
  pending: boolean;
  taskLookupTerminal?: boolean;
  recoveryExhausted?: boolean;
  proposalTitle?: string;
  selectedSkills?: string[];
  proposalEdited?: boolean;
  previewLabels?: Record<string, string>;
  previewGroupLabels?: Record<string, string>;
  previewEditIdentityReady?: boolean;
  previewResolutions?: PersonalRoadmapPreviewResolution[];
  previewCatalogComplete?: boolean;
  outcomeMessage?: string;
  commandError?: string;
  onEditProposal?: (nextTitle: string, nextSkillIds: string[]) => void;
  onReviseProposal: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onRecover: () => void;
  onRefresh: () => void;
  onSubmitInput?: (answer: string) => void;
  onArchive?: (sourceTaskId: string) => void;
  onOpenPreviewItem?: (placementId: string) => void;
  onChooseSuggestion?: (goal: string) => void;
  embedded?: boolean;
}

export function RoadmapWorkflowCard({
  task,
  actorId,
  capabilities,
  catalog,
  busy,
  pending,
  taskLookupTerminal = false,
  recoveryExhausted = false,
  proposalTitle,
  selectedSkills,
  proposalEdited = false,
  previewLabels = {},
  previewGroupLabels = {},
  previewEditIdentityReady = false,
  previewResolutions = [],
  previewCatalogComplete = true,
  outcomeMessage,
  commandError,
  onEditProposal,
  onReviseProposal,
  onConfirm,
  onCancel,
  onRecover,
  onRefresh,
  onSubmitInput,
  onArchive,
  onOpenPreviewItem,
  onChooseSuggestion,
  embedded = false,
}: RoadmapWorkflowCardProps) {
  const dataset = catalog?.dataset ?? null;
  const visibleStatus = operatorVisibleStatus(task);
  const statusLabel = operatorWorkflowStatusLabels[visibleStatus] ?? 'Đang xử lý';
  const activeSkills = selectedSkills ?? task.proposal?.skillRoadmapIds ?? [];
  const activeTitle = proposalTitle ?? task.proposal?.title ?? '';
  const isWaitingInput = task.status === 'WAITING_INPUT';
  const isWaitingConfirm = task.status === 'WAITING_CONFIRMATION';
  const isExecuting = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status);
  const outcome = task.outcome;
  const outcomeKind = outcome && 'kind' in outcome && typeof outcome.kind === 'string' ? outcome.kind : '';
  const completeReadback = outcomeKind === 'COMPLETE';
  const verifiedApplied = ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(outcomeKind);
  const planId = (outcome && 'planId' in outcome && typeof outcome.planId === 'string' ? outcome.planId : undefined)
    ?? task.proposal?.archive?.planId;
  const editOperation = task.proposal?.edit?.operation;
  const itemReorderPreviewReady = editOperation?.kind !== 'ITEM_REORDER' || Boolean(
    previewEditIdentityReady
    && editOperation.after.every((row) => Boolean(previewLabels[row.placementId]?.trim()))
    && Boolean(previewGroupLabels[editOperation.groupId]?.trim()),
  );
  const isOutsideScope = outcomeKind.toUpperCase() === 'OUTSIDE_SCOPE';
  const needsRecovery = operatorTaskNeedsRecovery(task);
  const showCompleteBanner = completeReadback && Boolean(planId) && !needsRecovery && visibleStatus !== 'UNKNOWN';
  const isChangedAfterApply = !completeReadback && verifiedApplied && !needsRecovery && visibleStatus !== 'UNKNOWN';
  const isLearningChangedAfterApply = outcomeKind === 'APPLIED_THEN_LEARNING_CHANGED';
  const effectiveOutcomeMessage = outcomeMessage ?? operatorOutcomeMessage(task);
  const resolvedStatusLabel = isChangedAfterApply
    ? (isLearningChangedAfterApply ? 'Đã lưu (tiến độ đã cập nhật)' : 'Đã lưu (đã cập nhật sau)')
    : statusLabel;
  const compositionTitle = showCompleteBanner
    ? 'Lộ trình ghép đã lưu và xác minh'
    : isChangedAfterApply
      ? 'Lộ trình ghép đã lưu; có thay đổi sau đó'
      : isWaitingConfirm
        ? 'Bản xem trước lộ trình ghép (chưa lưu)'
        : needsRecovery || visibleStatus === 'UNKNOWN'
          ? 'Chưa xác minh trạng thái lưu lộ trình ghép'
          : 'Đề xuất lộ trình ghép';
  const canEditProposal = isWaitingConfirm && Boolean(capabilities?.enabled) && !busy && !pending && !taskLookupTerminal;
  const applyConfirmLabel = task.proposal?.structureEdit
    ? editConfirmationLabels.EDIT_COMPOSED_STRUCTURE
    : task.proposal?.edit
      ? editConfirmationLabels[task.proposal.edit.operation.kind]
      : task.proposal?.append ? 'Xác nhận thêm Skill'
        : task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Xác nhận lưu trữ' : 'Xác nhận và lưu lộ trình';
  const [confirmationTarget, setConfirmationTarget] = useState<OperatorConfirmationTarget | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ actorId: string; taskId: string; revision: number } | null>(null);
  const [targetChanged, setTargetChanged] = useState('');
  const [clarificationReply, setClarificationReply] = useState('');

  const confirmProposal = () => {
    if (!confirmationTarget || !isCurrentOperatorConfirmationTarget(confirmationTarget, task, actorId)
      || busy || pending || taskLookupTerminal || !canConfirmOperatorTask(task, capabilities?.allowApply === true)
      || (task.kind === 'GOAL_TO_SKILLS' && !task.proposal?.append && (!previewCatalogComplete || proposalEdited))) {
      setConfirmationTarget(null);
      setTargetChanged('Trạng thái đề xuất hoặc phiên đăng nhập đã thay đổi. Hãy kiểm tra lại bản xem trước trước khi xác nhận.');
      return;
    }
    setConfirmationTarget(null);
    setTargetChanged('');
    onConfirm();
  };

  const confirmCancel = () => {
    if (!cancelTarget || cancelTarget.actorId !== actorId || cancelTarget.taskId !== task.taskId || cancelTarget.revision !== task.revision
      || (!isOperatorTaskActive(task) && !isWaitingConfirm)) {
      setCancelTarget(null);
      setTargetChanged('Tác vụ đã thay đổi hoặc phiên đăng nhập đã đổi. Hãy làm mới trạng thái trước khi thử lại.');
      return;
    }
    setCancelTarget(null);
    setTargetChanged('');
    onCancel();
  };

  return (
    <section
      aria-label="Tiến trình lập lộ trình"
      className={cn(
        'flex w-full flex-col gap-4 rounded-2xl border border-primary/20 bg-card/90 p-4 sm:p-5 shadow-sm backdrop-blur-md',
        embedded && 'max-w-3xl',
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <unifiedWorkspaceActions.roadmap.Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {task.proposal?.title
                || (task.kind === 'ARCHIVE_CREATED_PLAN'
                  ? 'Lưu trữ lộ trình đã tạo'
                  : task.kind === 'EDIT_OWNED_ROADMAP'
                    ? 'Chỉnh sửa My Roadmap'
                    : 'Đề xuất My Roadmap')}
            </h3>
            {task.reviewedGoal && (
              <p className="truncate text-xs text-muted-foreground">Mục tiêu: {task.reviewedGoal}</p>
            )}
          </div>
        </div>
        <span
          role="status"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
            isWaitingConfirm && 'bg-warning/15 text-warning',
            isExecuting && 'bg-primary/10 text-primary',
            showCompleteBanner && 'bg-success/15 text-success',
            !isWaitingConfirm && !isExecuting && !showCompleteBanner && 'bg-secondary text-secondary-foreground',
          )}
        >
          {isExecuting && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {resolvedStatusLabel}
        </span>
      </div>

      <InferenceRecoveryStatus recovery={task.harness?.inferenceRecovery} />
      {(targetChanged || commandError) && (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">
            {targetChanged || commandError}
          </AlertDescription>
        </Alert>
      )}

      {/* Clarification & inline message history inside task */}
      {isWaitingInput && (
        <div role="region" aria-label="Bổ sung thông tin lộ trình" className="grid gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs text-foreground">
          <p className="font-medium text-primary">Cần bổ sung thông tin</p>
          <p className="leading-relaxed">
            {task.question || 'Trợ lý cần thêm thông tin để chọn đúng Skill công khai. Hãy trả lời bên dưới để tạo bản xem trước.'}
          </p>
          {onSubmitInput && (
            <form
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
              onSubmit={(event) => {
                event.preventDefault();
                const trimmed = clarificationReply.trim();
                if (!trimmed || busy || pending) return;
                onSubmitInput(trimmed);
                setClarificationReply('');
              }}
            >
              <input
                type="text"
                aria-label="Trả lời câu hỏi làm rõ"
                value={clarificationReply}
                disabled={busy || pending}
                onChange={(event) => setClarificationReply(event.target.value)}
                placeholder="Nhập câu trả lời trực tiếp..."
                className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-xs text-foreground"
              />
              <div className="flex flex-wrap gap-1.5">
                <Button type="submit" size="sm" disabled={busy || pending || !clarificationReply.trim()} loading={busy}>
                  Gửi trả lời
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || pending}
                  onClick={() => {
                    onSubmitInput('Bạn tự đề xuất hợp lý dựa trên catalog công khai giúp tôi.');
                    setClarificationReply('');
                  }}
                >
                  Tự đề xuất hợp lý
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {task.executionMode === 'OPERATOR' && task.toolTrace.length > 0 && (
        <details className="rounded-xl border border-border/60 bg-muted/15 px-3.5 py-2.5 text-xs">
          <summary className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
            <Layers className="size-3.5 text-primary" aria-hidden="true" />
            <span>Các bước đã kiểm tra ({task.toolTrace.length})</span>
          </summary>
          <ol className="mt-2.5 grid gap-1.5 border-t border-border/40 pt-2.5 text-muted-foreground">
            {task.toolTrace.map((trace, index) => (
              <li key={`${index}-${trace.name}`}>{operatorTraceSummary(trace)}</li>
            ))}
          </ol>
        </details>
      )}

      {/* Executing progress */}
      {isExecuting && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {task.status === 'APPLY_QUEUED' || task.status === 'VERIFYING'
              ? 'Đang tạo My Roadmap và kiểm tra dữ liệu thực tế...'
              : 'AI đang đối chiếu catalog công khai và chuẩn bị bản xem trước...'}
          </span>
          {isOperatorTaskActive(task) && (
            <Button type="button" size="sm" variant="outline" disabled={busy || pending || !actorId} onClick={() => { setTargetChanged(''); setCancelTarget(actorId ? { actorId, taskId: task.taskId, revision: task.revision } : null); }}>
              Dừng yêu cầu
            </Button>
          )}
        </div>
      )}

      {/* Proposal section */}
      {task.proposal && (
        <div className="grid gap-3.5">
          {task.proposal.append && (
            <Alert>
              <AlertTitle>{task.proposal.append.title} · phiên bản {task.proposal.append.revision}</AlertTitle>
              <AlertDescription className="grid gap-2 text-xs">
                <p>Skill công khai: <strong>{task.proposal.append.skillTitle}</strong></p>
                <p>
                  Sẽ thêm {task.proposal.append.addedItems.length} mục.
                  {task.proposal.append.skippedExistingCount > 0
                    ? ` ${task.proposal.append.skippedExistingCount} mục đã có sẵn được giữ nguyên.`
                    : ' Không có mục trùng.'}
                </p>
                <ul className="grid gap-1 border-t border-border/40 pt-2">
                  {task.proposal.append.addedItems.map((item) => (
                    <li key={item.itemId}><strong>{item.title}</strong> · {item.groupTitle}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {task.proposal.edit && <EditPreviewBlock edit={task.proposal.edit} dataset={dataset} labels={previewLabels}
            groupLabels={previewGroupLabels} previewIdentityReady={itemReorderPreviewReady} />}

          {task.proposal.structureEdit && (() => {
            const structureEdit = task.proposal.structureEdit;
            const previewMetadata = resolveRoadmapPreviewMetadata({
              documentData: structureEdit.resultingDocument,
              dataset,
              previewLabels,
              previewResolutions,
            });
            const groupTitle = (id: string) => structureEdit.resultingDocument.groups.find((group) => group.id === id)?.title
              ?? 'giai đoạn đã chọn';
            return (
              <div className="grid gap-3">
                <Alert variant="info">
                  <AlertTitle>
                    {structureEdit.title} · {showCompleteBanner
                      ? `phiên bản ${outcome && 'committedRevision' in outcome ? outcome.committedRevision : structureEdit.sourceRevision} (Cấu trúc đã cập nhật)`
                      : isChangedAfterApply
                        ? 'Cấu trúc đã cập nhật; có thay đổi sau đó'
                        : isWaitingConfirm
                          ? `phiên bản ${structureEdit.sourceRevision} (Bản xem trước, chưa lưu)`
                          : 'Đề xuất cập nhật cấu trúc'}
                  </AlertTitle>
                  <AlertDescription className="grid gap-2 text-xs">
                    <ul aria-label="Thay đổi cấu trúc My Roadmap" className="grid gap-1">
                      {structureEdit.changes.map((change, idx) => (
                        <li key={`${change.kind}-${idx}`}>
                          {change.kind === 'GROUP_ADD' ? `Thêm giai đoạn mới: "${change.title}"`
                            : change.kind === 'GROUP_RENAME' ? `Đổi tên giai đoạn thành "${change.title}"`
                              : change.kind === 'GROUP_MOVE' ? `Sắp xếp lại vị trí giai đoạn "${groupTitle(change.groupId)}"`
                                : change.kind === 'GROUP_REMOVE_EMPTY' ? 'Xóa một giai đoạn trống'
                                  : `Chuyển "${previewLabels[change.placementId] ?? 'mục học'}" sang giai đoạn "${
                                    change.groupRef.kind === 'EXISTING' ? groupTitle(change.groupRef.id) : change.groupRef.id
                                  }"`}
                        </li>
                      ))}
                    </ul>
                    {Boolean(structureEdit.warnings?.length) && (
                      <ul className="list-inside list-disc text-muted-foreground">
                        {structureEdit.warnings?.map((warning, idx) => (
                          <li key={`${warning.code}-${idx}`}>{warning.reason}</li>
                        ))}
                      </ul>
                    )}
                  </AlertDescription>
                </Alert>
                <div className="rounded-xl border border-border/70 bg-card/60 p-3.5 text-sm">
                  <p className="mb-2 font-medium text-foreground">
                    {showCompleteBanner || isChangedAfterApply ? 'Cấu trúc sau chỉnh sửa' : 'Bản xem trước sau chỉnh sửa'} ({structureEdit.resultingDocument.groups.length} giai đoạn · {structureEdit.resultingDocument.placements.length} mục)
                  </p>
                  <PersonalRoadmapGraph
                    document={structureEdit.resultingDocument}
                    labels={previewMetadata.labels}
                    savedPlacementIds={new Set(structureEdit.resultingDocument.placements.map((placement) => placement.id))}
                    resolutions={previewMetadata.resolutions}
                    onOpen={onOpenPreviewItem ?? (() => undefined)}
                    layout="sections"
                    preview
                  />
                </div>
              </div>
            );
          })()}

          {Boolean(task.proposal.itemPruning?.removedItems.length) && (
            <Alert variant="info">
              <AlertTitle>Mục đã bỏ theo yêu cầu</AlertTitle>
              <AlertDescription>
                <ul className="list-inside list-disc">
                  {task.proposal.itemPruning?.removedItems.map(item => <li key={item.itemId}>{item.title}</li>)}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {task.proposal.composition && (
            <Alert variant="info">
              <AlertTitle>{compositionTitle}</AlertTitle>
              <AlertDescription className="grid gap-1.5 text-xs">
                <p>
                  Bao gồm {task.proposal.composition.coverage.includedItems} mục từ{' '}
                  {task.proposal.composition.coverage.sourceRoadmapCount} lộ trình công khai
                  {task.proposal.composition.coverage.preservedRelations > 0
                    ? ` · ${task.proposal.composition.coverage.preservedRelations} liên kết tiên quyết gợi ý`
                    : ''}.
                </p>
                {Boolean(task.proposal.composition.warnings.length) && (
                  <ul className="list-inside list-disc text-muted-foreground">
                    {task.proposal.composition.warnings.slice(0, 6).map((warning, idx) => (
                      <li key={`${warning.code}-${idx}`}>{warning.reason}</li>
                    ))}
                  </ul>
                )}
              </AlertDescription>
            </Alert>
          )}

          {task.kind === 'GOAL_TO_SKILLS' && !task.proposal.append && (
            <RoadmapProposalEditor
              title={activeTitle}
              selectedSkills={activeSkills}
              proposalTitle={task.proposal.title}
              proposalSkillIds={task.proposal.skillRoadmapIds}
              skillLimit={capabilities?.bounds.skills ?? 3}
              canEdit={canEditProposal && Boolean(onEditProposal)}
              busy={busy}
              dataset={dataset}
              documentData={task.proposal.composition?.document ?? task.proposal.document}
              hideSkillsSection={Boolean(task.proposal.composition)}
              previewLabels={previewLabels}
              previewResolutions={previewResolutions}
              previewSourceRoadmapIds={task.proposal.composition?.publicSources.roadmapIds ?? []}
              previewCatalogComplete={previewCatalogComplete}
              reasonClaims={task.proposal.reasonClaims}
              onEdit={onEditProposal ?? (() => undefined)}
              onSaveProposal={onReviseProposal}
              onOpenPreviewItem={onOpenPreviewItem ?? (() => undefined)}
            />
          )}

          {task.proposal.archive && (
            <Alert variant="warning">
              <AlertTitle>Xác nhận lưu trữ lộ trình đã tạo</AlertTitle>
              <AlertDescription className="text-xs">
                <p>{task.proposal.archive.title} · phiên bản {task.proposal.archive.revision}</p>
                <p className="mt-1">Lộ trình có thể được khôi phục bất kỳ lúc nào từ danh sách đã lưu trữ.</p>
              </AlertDescription>
            </Alert>
          )}

          {isWaitingConfirm && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
              {capabilities && !capabilities.allowApply ? (
                <p role="status" className="w-full text-xs text-muted-foreground">
                  {task.kind === 'ARCHIVE_CREATED_PLAN'
                    ? 'Hiện chưa thể lưu trữ lộ trình. Bạn hãy thử lại sau.'
                    : 'Hiện chưa thể lưu vào My Roadmap. Bạn hãy thử lại sau.'}
                </p>
              ) : (
                <span className="text-xs text-muted-foreground">Thay đổi chỉ được lưu khi bạn xác nhận.</span>
              )}
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <Button type="button" variant="outline" size="sm" disabled={busy || pending || !actorId} onClick={() => { setTargetChanged(''); setCancelTarget(actorId ? { actorId, taskId: task.taskId, revision: task.revision } : null); }}>
                  Hủy đề xuất
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRefresh}>
                  <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
                  Làm mới
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={task.proposal.edit?.operation.kind === 'REMOVE_PLACEMENTS' || task.proposal.edit?.operation.kind === 'ITEM_REMOVE' ? 'destructive' : 'default'}
                  disabled={
                    busy || pending || taskLookupTerminal || !actorId
                    || !canConfirmOperatorTask(task, capabilities?.allowApply === true)
                    || !itemReorderPreviewReady
                    || (task.kind === 'GOAL_TO_SKILLS' && !task.proposal.append && (!previewCatalogComplete || proposalEdited))
                  }
                  loading={busy}
                  onClick={() => {
                    const target = operatorConfirmationTarget(task, actorId);
                    if (!target) return;
                    setTargetChanged('');
                    setConfirmationTarget(target);
                  }}
                >
                  <CheckCircle2 className="mr-1.5 size-4" aria-hidden="true" />
                  {task.proposal.structureEdit
                    ? editConfirmationLabels.EDIT_COMPOSED_STRUCTURE
                    : task.proposal.edit
                      ? editConfirmationLabels[task.proposal.edit.operation.kind]
                      : task.proposal.append
                        ? 'Xác nhận thêm Skill'
                        : task.kind === 'ARCHIVE_CREATED_PLAN'
                          ? 'Xác nhận lưu trữ'
                          : 'Xác nhận và lưu lộ trình'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Completed */}
      {showCompleteBanner && planId && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/10 p-3.5 text-sm text-foreground">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {task.kind === 'ARCHIVE_CREATED_PLAN'
                ? 'Đã lưu trữ lộ trình an toàn.'
                : task.kind === 'EDIT_OWNED_ROADMAP' || task.proposal?.append
                  ? 'Đã cập nhật My Roadmap.'
                  : 'Đã lưu và xác minh My Roadmap mới.'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {task.kind !== 'ARCHIVE_CREATED_PLAN' && (
              <Button asChild size="sm" className="rounded-xl">
                <Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>
                  Mở My Roadmap <ArrowRight className="ml-1.5 size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
            {task.kind === 'GOAL_TO_SKILLS' && !task.proposal?.append && onArchive && capabilities?.supportedKinds?.includes('ARCHIVE_CREATED_PLAN') && (
              <Button type="button" size="sm" variant="outline" disabled={busy || taskLookupTerminal} onClick={() => onArchive(task.taskId)}>
                Lưu trữ lộ trình đã tạo
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Mutually exclusive post-apply changed / recovery / terminal alert */}
      {!showCompleteBanner && (isChangedAfterApply || needsRecovery || Boolean(outcome)) && (
        <Alert variant="warning">
          <AlertTitle>
            {isChangedAfterApply
              ? (isLearningChangedAfterApply
                  ? 'Đã áp dụng và tiến độ học tập đã cập nhật sau đó'
                  : 'Đã áp dụng nhưng dữ liệu đã thay đổi sau đó')
              : needsRecovery
                ? 'Chưa xác minh đầy đủ kết quả'
                : isOutsideScope
                  ? 'Mục tiêu ngoài phạm vi catalog công khai'
                  : 'Yêu cầu chưa lưu lộ trình'}
          </AlertTitle>
          <AlertDescription className="space-y-2.5 text-xs">
            <p>
              {needsRecovery && completeReadback
                ? 'Chưa xác minh đầy đủ kết quả thao tác. Hãy kiểm tra trạng thái để xác minh an toàn.'
                : effectiveOutcomeMessage}
            </p>
            {isChangedAfterApply && planId && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>Mở lộ trình đã lưu</Link>
              </Button>
            )}
            {!needsRecovery && isOutsideScope && onChooseSuggestion && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['Tôi muốn học SQL cơ bản', 'Tôi muốn học Python phân tích dữ liệu'].map((sample) => (
                  <Button key={sample} type="button" size="sm" variant="outline" onClick={() => onChooseSuggestion(sample)}>
                    {sample}
                  </Button>
                ))}
              </div>
            )}
            {needsRecovery && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-muted-foreground">
                  {recoveryExhausted ? 'Đã tạm dừng tự kiểm tra; bạn có thể tra cứu lại thủ công.' : 'Đang kiểm tra kết quả để xác minh an toàn.'}
                </span>
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onRefresh}>
                  Kiểm tra trạng thái lại
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy || pending || taskLookupTerminal} onClick={onRecover}>
                  Tiếp tục kiểm tra an toàn
                </Button>
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}
      <ConfirmDialog
        isOpen={!!confirmationTarget}
        onClose={() => setConfirmationTarget(null)}
        title={task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Xác nhận lưu trữ lộ trình?' : task.kind === 'EDIT_OWNED_ROADMAP' ? 'Xác nhận cập nhật My Roadmap?' : 'Xác nhận lưu My Roadmap?'}
        message={task.proposal ? `NexEdu sẽ áp dụng đúng bản đề xuất “${task.proposal.title ?? activeTitle}” phiên bản ${task.proposal.revision} đã hiển thị. Hãy kiểm tra nội dung trước khi tiếp tục.` : 'Hãy kiểm tra bản đề xuất trước khi tiếp tục.'}
        confirmLabel={applyConfirmLabel}
        onConfirm={confirmProposal}
      />
      <ConfirmDialog
        isOpen={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title="Dừng tác vụ này?"
        message="NexEdu sẽ gửi yêu cầu dừng cho đúng tác vụ đang hiển thị. Nếu trạng thái đã đổi, yêu cầu sẽ không được gửi."
        confirmLabel="Dừng tác vụ"
        onConfirm={confirmCancel}
      />
    </section>
  );
}
