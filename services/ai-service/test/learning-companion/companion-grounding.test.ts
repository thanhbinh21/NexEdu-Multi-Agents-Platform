import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { companionKnowledgeBundleSchema } from '@lms/types';
import {
  CompanionGrounding,
  verifyCatalogItemPassagesCurrent,
  isApprovedKnowledgeExportProfile,
  isCompanionSourcePolicyConfigured,
  projectCompanionAnswer,
  resetApprovedKnowledgeExportCacheForTests,
  retrieveCompanionKnowledge,
  retrieveCompanionKnowledgeWithDiagnostics,
  sourceMetadataHash,
  lookupCompanionRoadmaps,
  rankCompanionItemIds,
} from '../../src/learning-companion/companion-grounding.js';
import { HealthController } from '../../src/health/health.controller.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../../src/learning-companion/course-roadmap.source.js';

vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({
  getPublicRoadmapCatalog: vi.fn(), getPublicRoadmapItem: vi.fn(),
}));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); resetApprovedKnowledgeExportCacheForTests(); });

const refId = 'f395a798-da34-4623-801c-6eca4166183c';
const roadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
const contextRef = { kind: 'MY_ROADMAP', id: roadmapId } as const;
const fingerprint = 'a'.repeat(64);
function stubExportPolicy(sources: Array<{ id: string; useBasis: string }>) {
  vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify({ version: 1, approvalId: 'test', approvalRef: 'test',
    purposes: ['MAIN', 'STUDY', 'ANALYSIS'], profileIds: ['deepseek-v4-flash-dev', 'groq-gpt-oss-120b-dev'],
    validFrom: '2026-01-01T00:00:00Z', validUntil: '2028-01-01T00:00:00Z',
    sources: sources.map(source => ({ sourceId: source.id, metadataHash: sourceMetadataHash(source),
      allowedFields: ['summary', 'scope', 'coreIdeas', 'examples'] })) }));
}

function bundle() {
  return companionKnowledgeBundleSchema.parse({ query: 'What is HTTP?', passages: [{
    refId, target: { kind: 'CONTEXT', ref: contextRef, fingerprint }, locator: 'my_roadmap.summary',
    text: 'Backend roadmap includes HTTP.', contentHash: 'b'.repeat(64), retrievedAt: '2026-10-31T00:00:00.000Z',
    access: 'PUBLIC', providerUseEligible: true,
  }], relatedResources: [], retrievalReason: 'MATCH' });
}

