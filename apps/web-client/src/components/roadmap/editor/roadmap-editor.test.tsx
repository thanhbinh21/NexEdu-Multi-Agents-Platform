import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapAdminState, RoadmapDataset } from '@lms/types';
import { RoadmapEditor } from './roadmap-editor';
import { makeRoadmapEditorRow, RoadmapEditorField, RoadmapEditorRecordFields } from './roadmap-editor-form';

const sampleDataset: RoadmapDataset = {
  id: 'nexedu-roadmaps',
  sources: [
    {
      id: 'src-1',
      title: 'Official Docs',
      publisher: 'Org',
      url: 'https://example.com/docs',
      version: '1.0',
      accessedAt: '2026-01-01',
      useBasis: 'Reference',
      language: 'en',
    },
  ],
  resources: [
    {
      id: 'res-1',
      sourceId: 'src-1',
      title: 'Documentation Guide',
      origin: 'EXTERNAL',
      access: 'FREE',
      kind: 'DOCUMENTATION',
      language: 'en',
      level: 'BEGINNER',
      reviewStatus: 'REVIEWED',
    },
    {
      id: 'res-2',
      sourceId: 'src-1',
      title: 'Draft Tutorial',
      origin: 'EXTERNAL',
      access: 'FREE',
      kind: 'TUTORIAL',
      language: 'en',
      level: 'INTERMEDIATE',
      reviewStatus: 'PENDING',
    },
  ],
  itemResourceMappings: [
    { itemId: 'item-1', resourceId: 'res-1', outcomeIds: ['out-1'], status: 'REVIEWED', supports: 'Core explanation' },
    { itemId: 'item-2', resourceId: 'res-2', outcomeIds: ['out-2'], status: 'PENDING', supports: 'Core explanation' },
  ],
  items: [
    {
      id: 'item-1',
      title: 'TypeScript Basics',
      summary: 'Learn static typing with TypeScript',
      content: {
        scope: 'Core syntax and basic types',
        inScope: ['primitive types', 'interfaces'],
        outOfScope: ['compiler internals'],
        outcomes: [{ id: 'out-1', description: 'Declare typed variables' }],
        coreIdeas: [{ id: 'idea-1', title: 'Static types catch bugs early', explanation: 'TypeScript checks code at compile time', sourceIds: ['src-1'], outcomeIds: ['out-1'] }],
        sourceIds: ['src-1'],
      },
      provenance: {
        derivation: 'NEXEDU_AUTHORED',
        topic: 'Programming',
        sourceIds: ['src-1'],
        accessedAt: '2026-01-01',
        sourceRevision: 'v1.0',
        editorId: 'actor-admin',
      },
    },
    {
      id: 'item-2',
      title: 'Node.js Fundamentals',
      summary: 'Understand asynchronous JavaScript runtime',
      content: {
        scope: 'Event loop and modules',
        inScope: ['event loop', 'fs module'],
        outOfScope: ['C++ addons'],
        outcomes: [{ id: 'out-2', description: 'Build an HTTP server' }],
        coreIdeas: [{ id: 'idea-2', title: 'Non-blocking I/O', explanation: 'Node uses an event loop', sourceIds: ['src-1'], outcomeIds: ['out-2'] }],
        sourceIds: ['src-1'],
      },
      provenance: {
        derivation: 'NEXEDU_AUTHORED',
        topic: 'Backend',
        sourceIds: ['src-1'],
        accessedAt: '2026-01-01',
        sourceRevision: 'v1.0',
        editorId: 'actor-admin',
      },
    },
  ],
  roadmaps: [
    {
      id: 'roadmap-backend',
      slug: 'backend',
      title: 'Backend Developer',
      description: 'Comprehensive backend engineering path',
      kind: 'ROLE_BASED',
      status: 'SUPPORTED',
      scope: {
        audience: 'Backend engineers',
        inScope: ['node', 'databases'],
        outOfScope: ['mobile'],
        entryAssumptions: ['basics of programming'],
        outcomes: [],
      },
      groups: [{ id: 'grp-1', title: 'Core Foundations', order: 0 }],
      choiceSets: [],
      branches: [],
      placements: [
        { id: 'p-1', itemId: 'item-1', groupId: 'grp-1', order: 0, importance: 'REQUIRED', context: '' },
        { id: 'p-2', itemId: 'item-2', groupId: 'grp-1', order: 1, importance: 'REQUIRED', context: '' },
      ],
      relations: [],
      links: [],
      coverageManifest: { requirements: [], benchmarks: [] },
    },
    {
      id: 'roadmap-frontend',
      slug: 'frontend',
      title: 'Frontend Developer',
      description: 'Modern frontend web development path',
      kind: 'ROLE_BASED',
      status: 'PREVIEW',
      scope: {
        audience: 'Frontend engineers',
        inScope: ['html', 'css', 'typescript'],
        outOfScope: ['server ops'],
        entryAssumptions: [],
        outcomes: [],
      },
      groups: [{ id: 'grp-fe', title: 'Web Essentials', order: 0 }],
      choiceSets: [],
      branches: [],
      placements: [
        { id: 'p-3', itemId: 'item-1', groupId: 'grp-fe', order: 0, importance: 'REQUIRED', context: '' },
      ],
      relations: [],
      links: [],
      coverageManifest: { requirements: [], benchmarks: [] },
    },
  ],
};

