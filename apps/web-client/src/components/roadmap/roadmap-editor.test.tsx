import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RoadmapAdminState, RoadmapDataset } from '@lms/types';
import { RoadmapEditor } from './roadmap-editor';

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

    expect(html).toContain('Ẩn xem trước');
    expect(html).toContain('So sánh bản hiện tại');
    expect(html).toContain('Tải bản sửa cục bộ');
    expect(html).toContain('Lưu bản nháp');
    expect(html).toContain('Review độc lập');
    expect(html).toContain('Publish');
  });
});