describe('Companion context grounding projection', () => {
  it('withholds an unverified citation without asserting that the source changed', async () => {
    const result = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [
      { text: 'A source-based answer', evidence: 'GROUNDED', citationRefs: [refId] },
    ] }, bundle(), new AbortController().signal, []);
    expect(result.groundingStatus).toBe('SOURCE_UNAVAILABLE');
    expect(result.blocks[0]?.text).not.toContain('đã thay đổi');
    expect(result.supportingSources).toEqual([]);
  });

  it('ranks a matching passage above unrelated passages from a highly ranked selected Item', async () => {
    const source = { id: 'source.sql', useBasis: 'APPROVED' };
    stubExportPolicy([source]);
    const item = { id: 'sql', title: 'SQL', summary: 'Relational queries', content: { sourceIds: ['source.sql'],
      scope: 'Database overview', inScope: [], outOfScope: [], outcomes: [], examples: [],
      coreIdeas: [
        { id: 'a', title: 'Index', explanation: 'B-tree access path', sourceIds: ['source.sql'] },
        { id: 'b', title: 'Join', explanation: 'Combine tables', sourceIds: ['source.sql'] },
        { id: 'null', title: 'NULL', explanation: 'NULL uses three-valued logic', sourceIds: ['source.sql'] },
      ] } };
    const roadmap = { id: 'roadmap.sql', kind: 'SKILL_BASED', slug: 'sql', title: 'SQL', description: '', status: 'SUPPORTED',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, placements: [{ itemId: 'sql' }] };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [roadmap] } } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue({ item, sources: [source], resources: [], resourceMappings: [] } as any);
    const result = await retrieveCompanionKnowledge('NULL', new AbortController().signal, { selectedItemIds: ['sql'] });
    expect(result.passages[0]?.locator).toBe('coreIdea:null');
  });

  it('reads the selected public Item body when the current question has no lexical topic', async () => {
    const source = { id: 'source.auth', useBasis: 'APPROVED' };
    stubExportPolicy([source]);
    const item = { id: 'item.auth', title: 'Authentication and authorization', summary: 'Identity and permissions', aliases: [], tags: [],
      content: { sourceIds: ['source.auth'], scope: 'Application access', inScope: [], outOfScope: [], outcomes: [],
        coreIdeas: [{ id: 'distinction', title: 'Separate concerns', explanation: 'Authentication identifies the actor. Authorization checks access to a resource.', sourceIds: ['source.auth'] }],
        examples: [], reviewQuestions: [{ prompt: 'A hidden question', answer: 'SECRET_SOLUTION', explanation: 'SECRET_RATIONALE', correctOption: 2 }] } };
    const dataset = { items: [item], roadmaps: [{ id: 'roadmap.backend', slug: 'backend', title: 'Backend', description: '', kind: 'SKILL_BASED',
      status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, placements: [{ itemId: item.id }] }] };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue({ item, sources: [source], resources: [], resourceMappings: [] } as any);

    const result = await retrieveCompanionKnowledge('Explain this part again.', new AbortController().signal, { selectedItemIds: [item.id] } as any);

    expect(result.retrievalReason).toBe('MATCH');
    expect(result.passages.some(passage => passage.locator === 'coreIdea:distinction' && passage.text.includes('Authorization checks access'))).toBe(true);
    expect(result.passages.every(passage => passage.target.kind === 'ITEM' && passage.target.itemId === item.id)).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/SECRET_|A hidden question/);
  });

  it('withholds a selected Item whose source use basis is not approved', async () => {
    const item = { id: 'item.private-source', title: 'Access control', summary: 'Permissions', aliases: [], tags: [],
      content: { sourceIds: ['source.private'], scope: 'Access control', inScope: [], outOfScope: [], outcomes: [],
        coreIdeas: [{ id: 'rule', title: 'Authorization', explanation: 'SECRET_BODY', sourceIds: ['source.private'] }],
        examples: [] } };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap.access', slug: 'access', title: 'Access',
      description: 'Access control', kind: 'SKILL_BASED', status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ itemId: item.id }] }] } } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue({ item, sources: [{ id: 'source.private', useBasis: 'OWNER_ONLY' }], resources: [], resourceMappings: [] } as any);

    const result = await retrieveCompanionKnowledge('Explain this part again.', new AbortController().signal, { selectedItemIds: [item.id] });

    expect(result.passages).toEqual([]);
    expect(result.retrievalReason).toBe('SOURCE_UNAVAILABLE');
    expect(JSON.stringify(result)).not.toContain('SECRET_BODY');
  });

  it('does not use lexical matches from another Item when the explicitly selected Item is unavailable', async () => {
    const item = { id: 'item.sql', title: 'SQL', summary: 'SQL JOIN', aliases: [], tags: [],
      content: { sourceIds: ['source.sql'], scope: 'SQL JOIN', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [] } };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap.sql', slug: 'sql', title: 'SQL', description: '',
      kind: 'SKILL_BASED', status: 'SUPPORTED', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, placements: [{ itemId: item.id }] }] } } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue({ item, sources: [{ id: 'source.sql', useBasis: 'APPROVED' }], resources: [], resourceMappings: [] } as any);

    const result = await retrieveCompanionKnowledge('SQL JOIN', new AbortController().signal, { selectedItemIds: ['item.missing'] } as any);

    expect(result.passages).toEqual([]);
    expect(result.retrievalReason).toBe('SOURCE_UNAVAILABLE');
  });

  it.each(['GENERAL', 'GROUNDED'] as const)('filters unrelated resources inside a SQL item for a %s answer', async (evidence) => {
    const source = { id: 'source.sql', useBasis: 'APPROVED', url: 'https://example.com/sql' };
    stubExportPolicy([source]);
    const item: any = { id: 'item.sql', title: 'SQL', summary: 'SQL JOIN', aliases: [], tags: ['sql'],
      content: { sourceIds: ['source.sql'], scope: 'SQL JOIN', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [] } };
    const resources = ['SQL JOIN tutorial', 'GraphQL subscriptions', 'GraphQL authorization', 'GraphQL security'].map((title, i) => ({
      id: `resource.${i}`, sourceId: `source.${i}`, title, language: 'en', level: 'beginner', kind: 'TUTORIAL', access: 'FREE', reviewStatus: 'REVIEWED',
    }));
    const view: any = { item, sources: [source,
      ...resources.map((resource, i) => ({ id: resource.sourceId, useBasis: 'APPROVED', url: `https://example.com/resource/${i}` }))], resources,
      resourceMappings: resources.map(resource => ({ itemId: item.id, resourceId: resource.id, supports: 'SQL item learning', outcomeIds: [], status: 'REVIEWED' })) };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap.sql', slug: 'sql',
      title: 'SQL', status: 'SUPPORTED', kind: 'SKILL_BASED', description: 'SQL', scope: { audience: 'SQL', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ itemId: item.id }] }] } } as any);
    vi.mocked(getPublicRoadmapItem).mockResolvedValue(view);
    const bundle = await retrieveCompanionKnowledge('SQL JOIN', new AbortController().signal);
    expect(bundle.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
    const persistedBundle = companionKnowledgeBundleSchema.parse({ ...bundle, relatedResources: resources.slice(0, 3).map((resource, i) => ({
      itemId: item.id, resourceId: resource.id, title: resource.title, href: `https://example.com/resource/${i}`,
      kind: resource.kind, language: resource.language, level: resource.level, access: resource.access,
      reason: 'SQL item learning',
    })) });
    const answer = await projectCompanionAnswer({ groundingStatus: evidence, blocks: [{ text: 'SQL JOIN combines rows.', evidence,
      citationRefs: evidence === 'GROUNDED' ? [bundle.passages[0]!.refId] : [] }] }, persistedBundle, new AbortController().signal);
    expect(answer.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
    expect(answer.blocks[0]?.evidence).toBe(evidence);
    expect(answer.supportingSources).toHaveLength(evidence === 'GROUNDED' ? 1 : 0);

    const followupBundle = await retrieveCompanionKnowledge('Give another example.', new AbortController().signal, { relatedQuery: 'SQL JOIN' });
    const followupAnswer = await projectCompanionAnswer({ groundingStatus: 'GENERAL', blocks: [{ text: 'Here is another SQL JOIN example.',
      evidence: 'GENERAL', citationRefs: [] }] }, followupBundle, new AbortController().signal);
    expect(followupAnswer.relatedResources.map(card => card.title)).toEqual(['SQL JOIN tutorial']);
  });
  it('keeps a verified personal roadmap context as its own source card', async () => {
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is in the roadmap.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, bundle(), new AbortController().signal, [{ ref: contextRef, fingerprint,
      source: { kind: 'MY_ROADMAP', sourceId: roadmapId, title: 'Backend Roadmap', href: `/my-roadmaps/${roadmapId}` } }]);

    expect(projected.groundingStatus).toBe('GROUNDED');
    expect(projected.supportingSources).toEqual([{ kind: 'MY_ROADMAP', sourceId: roadmapId, title: 'Backend Roadmap',
      href: `/my-roadmaps/${roadmapId}`, citationRefs: [refId] }]);
  });

  it('withholds a context citation when no current source projection matches', async () => {
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is in the roadmap.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, bundle(), new AbortController().signal);

    expect(projected.groundingStatus).toBe('SOURCE_UNAVAILABLE');
    expect(projected.supportingSources).toEqual([]);
    expect(projected.blocks[0]?.evidence).toBe('GENERAL');
  });

  it('projects a selected public Item context through its validated context source card', async () => {
    const itemId = 'skill.http';
    const itemRef = { kind: 'ITEM', id: itemId } as const;
    const itemBundle = companionKnowledgeBundleSchema.parse({ query: 'What is HTTP?', passages: [{
      refId, target: { kind: 'CONTEXT', ref: itemRef, fingerprint }, locator: 'item.summary',
      text: 'HTTP sends requests and receives responses.', contentHash: 'c'.repeat(64), retrievedAt: '2026-10-31T00:00:00.000Z',
      access: 'PUBLIC', providerUseEligible: true,
    }], relatedResources: [], retrievalReason: 'MATCH' });
    const projected = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{ text: 'HTTP is a request-response protocol.',
      evidence: 'GROUNDED', citationRefs: [refId] }] }, itemBundle, new AbortController().signal, [{ ref: itemRef, fingerprint,
      source: { kind: 'ITEM', sourceId: itemId, title: 'HTTP', href: '/roadmaps/backend/items/skill.http' } }]);

    expect(projected.groundingStatus).toBe('GROUNDED');
    expect(projected.supportingSources).toEqual([{ kind: 'ITEM', sourceId: itemId, title: 'HTTP',
      href: '/roadmaps/backend/items/skill.http', citationRefs: [refId] }]);
  });
});