const sampleAdminState: RoadmapAdminState = {
  status: 'DRAFT',
  revision: 20261018,
  reviewedBy: null,
  reviewNote: null,
  editedBy: ['actor-editor'],
  dataset: sampleDataset,
};

describe('RoadmapEditor', () => {
  it('renders workspace overview with real counts, CAS, and catalog status', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" />
    );

    expect(html).toContain('Bản thảo biên tập Roadmap');
    expect(html).toContain('Trạng thái bản biên tập catalog: DRAFT');
    expect(html).toContain('CAS: 20261018');
    expect(html).toContain('Lộ trình: 2');
    expect(html).toContain('SUPPORTED: 1');
    expect(html).toContain('PREVIEW: 1');
    expect(html).toContain('Items chuẩn: 2');
    expect(html).toContain('Tái sử dụng: 1'); // item-1 used in both backend and frontend
    expect(html).toContain('Resources chờ review: 1');
  });

  it('renders search input and filter controls for catalog items', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" />
    );

    expect(html).toContain('placeholder="Tìm Roadmaps…');
    expect(html).toContain('Hiển thị 2 / 2');
    expect(html).toContain('Lọc theo trạng thái lộ trình');
    expect(html).toContain('Thêm bản ghi');
  });

  it('renders "Tái sử dụng kiến thức" action when viewing roadmaps', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" />
    );

    expect(html).toContain('Tái sử dụng kiến thức');
    expect(html).toContain('Thêm kiến thức có sẵn');
  });

  it('renders "Được dùng ở đâu" backlink section and impact warning when viewing items', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" initialCollection="items" />
    );

    expect(html).toContain('Được dùng ở đâu (2 lộ trình)');
    expect(html).toContain('Tái sử dụng cao');
    expect(html).toContain('Cảnh báo tác động: Chỉnh sửa Item này sẽ cập nhật nội dung cho toàn bộ 2 lộ trình bên dưới.');
    expect(html).toContain('Backend Developer');
    expect(html).toContain('Frontend Developer');
  });

  it('renders preview toggle and action buttons', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" />
    );

    expect(html).toContain('Bản xem trước');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('aria-label="Bản xem trước"');
    expect(html).toContain('So sánh bản hiện tại');
    expect(html).toContain('Tải bản sửa cục bộ');
    expect(html).toContain('Lưu bản nháp');
    expect(html).toContain('Review độc lập');
    expect(html).toContain('Publish');
  });

  it('makes the saved canonical Item ID read only', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditor initial={sampleAdminState} actorId="actor-admin" initialCollection="items" />
    );

    expect((html.match(/readOnly=""/g) ?? []).length).toBe(1);
  });

  it('keeps a new Item ID editable and presents Vietnamese task sections with searchable sources', () => {
    const draftItem = { ...sampleDataset.items[0], id: 'item-new' };
    const html = renderToStaticMarkup(
      <RoadmapEditorRecordFields collection="items" index={2} row={draftItem} dataset={sampleDataset} readOnlyId={() => false} onChange={() => {}} />
    );

    expect(html).not.toContain('readOnly=""');
    expect(html).toContain('Thông tin kiến thức');
    expect(html).toContain('Phạm vi và kết quả học');
    expect(html).toContain('Tìm trong nguồn tham chiếu');
    expect(html).toContain('Cách biên soạn');
  });

  it('uses searchable labeled pickers for resource and source references', () => {
    const mapping = sampleDataset.itemResourceMappings[0];
    const html = renderToStaticMarkup(
      <RoadmapEditorRecordFields collection="itemResourceMappings" index={0} row={mapping as unknown as Record<string, unknown>} dataset={sampleDataset} readOnlyId={() => false} onChange={() => {}} />
    );

    expect(html).toContain('Tìm trong tài liệu');
    expect(html).toContain('aria-label="Tài liệu"');
  });

  it('creates code examples with all optional learner-facing fields', () => {
    expect(makeRoadmapEditorRow('examples', ['items', '0', 'content', 'examples'], sampleDataset)).toEqual({
      title: '',
      explanation: '',
      code: '',
      language: '',
      expectedResult: '',
    });
  });

  it('labels code example and choice-question fields for editors', () => {
    const exampleHtml = renderToStaticMarkup(
      <RoadmapEditorField
        name="examples 1"
        value={{ title: 'Example', explanation: 'Why', code: 'const x = 1', language: 'typescript', expectedResult: 'x equals 1' }}
        path={['items', '0', 'content', 'examples', '0']}
        dataset={sampleDataset}
        onChange={() => {}}
      />
    );
    const questionHtml = renderToStaticMarkup(
      <RoadmapEditorField
        name="reviewQuestions 1"
        value={{ id: 'question-1', prompt: 'Choose', answer: 'A', explanation: 'Because', coreIdeaIds: ['idea-1'], options: ['A', 'B'], correctOption: 0 }}
        path={['items', '0', 'content', 'reviewQuestions', '0']}
        dataset={sampleDataset}
        onChange={() => {}}
      />
    );

    expect(exampleHtml).toContain('Mã ví dụ');
    expect(exampleHtml).toContain('Kết quả mong đợi');
    expect(questionHtml).toContain('Lựa chọn trắc nghiệm');
    expect(questionHtml).toContain('Vị trí đáp án đúng (0 trở đi)');
  });

  it('lets Admin add choice options to an otherwise open-ended review question and code fields to an existing example', () => {
    const html = renderToStaticMarkup(
      <RoadmapEditorField
        name="reviewQuestions 1"
        value={{ id: 'question-1', prompt: 'Why?', answer: 'Because', explanation: 'Reason', coreIdeaIds: ['idea-1'] }}
        path={['items', '0', 'content', 'reviewQuestions', '0']}
        dataset={sampleDataset}
        onChange={() => {}}
      />
    );
    const exampleStubHtml = renderToStaticMarkup(
      <RoadmapEditorField
        name="examples 1"
        value={{ title: 'Stub', explanation: 'Context only' }}
        path={['items', '0', 'content', 'examples', '0']}
        dataset={sampleDataset}
        onChange={() => {}}
      />
    );

    expect(html).toContain('Thêm lựa chọn trắc nghiệm');
    expect(exampleStubHtml).toContain('Thêm mã ví dụ và kết quả mong đợi');
  });

  it('keeps the 478-source picker compact until an admin searches', () => {
    const dataset = structuredClone(sampleDataset);
    dataset.sources = Array.from({ length: 478 }, (_, index) => ({
      id: `src-${index + 1}`,
      title: `Nguồn ${index + 1}`,
      publisher: 'NexEdu',
      url: `https://example.com/${index + 1}`,
      version: '1',
      accessedAt: '2026-01-01',
      useBasis: 'Reference',
      language: 'vi',
    }));
    const html = renderToStaticMarkup(
      <RoadmapEditorRecordFields collection="items" index={0} row={dataset.items[0] as unknown as Record<string, unknown>} dataset={dataset} readOnlyId={() => true} onChange={() => {}} />
    );

    expect(html).toContain('1 đã chọn · 478 kết quả · đang hiện 20 đầu tiên');
    expect(html).toContain('Tìm trong nguồn tham chiếu');
  });
});
