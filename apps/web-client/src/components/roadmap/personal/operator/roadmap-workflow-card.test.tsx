import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { OperatorTaskView } from '@lms/types';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';

function renderOwnerEdit(
  operation: unknown,
  previewLabels: Record<string, string> = {},
  previewGroupLabels: Record<string, string> = {},
  previewEditIdentityReady = false,
) {
  const task = {
    taskId: '11111111-1111-4111-8111-111111111111', revision: 3, kind: 'EDIT_OWNED_ROADMAP',
    status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
    proposal: { operationId: '22222222-2222-4222-8222-222222222222', revision: 1, recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64), operationStatus: 'DRAFT', title: 'Backend roadmap', skillRoadmapIds: [],
      edit: { kind: 'EDIT_OWNED_ROADMAP', planId: '33333333-3333-4333-8333-333333333333', title: 'Backend roadmap',
        status: 'ACTIVE', revision: 8, operation } },
    toolTrace: [],
  } as unknown as OperatorTaskView;
  return renderToStaticMarkup(
    <RoadmapWorkflowCard task={task} actorId="learner-1" capabilities={{ enabled: true, allowApply: true } as never}
      catalog={{ dataset: { items: [{ id: 'item.docker', title: 'Docker images' }],
        roadmaps: [{ id: 'roadmap.backend', groups: [{ id: 'group.container', title: 'Containers' }] }] } as never }}
      previewLabels={previewLabels} previewGroupLabels={previewGroupLabels} previewEditIdentityReady={previewEditIdentityReady}
      busy={false} pending={false} onReviseProposal={() => undefined}
      onConfirm={() => undefined} onCancel={() => undefined} onRecover={() => undefined} onRefresh={() => undefined} />,
  );
}

describe('RoadmapWorkflowCard V2 owner previews', () => {
  it('shows the exact added item, target group, position, and explicit confirmation action', () => {
    const task = {
      taskId: '11111111-1111-4111-8111-111111111111',
      revision: 3,
      kind: 'EDIT_OWNED_ROADMAP',
      status: 'WAITING_CONFIRMATION',
      executionMode: 'OPERATOR',
      proposal: {
        operationId: '22222222-2222-4222-8222-222222222222',
        revision: 1,
        recipeHash: 'a'.repeat(64),
        effectiveHash: 'b'.repeat(64),
        operationStatus: 'DRAFT',
        title: 'Backend roadmap',
        skillRoadmapIds: [],
        edit: {
          kind: 'EDIT_OWNED_ROADMAP',
          planId: '33333333-3333-4333-8333-333333333333',
          title: 'Backend roadmap',
          status: 'ACTIVE',
          revision: 8,
          operation: {
            kind: 'ITEM_ADD',
            noOp: false,
            addedPlacement: {
              placementId: 'placement.docker',
              itemId: 'item.docker',
              groupId: 'group.container',
              order: 2,
              importance: 'RECOMMENDED',
              context: 'Practice image builds',
            },
          },
        },
      },
      toolTrace: [],
    } as unknown as OperatorTaskView;
    const html = renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={task}
        actorId="learner-1"
        capabilities={{ enabled: true, allowApply: true } as never}
        catalog={{ dataset: {
          items: [{ id: 'item.docker', title: 'Docker images' }],
          roadmaps: [{ id: 'roadmap.backend', groups: [{ id: 'group.container', title: 'Containers' }] }],
        } as never }}
        busy={false}
        pending={false}
        onReviseProposal={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
        onRecover={() => undefined}
        onRefresh={() => undefined}
      />,
    );

    expect(html).toContain('Docker images');
    expect(html).toContain('Containers');
    expect(html).toContain('vị trí 3');
    expect(html).toContain('Practice image builds');
    expect(html).toContain('Xác nhận thêm mục');
  });

  it('shows exact V2 removals and retained progress before confirmation', () => {
    const html = renderOwnerEdit({ kind: 'ITEM_REMOVE', noOp: false,
      removedPlacements: [{ placementId: 'placement.docker', itemId: 'item.docker', private: false,
        groupId: 'group.container', order: 1, importance: 'OPTIONAL', contextLength: 12 }],
      removedRelations: [], removedChoiceCandidates: [], archivedResourceSelections: [], orderChanges: [],
      learningRetention: { contextNotesRetained: 1, existingNotesRetained: 2, cursorWillBeFiltered: false,
        skippedPlacementsWillBeFiltered: 0, selectedChoicesWillBeFiltered: 0, globalCanonicalProgressPreserved: true } });

    expect(html).toContain('Docker images');
    expect(html).toContain('Containers');
    expect(html).toContain('vị trí 2');
    expect(html).toContain('1 ghi chú bối cảnh');
    expect(html).toContain('2 ghi chú hiện có');
    expect(html).toContain('Xác nhận xóa mục');
  });

  it('shows V2 item update values and the exact reorder order', () => {
    const update = renderOwnerEdit({ kind: 'ITEM_UPDATE', noOp: false, placementId: 'placement.private',
      importanceChanged: true, contextChanged: true,
      before: { importance: 'OPTIONAL', contextLength: 6, privateTitleChanged: false, privateDescriptionLength: 0 },
      after: { importance: 'REQUIRED', contextLength: 14, privateTitleChanged: true, privateDescriptionLength: 0,
        context: 'Practice daily', privateTitle: 'Updated local topic' } }, { 'placement.private': 'Local topic · Backend · vị trí 2' });
    expect(update).toContain('Tùy chọn → Bắt buộc');
    expect(update).toContain('Practice daily');
    expect(update).toContain('Updated local topic');
    expect(update).toContain('Xác nhận cập nhật mục');

    const reorder = renderOwnerEdit({ kind: 'ITEM_REORDER', noOp: false, groupId: 'group.container',
      before: [{ placementId: 'placement.a', order: 0 }, { placementId: 'placement.b', order: 1 }],
      after: [{ placementId: 'placement.b', order: 0 }, { placementId: 'placement.a', order: 1 }] },
    { 'placement.a': 'Docker basics', 'placement.b': 'Images' }, { 'group.container': 'Containers' }, true);
    expect(reorder).toContain('Nhóm: Containers');
    expect(reorder).toContain('Docker basics');
    expect(reorder).toContain('Xác nhận sắp xếp mục');
  });

  it('blocks reorder confirmation and hides generic labels until the exact target read resolves names', () => {
    const html = renderOwnerEdit({ kind: 'ITEM_REORDER', noOp: false, groupId: 'group.container',
      before: [{ placementId: 'placement.secret', order: 7 }],
      after: [{ placementId: 'placement.secret', order: 6 }] });

    expect(html.match(/role="alert"/g)).toHaveLength(2);
    expect(html).not.toContain('Mục học đã chọn');
    expect(html).not.toContain('placement.secret');
    const confirmStart = html.lastIndexOf('<button');
    const confirmEnd = html.indexOf('</button>', confirmStart);
    expect(html.slice(confirmStart, confirmEnd)).toContain('disabled=""');
  });
});
