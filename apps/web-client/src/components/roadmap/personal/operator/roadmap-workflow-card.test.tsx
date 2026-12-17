import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { OperatorTaskView } from '@lms/types';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';
import { resolveRoadmapPreviewMetadata } from './roadmap-proposal-editor';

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
  it.each([true, false])('prefers the prepared Item origin only when current catalog membership matches (%s)', (originContainsItem) => {
    const metadata = resolveRoadmapPreviewMetadata({
      documentData: { groups: [], placements: [{ id: 'p-http', ref: { kind: 'CANONICAL', itemId: 'http' },
        origin: { roadmapId: 'roadmap.nodejs', placementId: 'node.http', prerequisites: [] } }], privateItems: [] } as never,
      dataset: { items: [{ id: 'http', title: 'HTTP' }], roadmaps: [
        { id: 'roadmap.android', slug: 'android', status: 'SUPPORTED', placements: [{ itemId: 'http' }] },
        { id: 'roadmap.nodejs', slug: 'nodejs', status: 'SUPPORTED', placements: originContainsItem ? [{ itemId: 'http' }] : [] },
      ] } as never,
      previewLabels: {}, previewResolutions: [],
    });
    expect(metadata.resolutions[0]?.href).toBe(`/roadmaps/${originContainsItem ? 'nodejs' : 'android'}/items/http`);
  });

  it('keeps cached canonical titles, hides unresolved IDs, and leaves private items unlinked', () => {
    const metadata = resolveRoadmapPreviewMetadata({
      documentData: {
        groups: [{ id: 'group', title: 'Backend' }],
        placements: [
          { id: 'p-missing', groupId: 'group', order: 0, ref: { kind: 'CANONICAL', itemId: 'item.missing' }, importance: 'REQUIRED', context: 'Chủ đề item.missing' },
          { id: 'p-cached', groupId: 'group', order: 1, ref: { kind: 'CANONICAL', itemId: 'item.cached' }, importance: 'OPTIONAL', context: '' },
          { id: 'p-private', groupId: 'group', order: 2, ref: { kind: 'PRIVATE', privateItemId: 'private.note' }, importance: 'OPTIONAL', context: '' },
        ],
        relations: [], branches: [], choiceSets: [],
        privateItems: [{ id: 'private.note', title: 'Ghi chú của bạn', description: 'Nội dung riêng tư.' }],
      } as never,
      dataset: null,
      previewLabels: { 'p-missing': 'Chủ đề item.missing' },
      previewResolutions: [
        { itemId: 'item.missing', state: 'UNAVAILABLE', title: 'Chủ đề item.missing', href: '/roadmaps/old/items/item.missing' },
        { itemId: 'item.cached', state: 'AVAILABLE', title: 'Cached HTTP overview', href: 'https://example.test/private' },
      ],
    });

    expect(metadata.labels).toEqual({
      'p-missing': 'Chủ đề chuẩn chưa xác minh',
      'p-cached': 'Cached HTTP overview',
      'p-private': 'Ghi chú của bạn',
    });
    expect(metadata.resolutions.find((resolution) => resolution.itemId === 'item.missing')).not.toHaveProperty('href');
    expect(metadata.resolutions.find((resolution) => resolution.itemId === 'item.cached')).not.toHaveProperty('href');
    expect(metadata.resolutions.map((resolution) => resolution.itemId)).toEqual(['item.missing', 'item.cached']);
  });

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

  it('renders V3 composed roadmap preview and EDIT_COMPOSED_STRUCTURE preview with PersonalRoadmapGraph', () => {
    const composedTask = {
      taskId: '11111111-1111-4111-8111-111111111111',
      revision: 2,
      kind: 'GOAL_TO_SKILLS',
      status: 'WAITING_CONFIRMATION',
      executionMode: 'OPERATOR',
      proposal: {
        operationId: '22222222-2222-4222-8222-222222222222',
        revision: 1,
        recipeHash: 'a'.repeat(64),
        effectiveHash: 'b'.repeat(64),
        operationStatus: 'DRAFT',
        title: 'Backend Transition',
        skillRoadmapIds: [],
        composition: {
          kind: 'COMPOSED_ROADMAP',
          title: 'Backend Transition',
          document: {
            groups: [{ id: 'g-1', title: 'Nền tảng API', order: 0 }],
            placements: [{ id: 'p-1', groupId: 'g-1', order: 0, ref: { kind: 'CANONICAL', itemId: 'item.http' }, importance: 'REQUIRED', context: '' }],
            relations: [],
            branches: [],
            choiceSets: [],
            privateItems: [],
          },
          publicSources: { roadmapIds: ['roadmap.backend', 'roadmap.api'], itemIds: ['item.http'] },
          warnings: [],
          coverage: { requestedItems: 1, includedItems: 1, sourceRoadmapCount: 2, preservedRelations: 0 },
        },
      },
      toolTrace: [],
    } as unknown as OperatorTaskView;

    const renderComposed = (allowApply: boolean) => renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={composedTask}
        actorId="learner-1"
        capabilities={{ enabled: true, allowApply, bounds: { skills: 3 } } as never}
        catalog={{ dataset: {
          items: [{ id: 'item.http', title: 'HTTP Basics' }],
          roadmaps: [
            { id: 'roadmap.backend', status: 'SUPPORTED', slug: 'backend', title: 'Backend', groups: [], placements: [{ itemId: 'item.http' }], coverageManifest: { requirements: [] } },
            { id: 'roadmap.api', status: 'SUPPORTED', slug: 'api', title: 'API', groups: [], coverageManifest: { requirements: [] } },
          ],
        } as never }}
        previewLabels={{}}
        previewCatalogComplete
        busy={false}
        pending={false}
        onEditProposal={() => undefined}
        onReviseProposal={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
        onRecover={() => undefined}
        onRefresh={() => undefined}
      />,
    );
    const composedHtml = renderComposed(true);
    const confirmButton = (html: string) => html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Xác nhận và lưu lộ trình<\/button>/)?.[0];
    expect(confirmButton(composedHtml)).toBeDefined();
    expect(confirmButton(composedHtml)).not.toContain('disabled=""');
    const blocked = renderComposed(false);
    expect(confirmButton(blocked)).toContain('disabled=""');
    expect(blocked).not.toMatch(/môi trường|cấp phép/);
    expect(composedHtml).toContain('Bản xem trước lộ trình ghép (chưa lưu)');
    expect(composedHtml).toContain('1 mục từ 2 lộ trình công khai');
    expect(composedHtml).toContain('HTTP Basics');
    expect(composedHtml).toContain('href="/roadmaps/backend/items/item.http"');
    expect(composedHtml).not.toContain('Chủ đề item.http');
    expect(composedHtml).not.toContain('Skill được chọn (tối đa');

    const renderCompleted = (append = false) => renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={{ ...composedTask, status: 'COMPLETED', ...(append ? { proposal: {
          ...composedTask.proposal, composition: undefined, append: { title: 'Backend', addedItems: [] },
        } as never } : {}), outcome: {
          kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: 'plan-1', committedRevision: 1, currentRevision: 1,
        } }}
        actorId="learner-1"
        capabilities={{ enabled: true, allowApply: true, supportedKinds: ['ARCHIVE_CREATED_PLAN'], bounds: { skills: 3 } } as never}
        onArchive={() => undefined}
        catalog={{ dataset: {
          items: [{ id: 'item.http', title: 'HTTP Basics' }],
          roadmaps: [{ id: 'roadmap.backend', status: 'SUPPORTED', slug: 'backend', title: 'Backend', groups: [], placements: [{ itemId: 'item.http' }], coverageManifest: { requirements: [] } }],
        } as never }}
        previewLabels={{}}
        previewCatalogComplete
        outcomeMessage="Đã lưu và xác minh My Roadmap mới."
        busy={false}
        pending={false}
        onEditProposal={() => undefined}
        onReviseProposal={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
        onRecover={() => undefined}
        onRefresh={() => undefined}
      />,
    );
    const completedHtml = renderCompleted();
    expect(completedHtml).toContain('Lưu trữ lộ trình đã tạo');
    expect(renderCompleted(true)).not.toContain('Lưu trữ lộ trình đã tạo');
    expect(completedHtml).toContain('Lộ trình ghép đã lưu và xác minh');
    expect(completedHtml).not.toContain('Bản xem trước lộ trình ghép (chưa lưu)');

    const structureEditTask = {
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
        title: 'Backend Transition',
        skillRoadmapIds: [],
        structureEdit: {
          kind: 'EDIT_COMPOSED_STRUCTURE',
          planId: '33333333-3333-4333-8333-333333333333',
          title: 'Backend Transition',
          sourceRevision: 1,
          sourceDocumentHash: 'c'.repeat(64),
          resultingDocumentHash: 'd'.repeat(64),
          previewHash: 'e'.repeat(64),
          changes: [{ kind: 'GROUP_ADD', key: 'stage-2', title: 'Thực hành hệ thống' }],
          resultingDocument: {
            groups: [
              { id: 'g-1', title: 'Nền tảng API', order: 0 },
              { id: 'g-2', title: 'Thực hành hệ thống', order: 1 },
            ],
            placements: [{ id: 'p-1', groupId: 'g-1', order: 0, ref: { kind: 'CANONICAL', itemId: 'item.http' }, importance: 'REQUIRED', context: '' }],
            relations: [],
            branches: [],
            choiceSets: [],
            privateItems: [],
          },
        },
      },
      toolTrace: [],
    } as unknown as OperatorTaskView;

    const structureCard = (task: OperatorTaskView) => (
      <RoadmapWorkflowCard
        task={task}
        actorId="learner-1"
        capabilities={{ enabled: true, allowApply: true } as never}
        catalog={{ dataset: {
          items: [{ id: 'item.http', title: 'HTTP Basics' }],
          roadmaps: [{ id: 'roadmap.backend', slug: 'backend', status: 'SUPPORTED', placements: [{ itemId: 'item.http' }] }],
        } as never }}
        previewCatalogComplete
        busy={false}
        pending={false}
        onReviseProposal={() => undefined}
        onConfirm={() => undefined}
        onCancel={() => undefined}
        onRecover={() => undefined}
        onRefresh={() => undefined}
      />
    );
    const structHtml = renderToStaticMarkup(structureCard(structureEditTask));
    expect(structHtml).toContain('Thêm giai đoạn mới: &quot;Thực hành hệ thống&quot;');
    expect(structHtml).toContain('Xác nhận cập nhật cấu trúc My Roadmap');
    expect(structHtml).toContain('Thực hành hệ thống');
    expect(structHtml).toContain('HTTP Basics');
    expect(structHtml).toContain('href="/roadmaps/backend/items/item.http"');
    expect(structHtml).not.toContain('Chủ đề item.http');
    const savedStructureHtml = renderToStaticMarkup(structureCard({ ...structureEditTask,
      status: 'COMPLETED', outcome: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
        planId: '33333333-3333-4333-8333-333333333333', committedRevision: 2, currentRevision: 2 } }));
    expect(savedStructureHtml).not.toContain('Bản xem trước, chưa lưu');
    expect(savedStructureHtml).toContain('Cấu trúc đã cập nhật');
  });
});