describe('Approved knowledge export manifest and 8+4 retrieval regressions', () => {
  const realManifest = JSON.parse(readFileSync(new URL('../../config/approved-knowledge-export.v1.json', import.meta.url), 'utf8'));
  const firstEntry = realManifest.sources[0];

  function buildCatalogFixture() {
    const makeSource = (id: string, title: string) => ({
      id,
      title,
      publisher: 'NexEdu Test Ref',
      url: `https://docs.example.com/${id}`,
      version: '2026-12-01',
      accessedAt: '2026-12-01',
      useBasis: `Reference documentation for ${title}`,
      language: 'en',
    });
    const srcs = [
      makeSource('src.sql.join', 'SQL JOIN Docs'),
      makeSource('src.react.state', 'React State Docs'),
      makeSource('src.pg.tx', 'PostgreSQL Transaction Docs'),
      makeSource('src.ml.feat', 'Feature Engineering Docs'),
      makeSource('src.py', 'Python Docs'),
      makeSource('src.ml.core', 'ML Core Docs'),
      makeSource('src.unapproved', 'Unapproved Source'),
    ];
    const exportPolicy = {
      version: 1 as const,
      approvalId: 'test-export-v1',
      approvalRef: 'test-ref',
      purposes: ['MAIN' as const, 'STUDY' as const, 'ANALYSIS' as const],
      profileIds: ['deepseek-v4-flash-dev', 'groq-gpt-oss-120b-dev'],
      validFrom: '2026-01-01T00:00:00Z',
      validUntil: '2028-01-01T00:00:00Z',
      sources: srcs.filter((s) => s.id !== 'src.unapproved').map((s) => ({
        sourceId: s.id,
        metadataHash: sourceMetadataHash(s),
        allowedFields: ['summary' as const, 'scope' as const, 'coreIdeas' as const, 'examples' as const],
      })),
    };
    const mkItem = (id: string, title: string, summary: string, idea: string, sourceId: string, aliases: string[] = []) => ({
      id, title, summary, aliases, tags: [],
      content: {
        sourceIds: [sourceId], scope: summary, inScope: [summary], outOfScope: [],
        outcomes: [{ id: 'o1', description: summary }],
        coreIdeas: [{ id: 'core', title, explanation: idea, sourceIds: [sourceId] }],
        examples: [],
      },
    });
    const items = [
      mkItem('sql-joins', 'SQL JOIN và kết hợp bảng', 'SQL JOIN kết hợp dữ liệu từ nhiều bảng quan hệ.', 'INNER JOIN, LEFT JOIN và điều kiện nối bảng trong SQL.', 'src.sql.join', ['SQL JOIN']),
      mkItem('react-state-hooks', 'Quản lý trạng thái React state và Hooks', 'React state lưu dữ liệu thay đổi theo tương tác giao diện.', 'useState và cập nhật trạng thái bất biến trong React component.', 'src.react.state', ['React state']),
      mkItem('postgres-transactions', 'PostgreSQL transaction và ACID', 'PostgreSQL transaction đảm bảo tính nguyên tử ACID khi ghi dữ liệu.', 'BEGIN, COMMIT, ROLLBACK và mức cô lập giao dịch trong PostgreSQL.', 'src.pg.tx', ['PostgreSQL transaction', 'giao dịch PostgreSQL']),
      mkItem('ml-python', 'Python cơ bản', 'Lập trình Python cho khoa học dữ liệu.', 'Biến, hàm và cấu trúc dữ liệu Python.', 'src.py'),
      mkItem('ml-core', 'Học máy cốt lõi', 'Thuật toán học máy có giám sát.', 'Hồi quy và phân loại cơ bản.', 'src.ml.core'),
      mkItem('ml-feature-engineering', 'Kỹ thuật trích xuất đặc trưng (Feature Engineering)', 'Biến đổi dữ liệu thô thành đặc trưng cho mô hình học máy.', 'Chuẩn hóa và mã hóa đặc trưng đầu vào.', 'src.ml.feat'),
      mkItem('hidden-unapproved', 'Nội dung chưa cấp quyền', 'Nguồn chưa được duyệt xuất.', 'Không được phép xuất sang provider.', 'src.unapproved'),
    ];
    const roadmaps = [
      {
        id: 'roadmap.backend', slug: 'backend', title: 'Backend', description: 'SQL và PostgreSQL', kind: 'ROLE_BASED', status: 'SUPPORTED',
        scope: { audience: 'Backend', inScope: ['SQL'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: [{ id: 'p1', itemId: 'sql-joins' }, { id: 'p2', itemId: 'postgres-transactions' }],
        relations: [],
      },
      {
        id: 'roadmap.ai-ml', slug: 'ai-ml', title: 'Kỹ sư AI/ML', description: 'AI/ML', kind: 'ROLE_BASED', status: 'SUPPORTED',
        scope: { audience: 'AI', inScope: ['ML'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: [
          { id: 'ai.p.py', itemId: 'ml-python' },
          { id: 'ai.p.core', itemId: 'ml-core' },
          { id: 'ai.p.sql', itemId: 'sql-joins' },
          { id: 'ai.p.feat', itemId: 'ml-feature-engineering' },
        ],
        relations: [{ id: 'r1', type: 'PREREQUISITE', fromPlacementId: 'ai.p.py', toPlacementId: 'ai.p.core', reason: 'Cần Python trước khi học máy.' }],
      },
      {
        id: 'roadmap.react', slug: 'react', title: 'React', description: 'React state', kind: 'SKILL_BASED', status: 'SUPPORTED',
        scope: { audience: 'Frontend', inScope: ['React'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: [{ id: 'rp1', itemId: 'react-state-hooks' }],
        relations: [],
      },
      {
        id: 'roadmap.unapproved', slug: 'unapproved', title: 'Unapproved', description: 'Unapproved', kind: 'SKILL_BASED', status: 'PREVIEW',
        scope: { audience: 'Test', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: [{ id: 'up1', itemId: 'hidden-unapproved' }],
        relations: [],
      },
    ];
    return { dataset: { roadmaps, items, sources: srcs, resources: [], itemResourceMappings: [] }, srcs, exportPolicy };
  }

  it('keeps an explicit React topic ahead of unrelated Vietnamese management titles', () => {
    const { dataset } = buildCatalogFixture();
    const react = dataset.items.find(item => item.id === 'react-state-hooks')!;
    react.title = 'Nền tảng React'; react.aliases = [];
    const decoys = [{ ...react, id: 'vue-router-pinia', title: 'Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router' },
      { ...react, id: 'cpp-memory-management', title: 'Quản lý bộ nhớ và RAII trong C++' }];
    dataset.items.push(...decoys);
    dataset.roadmaps[0]!.placements.push(...decoys.map((item, index) => ({ id: `decoy-${index}`, itemId: item.id })));
    expect(rankCompanionItemIds(dataset as any, 'Quản lý trạng thái trong React hoạt động ra sao?')[0]).toBe('react-state-hooks');
  });

  it('uses the active technical topic to rank passage candidates in long and negated questions', () => {
    const { dataset } = buildCatalogFixture();
    const queries = [
      'Đổi chủ đề sang React. Giải thích state khác biến cục bộ thế nào và đề xuất một bài tập ngắn; không liên hệ với SQL hay lộ trình cũ.',
      'Theo thời lượng học mỗi ngày tôi vừa xác nhận, chia một buổi ôn React thành ba bước có tổng thời gian đúng giới hạn đó. Nêu giới hạn đã xác nhận và không sửa lộ trình.',
    ];

    for (const query of queries) {
      const ranked = rankCompanionItemIds(dataset as any, query);
      expect(ranked[0]).toBe('react-state-hooks');
      expect(ranked).not.toEqual(expect.arrayContaining(['sql-joins', 'postgres-transactions']));
    }
  });

  it('keeps related learning cards on the explicitly switched topic despite negated old-topic terms', async () => {
    const { dataset } = buildCatalogFixture();
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);

    const cards = await lookupCompanionRoadmaps(
      'Đổi chủ đề sang React. Giải thích state khác biến cục bộ thế nào và đề xuất một bài tập ngắn; không liên hệ với SQL hay lộ trình cũ.',
      new AbortController().signal,
    );

    expect(cards.map(card => card.slug)).toEqual(['react']);
    expect((await lookupCompanionRoadmaps('Đổi chủ đề sang React state.', new AbortController().signal)).map(card => card.slug))
      .toEqual(['react']);
  });

  it('mounts a non-empty wildcard-free approved-knowledge-export.v1.json manifest', () => {
    expect(realManifest.version).toBe(1);
    expect(realManifest.sources.length).toBeGreaterThan(100);
    expect(realManifest.profileIds).toEqual(expect.arrayContaining(['deepseek-v4-flash-dev', 'groq-gpt-oss-120b-dev']));
    expect(realManifest.profileIds).not.toContain('*');
    expect(firstEntry.sourceId).toBeTruthy();
    expect(firstEntry.metadataHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('covers 8 positive retrieval cases and 4 negative retrieval cases, plus citation readback', async () => {
    const { dataset, srcs, exportPolicy } = buildCatalogFixture();
    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify(exportPolicy));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = dataset.items.find((i) => i.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter((s) => item.content.sourceIds.includes(s.id)), resources: [], resourceMappings: [] } as any;
    });

    // 3 anchors + 3 Vietnamese paraphrases
    const positiveQueries: Array<[string, string]> = [
      ['SQL JOIN', 'sql-joins'],
      ['React state', 'react-state-hooks'],
      ['PostgreSQL transaction', 'postgres-transactions'],
      ['Cách kết hợp nhiều bảng bằng SQL JOIN như thế nào?', 'sql-joins'],
      ['Quản lý trạng thái trong React hoạt động ra sao?', 'react-state-hooks'],
      ['Giải thích giao dịch và tính ACID trong PostgreSQL', 'postgres-transactions'],
    ];
    for (const [query, expectedItemId] of positiveQueries) {
      const { bundle, diagnostics } = await retrieveCompanionKnowledgeWithDiagnostics(query, new AbortController().signal);
      expect(bundle.retrievalReason).toBe('MATCH');
      expect(bundle.passages.length).toBeGreaterThan(0);
      expect(bundle.passages[0]?.target).toEqual({ kind: 'ITEM', itemId: expectedItemId });
      expect(diagnostics.rightsEligibleCount).toBeGreaterThan(0);
    }

    // 7th positive: explicitly selected Item is the fourth placement, beyond the initial three.
    const fourth = await retrieveCompanionKnowledgeWithDiagnostics(
      'Explain this selected Item.',
      new AbortController().signal,
      { selectedItemIds: ['ml-feature-engineering'] },
    );
    expect(fourth.bundle.retrievalReason).toBe('MATCH');
    expect(fourth.bundle.passages[0]?.target).toEqual({ kind: 'ITEM', itemId: 'ml-feature-engineering' });
    expect(fourth.diagnostics.rightsEligibleCount).toBeGreaterThan(0);

    // 8th positive: a selected-roadmap overview may use its first placements when the query has no lexical match.
    const overview = await retrieveCompanionKnowledgeWithDiagnostics(
      'Give me an overview of this learning roadmap.',
      new AbortController().signal,
      { selectedRoadmapIds: ['roadmap.ai-ml'] },
    );
    expect(overview.bundle.retrievalReason).toBe('MATCH');
    expect(overview.bundle.passages.length).toBeGreaterThan(0);
    expect(overview.bundle.passages.every(passage => ['ml-python', 'ml-core', 'sql-joins'].includes(
      passage.target.kind === 'ITEM' ? passage.target.itemId : '',
    ))).toBe(true);
    expect(overview.diagnostics.rightsEligibleCount).toBeGreaterThan(0);

    // Citation readback is a separate freshness check, not a positive retrieval query.
    const readback = await projectCompanionAnswer(
      { groundingStatus: 'GROUNDED', blocks: [{ text: 'SQL JOIN nối bảng.', evidence: 'GROUNDED', citationRefs: [fourth.bundle.passages[0]!.refId] }] },
      fourth.bundle,
      new AbortController().signal,
    );
    expect(readback.groundingStatus).toBe('GROUNDED');
    expect(readback.supportingSources).toHaveLength(1);

    // Negative 1: absent topic -> NO_MATCH
    const absent = await retrieveCompanionKnowledgeWithDiagnostics('Quantum chromodynamics lattice gauge theory', new AbortController().signal);
    expect(absent.bundle.passages).toEqual([]);
    expect(absent.bundle.retrievalReason).toBe('NO_MATCH');
    expect(absent.diagnostics.candidateCount).toBe(0);
    expect(absent.bundle.relatedLearning ?? []).toEqual([]);

    // Negative 2: unapproved/revoked export -> diagnostics records RIGHTS_REQUIRED (distinguished from absent)
    const unapproved = await retrieveCompanionKnowledgeWithDiagnostics('Nội dung chưa cấp quyền', new AbortController().signal, { selectedItemIds: ['hidden-unapproved'] });
    expect(unapproved.bundle.passages).toEqual([]);
    expect(unapproved.bundle.retrievalReason).toBe('SOURCE_UNAVAILABLE');
    expect(unapproved.diagnostics.candidateCount).toBe(1);
    expect(unapproved.diagnostics.omissions[0]?.reason).toBe('RIGHTS_REQUIRED');

    // Negative 3: a changed current source fingerprint is omitted as STALE.
    vi.mocked(getPublicRoadmapItem).mockImplementationOnce(async (itemId: string) => {
      const item = dataset.items.find((i) => i.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter((s) => item.content.sourceIds.includes(s.id)).map((s) =>
        s.id === 'src.sql.join' ? { ...s, version: '2026-12-99-changed' } : s), resources: [], resourceMappings: [] } as any;
    });
    const stale = await retrieveCompanionKnowledgeWithDiagnostics('SQL JOIN', new AbortController().signal, { selectedItemIds: ['sql-joins'] });
    expect(stale.bundle.passages).toEqual([]);
    expect(stale.bundle.retrievalReason).toBe('SOURCE_UNAVAILABLE');
    expect(stale.diagnostics.omissions.some((omission) => omission.reason === 'STALE')).toBe(true);

    // Negative 4: unavailable Catalog owner -> SOURCE_UNAVAILABLE
    vi.mocked(getPublicRoadmapCatalog).mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const unavailable = await retrieveCompanionKnowledgeWithDiagnostics('SQL JOIN', new AbortController().signal);
    expect(unavailable.bundle.passages).toEqual([]);
    expect(unavailable.bundle.retrievalReason).toBe('SOURCE_UNAVAILABLE');
  });

  it('reserves evidence for all five selected Roadmaps before filling extra Item matches', async () => {
    const items = Array.from({ length: 5 }, (_, index) => {
      const id = `java-${index + 1}`;
      const sourceId = `source.${id}`;
      return { id, title: 'Java concurrency', summary: `Java concurrency for selected roadmap ${index + 1}`, aliases: [], tags: [],
        content: { sourceIds: [sourceId], scope: 'Java concurrency', inScope: [], outOfScope: [], outcomes: [], examples: [],
          coreIdeas: [{ id: `idea-${index + 1}`, title: 'Java concurrency', explanation: `Java concurrency evidence ${index + 1}.`, sourceIds: [sourceId] }] } };
    });
    const sources = items.map(item => ({ id: item.content.sourceIds[0]!, useBasis: 'APPROVED' }));
    stubExportPolicy(sources);
    const roadmaps = items.map((item, index) => ({ id: `roadmap.java-${index + 1}`, kind: 'SKILL_BASED' as const,
      slug: `java-${index + 1}`, title: `Java roadmap ${index + 1}`, description: '', status: 'SUPPORTED',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ id: `placement-${index + 1}`, itemId: item.id }] }));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items, roadmaps } } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = items.find(candidate => candidate.id === itemId)!;
      return { item, sources: sources.filter(source => item.content.sourceIds.includes(source.id)), resources: [], resourceMappings: [] } as any;
    });

    const result = await retrieveCompanionKnowledgeWithDiagnostics('Java concurrency', new AbortController().signal,
      { selectedRoadmapIds: roadmaps.map(roadmap => roadmap.id) });
    const reversed = await retrieveCompanionKnowledgeWithDiagnostics('Java concurrency', new AbortController().signal,
      { selectedRoadmapIds: roadmaps.map(roadmap => roadmap.id).reverse() });

    for (const bundle of [result.bundle, reversed.bundle]) {
      expect([...new Set(bundle.passages.map(passage => passage.target.kind === 'ITEM' ? passage.target.itemId : ''))].sort())
        .toEqual(items.map(item => item.id).sort());
      expect(bundle.passages.length).toBeGreaterThanOrEqual(5);
      expect(bundle.passages.length).toBeLessThanOrEqual(12);
    }
    items[4]!.title = 'Rust ownership';
    items[4]!.summary = 'Rust ownership and borrowing';
    items[4]!.content.scope = 'Rust ownership';
    items[4]!.content.coreIdeas = [{ id: 'rust-idea', title: 'Borrowing', explanation: 'Borrowing controls aliasing.', sourceIds: items[4]!.content.sourceIds }];
    const overview = await retrieveCompanionKnowledgeWithDiagnostics('Compare selected roadmaps Java: shared and unique content', new AbortController().signal,
      { selectedRoadmapIds: roadmaps.map(roadmap => roadmap.id) });
    expect(overview.bundle.passages.some(p => p.target.kind === 'ITEM' && p.target.itemId === items[4]!.id)).toBe(true);
  });

  it('leaves a selected Roadmap ungrounded when its only match is unauthorized or absent', async () => {
    const makeItem = (id: string, title: string, sourceId: string) => ({ id, title, summary: title, aliases: [], tags: [],
      content: { sourceIds: [sourceId], scope: title, inScope: [], outOfScope: [], outcomes: [], examples: [],
        coreIdeas: [{ id: `${id}-idea`, title, explanation: `${title} details.`, sourceIds: [sourceId] }] } });
    const items = [makeItem('java-a', 'Java concurrency', 'source.a'), makeItem('java-b', 'Java concurrency', 'source.b')];
    stubExportPolicy([{ id: 'source.a', useBasis: 'APPROVED' }]);
    const roadmaps = items.map((item, index) => ({ id: `roadmap-${index ? 'b' : 'a'}`, kind: 'SKILL_BASED' as const,
      slug: `java-${index ? 'b' : 'a'}`, title: 'Java concurrency', description: '', status: 'SUPPORTED',
      scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ id: `placement-${index ? 'b' : 'a'}`, itemId: item.id }] }));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items, roadmaps } } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = items.find(candidate => candidate.id === itemId)!;
      return { item, sources: [{ id: item.content.sourceIds[0], useBasis: item.id === 'java-b' ? 'OWNER_ONLY' : 'APPROVED' }],
        resources: [], resourceMappings: [] } as any;
    });

    const options = { selectedRoadmapIds: roadmaps.map(roadmap => roadmap.id) };
    const denied = await retrieveCompanionKnowledgeWithDiagnostics('Java concurrency', new AbortController().signal, options);
    expect([...new Set(denied.bundle.passages.map(passage => passage.target.kind === 'ITEM' ? passage.target.itemId : ''))]).toEqual(['java-a']);
    expect(denied.diagnostics.omissions).toContainEqual({ itemId: 'java-b', locator: expect.any(String), reason: 'RIGHTS_REQUIRED' });

    items[1] = makeItem('java-b', 'Rust ownership', 'source.b');
    const unmatched = await retrieveCompanionKnowledgeWithDiagnostics('Java concurrency', new AbortController().signal, options);
    expect([...new Set(unmatched.bundle.passages.map(passage => passage.target.kind === 'ITEM' ? passage.target.itemId : ''))]).toEqual(['java-a']);
  });

  it('does not let the legacy use-basis allowlist export a source absent from the provider manifest', async () => {
    const { dataset, srcs } = buildCatalogFixture();
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '["Reference documentation for Unapproved Source"]');
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = dataset.items.find(candidate => candidate.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter(source => item.content.sourceIds.includes(source.id)), resources: [], resourceMappings: [] } as any;
    });

    const result = await retrieveCompanionKnowledgeWithDiagnostics('Nội dung chưa cấp quyền', new AbortController().signal,
      { selectedItemIds: ['hidden-unapproved'], purpose: 'MAIN' });

    expect(result.bundle.passages).toEqual([]);
    expect(result.diagnostics.omissions).toContainEqual({ itemId: 'hidden-unapproved', locator: expect.any(String), reason: 'RIGHTS_REQUIRED' });
  });

  it('requires the actual dispatch profile to remain authorized at final passage verification', async () => {
    const { dataset, srcs, exportPolicy } = buildCatalogFixture();
    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify(exportPolicy));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = dataset.items.find(candidate => candidate.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter(source => item.content.sourceIds.includes(source.id)), resources: [], resourceMappings: [] } as any;
    });
    const retrieved = await retrieveCompanionKnowledgeWithDiagnostics('SQL JOIN', new AbortController().signal,
      { selectedItemIds: ['sql-joins'], purpose: 'MAIN' });
    const passage = retrieved.bundle.passages.find(item => item.target.kind === 'ITEM')!;
    const checked = [{ itemId: passage.target.kind === 'ITEM' ? passage.target.itemId : '', locator: passage.locator,
      contentFingerprint: passage.contentHash, text: passage.text }];

    expect(await verifyCatalogItemPassagesCurrent(checked, new AbortController().signal,
      { purpose: 'MAIN', profileId: 'deepseek-v4-flash-dev' })).toBe(true);
    expect(await verifyCatalogItemPassagesCurrent(checked, new AbortController().signal,
      { purpose: 'MAIN', profileId: 'unapproved-profile' })).toBe(false);
    expect(isApprovedKnowledgeExportProfile('deepseek-v4-flash-dev', 'MAIN')).toBe(true);
    expect(isApprovedKnowledgeExportProfile(undefined, 'MAIN')).toBe(false);
    expect(isApprovedKnowledgeExportProfile('unapproved-profile', 'MAIN')).toBe(false);

    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify({ ...exportPolicy, profileIds: ['groq-gpt-oss-120b-dev'] }));
    expect(await verifyCatalogItemPassagesCurrent(checked, new AbortController().signal,
      { purpose: 'MAIN', profileId: 'deepseek-v4-flash-dev' })).toBe(false);
    expect(isApprovedKnowledgeExportProfile('deepseek-v4-flash-dev', 'MAIN')).toBe(false);
  });

  it('WP3/B06: abstains when candidate passages have zero direct concept overlap and prefers ROLE_BASED for role queries', async () => {
    const { dataset, srcs, exportPolicy } = buildCatalogFixture();
    // Add an unrelated item mentioning mobile/core plus a Backend ROLE_BASED roadmap
    dataset.items.push({
      id: 'mobile-cross-platform-core',
      title: 'Mobile Cross-Platform Core',
      summary: 'Tổng quan phát triển ứng dụng di động đa nền tảng.',
      content: {
        scope: 'React Native và Flutter cơ bản',
        inScope: ['Giao diện di động'],
        outOfScope: [],
        outcomes: [{ id: 'm.o1', description: 'Tạo giao diện mobile.' }],
        coreIdeas: [{ id: 'm.c1', title: 'Component di động', explanation: 'Xây dựng màn hình đa nền tảng.', sourceIds: ['src.sql.join'], outcomeIds: ['m.o1'] }],
        examples: [],
        sourceIds: ['src.sql.join'],
      },
    } as any);
    dataset.roadmaps.push(
      {
        id: 'roadmap.backend',
        slug: 'backend',
        kind: 'ROLE_BASED',
        status: 'SUPPORTED',
        title: 'Lập trình viên Backend — Java, Spring Boot, PostgreSQL',
        description: 'Lộ trình nghề nghiệp Backend Developer',
        scope: { audience: 'Người muốn làm Backend', inScope: ['Backend API', 'Database'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        groups: [{ id: 'g.be', title: 'Nền tảng', order: 1 }],
        placements: [{ id: 'p.be.1', itemId: 'sql-joins', groupId: 'g.be', order: 1 }],
        relations: [],
      } as any,
      {
        id: 'roadmap.mobile',
        slug: 'mobile',
        kind: 'ROLE_BASED',
        status: 'SUPPORTED',
        title: 'Mobile Core',
        description: 'Phát triển mobile',
        scope: { audience: 'Mobile', inScope: ['Authentication basics'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        groups: [{ id: 'g.mob', title: 'Core', order: 1 }],
        placements: [{ id: 'p.mob.1', itemId: 'mobile-cross-platform-core', groupId: 'g.mob', order: 1 }],
        relations: [],
      } as any,
    );
    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify(exportPolicy));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = dataset.items.find((i) => i.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter((s) => item.content.sourceIds.includes(s.id)), resources: [], resourceMappings: [] } as any;
    });

    // B06: authentication/authorization query must NOT force mobile-cross-platform-core via roadmap scope affinity
    const authRes = await retrieveCompanionKnowledgeWithDiagnostics('Giải thích authentication và authorization khác nhau thế nào?', new AbortController().signal);
    expect(authRes.bundle.passages.some(p => p.target.kind === 'ITEM' && p.target.itemId === 'mobile-cross-platform-core')).toBe(false);
    expect(authRes.bundle.retrievalReason).toBe('NO_MATCH');

    // Role roadmap discovery prefers ROLE_BASED Backend roadmap over unrelated SKILL_BASED items
    const roleCards = await lookupCompanionRoadmaps('Lộ trình nghề nghiệp Backend Developer gồm những gì?', new AbortController().signal);
    expect(roleCards[0]?.kind).toBe('ROADMAP');
    expect(roleCards[0]?.slug).toBe('backend');
  });

  it('S1: detects unconfigured/expired grounding policy, logs structured warning on init, and reports on /readyz', async () => {
    delete process.env.COMPANION_APPROVED_SOURCE_USE_BASES;
    delete process.env.NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON;
    expect(isCompanionSourcePolicyConfigured()).toBe(true);

    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify({
      ...realManifest,
      validFrom: '2020-01-01T00:00:00Z',
      validUntil: '2021-01-01T00:00:00Z',
    }));
    expect(isCompanionSourcePolicyConfigured()).toBe(false);

    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', '{}');
    expect(isCompanionSourcePolicyConfigured()).toBe(false);

    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '[]');
    expect(isCompanionSourcePolicyConfigured()).toBe(false);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const grounding = new CompanionGrounding() as unknown as { onModuleInit?: () => void };
    expect(typeof grounding.onModuleInit).toBe('function');
    grounding.onModuleInit?.();
    expect(warnSpy).toHaveBeenCalled();

    const health = new HealthController(
      { $queryRaw: vi.fn(async () => [{ ready: true }]) } as any,
      {} as any,
    );
    const degraded = await health.ready({ headers: {} }, { status: vi.fn() } as any);
    expect(degraded.data).toMatchObject({ service: 'ai-service', ready: true, groundingPolicyConfigured: false });

    vi.unstubAllEnvs();
    delete process.env.COMPANION_APPROVED_SOURCE_USE_BASES;
    delete process.env.NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON;
    const healthy = await health.ready({ headers: {} }, { status: vi.fn() } as any);
    expect(healthy.data).toMatchObject({ service: 'ai-service', ready: true, groundingPolicyConfigured: true });
  });

  it('B2: keeps PostgreSQL generated-columns and NestJS Multer queries free of unrelated Python virtualenv or FastAPI items', async () => {
    const { dataset, srcs, exportPolicy } = buildCatalogFixture();
    srcs.push(
      { id: 'src.py.venv', title: 'Python Virtualenv Docs', publisher: 'NexEdu Test Ref', url: 'https://docs.example.com/src.py.venv', version: '2026-12-01', accessedAt: '2026-12-01', useBasis: 'Reference', language: 'en' },
      { id: 'src.fastapi', title: 'FastAPI File Upload Docs', publisher: 'NexEdu Test Ref', url: 'https://docs.example.com/src.fastapi', version: '2026-12-01', accessedAt: '2026-12-01', useBasis: 'Reference', language: 'en' },
    );
    exportPolicy.sources.push(
      { sourceId: 'src.py.venv', metadataHash: sourceMetadataHash(srcs.at(-2)!), allowedFields: ['summary', 'scope', 'coreIdeas', 'examples'] },
      { sourceId: 'src.fastapi', metadataHash: sourceMetadataHash(srcs.at(-1)!), allowedFields: ['summary', 'scope', 'coreIdeas', 'examples'] },
    );
    dataset.items.push(
      {
        id: 'python-virtualenv',
        title: 'Python Virtual Environments (venv)',
        summary: 'Tạo môi trường virtual environment cho Python.',
        aliases: ['virtual environment'],
        tags: ['python'],
        content: {
          sourceIds: ['src.py.venv'],
          scope: 'Quản lý virtual environment và packages trong Python.',
          inScope: ['venv'],
          outOfScope: [],
          outcomes: [{ id: 'o-venv', description: 'Tạo virtual environment' }],
          coreIdeas: [{ id: 'core-venv', title: 'Virtual environments', explanation: 'Virtual environment cô lập dependencies Python.', sourceIds: ['src.py.venv'] }],
          examples: [],
        },
      } as any,
      {
        id: 'fastapi-files',
        title: 'FastAPI Request Files và Upload',
        summary: 'Xử lý upload file với FastAPI và Pydantic.',
        aliases: ['file upload'],
        tags: ['fastapi'],
        content: {
          sourceIds: ['src.fastapi'],
          scope: 'Upload file qua UploadFile trong FastAPI.',
          inScope: ['file upload'],
          outOfScope: [],
          outcomes: [{ id: 'o-fa', description: 'Upload file với FastAPI' }],
          coreIdeas: [{ id: 'core-fa', title: 'File upload', explanation: 'FastAPI nhận multipart file qua UploadFile.', sourceIds: ['src.fastapi'] }],
          examples: [],
        },
      } as any,
    );
    dataset.roadmaps.push({
      id: 'roadmap.python',
      slug: 'python-backend',
      kind: 'ROLE_BASED',
      status: 'SUPPORTED',
      title: 'Python Backend',
      description: 'Python & FastAPI',
      scope: { audience: 'Backend', inScope: ['Python'], outOfScope: [], entryAssumptions: [], outcomes: [] },
      placements: [{ id: 'p.venv', itemId: 'python-virtualenv' }, { id: 'p.fa', itemId: 'fastapi-files' }],
      relations: [],
    } as any);

    vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify(exportPolicy));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    vi.mocked(getPublicRoadmapItem).mockImplementation(async (itemId: string) => {
      const item = dataset.items.find((i) => i.id === itemId);
      if (!item) return null;
      return { item, sources: srcs.filter((s) => item.content.sourceIds.includes(s.id)), resources: [], resourceMappings: [] } as any;
    });

    const pgRes = await retrieveCompanionKnowledgeWithDiagnostics('So sánh PostgreSQL 17 và PostgreSQL 18 về virtual generated columns', new AbortController().signal);
    expect(pgRes.bundle.passages.some(p => p.target.kind === 'ITEM' && p.target.itemId === 'python-virtualenv')).toBe(false);

    const nestRes = await retrieveCompanionKnowledgeWithDiagnostics('So sánh NestJS Express và Fastify khi giữ Multer upload file', new AbortController().signal);
    expect(nestRes.bundle.passages.some(p => p.target.kind === 'ITEM' && p.target.itemId === 'fastapi-files')).toBe(false);
  });
});

it('rejects a missing item from the same fresh snapshot without another owner GET', async () => {
  vi.mocked(getPublicRoadmapCatalog).mockClear();
  expect(await verifyCatalogItemPassagesCurrent([{ itemId: 'absent', locator: 'a', contentFingerprint: 'b' }],
    new AbortController().signal, {}, { dataset: { roadmaps: [], items: [] } } as never)).toBe(false);
  expect(getPublicRoadmapCatalog).not.toHaveBeenCalled();
});
