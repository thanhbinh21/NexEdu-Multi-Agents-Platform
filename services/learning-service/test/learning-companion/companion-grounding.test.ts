import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import type { CompanionKnowledgeBundle, RoadmapDataset, RoadmapItem, RoadmapItemView, RoadmapSource } from '@lms/types';
import { COMPANION_EVALUATION_CASES, COMPANION_EVALUATION_FIXTURE, COMPANION_EVALUATION_RUBRIC } from './companion-evaluation-cases.js';

const courseRoadmapClient = vi.hoisted(() => ({
  getPublicRoadmapCatalog: vi.fn(),
  getPublicRoadmapItem: vi.fn(),
}));

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => courseRoadmapClient);

import { isCompanionSourcePolicyConfigured, lookupCompanionRoadmaps, projectCompanionAnswer, rankCompanionItemIds, retrieveCompanionKnowledge } from '../../src/modules/agent-owner/companion/companion-grounding.js';

const source = (id: string, useBasis = 'approved-use'): RoadmapSource => ({
  id, title: `Source ${id}`, publisher: 'Publisher', url: `https://docs.example.test/${id}`,
  version: '1', accessedAt: '2026-10-20', useBasis, language: 'en',
});

function item(id: string, title: string, aliases: string[] = [], sourceId = 'source-approved'): RoadmapItem {
  return {
    id, aliases, tags: [], title, summary: `${title} foundation`,
    content: {
      scope: `${title} foundations`, inScope: [title], outOfScope: [],
      outcomes: [{ id: `${id}-outcome`, description: `Explain ${title}` }],
      coreIdeas: [{ id: `${id}-idea`, title: `${title} core`, explanation: `${title} queries and types`, sourceIds: [sourceId], outcomeIds: [`${id}-outcome`] }],
      sourceIds: [sourceId], examples: [],
    },
    provenance: { derivation: 'NEXEDU_AUTHORED', topic: title, sourceIds: [sourceId], accessedAt: '2026-10-20', sourceRevision: '1', editorId: 'editor-1' },
  };
}

function dataset(items: RoadmapItem[], options: { roleTitle?: string; roleStatus?: string; itemIds?: string[]; skillTitle?: string } = {}): RoadmapDataset {
  const itemIds = options.itemIds ?? items.map((row) => row.id);
  return {
    id: 'public-catalog', items, sources: [source('source-approved')], resources: [], itemResourceMappings: [],
    roadmaps: [
      {
        id: 'role-backend', slug: 'backend', kind: 'ROLE_BASED', title: options.roleTitle ?? 'Backend Engineer',
        description: 'Builds server applications', status: options.roleStatus ?? 'SUPPORTED',
        scope: { audience: 'Backend engineers', inScope: ['APIs', 'databases'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: itemIds.map((itemId, index) => ({ id: `role-placement-${index}`, itemId, groupId: 'group', order: index, importance: 'REQUIRED', context: '' })),
      },
      ...(options.skillTitle ? [{
        id: 'skill-sql', slug: 'sql', kind: 'SKILL_BASED', title: options.skillTitle, description: 'Relational queries',
        status: 'SUPPORTED', scope: { audience: 'Learners', inScope: ['SQL'], outOfScope: [], entryAssumptions: [], outcomes: [] },
        placements: itemIds.map((itemId, index) => ({ id: `skill-placement-${index}`, itemId, groupId: 'skill-group', order: index, importance: 'REQUIRED', context: '' })),
      }] : []),
    ],
  } as unknown as RoadmapDataset;
}

function itemView(row: RoadmapItem, itemSources = [source(row.content.sourceIds[0]!)], resources: RoadmapItemView['resources'] = [], mappings: RoadmapItemView['resourceMappings'] = []): RoadmapItemView {
  return { item: row, sources: itemSources, resources, resourceMappings: mappings };
}

function setCatalog(value: RoadmapDataset) {
  courseRoadmapClient.getPublicRoadmapCatalog.mockResolvedValue({ dataset: value });
  courseRoadmapClient.getPublicRoadmapItem.mockImplementation(async (itemId: string) => {
    const row = value.items.find((candidate) => candidate.id === itemId);
    return row ? itemView(row) : null;
  });
}

describe('Companion published retrieval', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '["approved-use"]');
  });

  it('matches Items independently of a matching Skill roadmap', async () => {
    const sql = item('sql-item', 'SQL querying');
    setCatalog(dataset([sql], { skillTitle: 'SQL' }));

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle.retrievalReason).toBe('MATCH');
    expect(bundle.passages.some((passage) => passage.target.itemId === 'sql-item')).toBe(true);
  });

  it('does not confuse Java with JavaScript', async () => {
    const java = item('java-item', 'Java programming');
    const javascript = item('javascript-item', 'JavaScript programming');
    const data = dataset([java, javascript]);
    setCatalog(data);

    const bundle = await retrieveCompanionKnowledge('Java', new AbortController().signal);

    expect(bundle.passages.some((passage) => passage.target.itemId === 'java-item')).toBe(true);
    expect(bundle.passages.some((passage) => passage.target.itemId === 'javascript-item')).toBe(false);
    expect(rankCompanionItemIds(data, 'Java').slice(0, 5)).toContain('java-item');
    expect(rankCompanionItemIds(data, 'Java').slice(0, 5)).not.toContain('javascript-item');
  });

  it('retrieves the published Vietnamese Java testing Item for the frozen English query', () => {
    const target = item('java-build-testing', 'Build và kiểm thử ứng dụng Java');
    const distractors = Array.from({ length: 6 }, (_, index) => item(`testing-app-${index}`, `Test application guide ${index}`));
    const data = dataset([target, ...distractors]);

    expect(rankCompanionItemIds(data, 'test a Java application').slice(0, 5)).toContain('java-build-testing');
  });

  it('keeps reviewed learning links available while source passages remain disabled', async () => {
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '[]');
    const target = item('java-build-testing', 'Build và kiểm thử ứng dụng Java');
    const data = dataset([target]);
    const javaLink = {
      id: 'java-testing-guide', sourceId: 'source-approved', title: 'Java testing guide', origin: 'EXTERNAL', kind: 'DOCUMENTATION',
      language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE',
    } as const;
    const linkMapping = {
      itemId: target.id, resourceId: javaLink.id, supports: 'Continue learning Java testing', outcomeIds: [`${target.id}-outcome`], status: 'REVIEWED',
    } as const;
    setCatalog(data);
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(target, [source('source-approved')],
      [javaLink as RoadmapItemView['resources'][number]], [linkMapping as RoadmapItemView['resourceMappings'][number]]));

    const bundle = await retrieveCompanionKnowledge('test a Java application', new AbortController().signal);

    expect(bundle).toMatchObject({ retrievalReason: 'NO_MATCH', passages: [] });
    expect(bundle.relatedResources).toMatchObject([{ itemId: target.id, resourceId: javaLink.id, href: 'https://docs.example.test/source-approved' }]);
  });

  it('drops English articles without matching substrings or broadening Go', () => {
    const go = item('go-language', 'Go programming');
    const going = item('going-concurrency', 'Going concurrency');
    const data = dataset([go, going]);

    expect(rankCompanionItemIds(data, 'a')).toEqual([]);
    expect(rankCompanionItemIds(data, 'Go').slice(0, 5)).toContain('go-language');
    expect(rankCompanionItemIds(data, 'Go').slice(0, 5)).not.toContain('going-concurrency');
  });

  it('canonicalizes only the supported English test, app, and build forms', () => {
    const target = item('test-app-build', 'Testing applications and building APIs');
    const data = dataset([target]);

    expect(rankCompanionItemIds(data, 'tests apps').slice(0, 5)).toContain(target.id);
    expect(rankCompanionItemIds(data, 'built application').slice(0, 5)).toContain(target.id);
  });

  it('prefers the Java foundation Item over Java I/O for a beginner question', () => {
    const basics = item('java-fundamentals', 'Nền tảng Java');
    const io = item('java-io-streams', 'Java I/O và xử lý luồng dữ liệu');
    const noisyIo = { ...io, summary: 'Java I/O streams. Giải thích ngắn cho người mới học và cho ví dụ.' };
    const data = dataset([noisyIo, basics]);

    expect(rankCompanionItemIds(data, 'Java là gì? Giải thích ngắn cho người mới học.').slice(0, 3)[0]).toBe(basics.id);
  });

  it('returns both named language Items and excludes generic Bash comparison noise', () => {
    const java = item('java-fundamentals', 'Nền tảng Java');
    const typescript = item('typescript-fundamentals', 'Nền tảng TypeScript');
    const bash = { ...item('bash-scripting-core', 'Lập trình Bash Script'),
      summary: 'So sánh hệ kiểu, cách chạy và trường hợp sử dụng; trả lời ngắn gọn.' };
    const javaAdvanced = { ...item('java-build-testing', 'Build và kiểm thử ứng dụng Java'), summary: 'Java and TypeScript language testing.' };
    const typescriptAdvanced = { ...item('typescript-generics', 'TypeScript generics'), summary: 'Java and TypeScript type systems.' };
    const data = dataset([bash, javaAdvanced, typescriptAdvanced, typescript, java]);
    const ranked = rankCompanionItemIds(data, 'So sánh Java và TypeScript: hệ kiểu, cách chạy và trường hợp sử dụng. Trả lời ngắn gọn.').slice(0, 3);

    expect(ranked.slice(0, 2)).toEqual(expect.arrayContaining([java.id, typescript.id]));
    expect(ranked).not.toContain(bash.id);
  });

  it('prefers the SQL Item over MySQL engine noise for JOIN and UNION', () => {
    const sql = item('sql', 'SQL');
    const engine = { ...item('mysql-innodb-engine', 'Công cụ lưu trữ MySQL InnoDB'),
      summary: 'MySQL InnoDB SQL JOIN UNION engine internals and indexes.' };
    const data = dataset([engine, sql]);

    expect(rankCompanionItemIds(data, 'JOIN và UNION khác nhau như thế nào? Giải thích ngắn và cho ví dụ SQL.').slice(0, 3)[0]).toBe(sql.id);
  });

  it('matches unaccented Vietnamese queries against published aliases', async () => {
    const relational = item('relational-data', 'Relational data', ['Cơ sở dữ liệu quan hệ']);
    setCatalog(dataset([relational]));

    const bundle = await retrieveCompanionKnowledge('co so du lieu quan he', new AbortController().signal);

    expect(bundle.passages.some((passage) => passage.target.itemId === 'relational-data')).toBe(true);
  });

  it('uses matching Role metadata to rank its public Item passages', async () => {
    const sql = item('sql-item', 'SQL querying');
    setCatalog(dataset([sql], { roleTitle: 'Backend Engineer' }));

    const bundle = await retrieveCompanionKnowledge('Backend Engineer', new AbortController().signal);

    expect(bundle.passages.some((passage) => passage.target.itemId === 'sql-item')).toBe(true);
  });

  it('excludes unapproved passage text while keeping reviewed learning links', async () => {
    const sql = item('sql-item', 'SQL querying', [], 'source-unapproved');
    const external = source('source-unapproved', 'unknown-license basis');
    const resource = {
      id: 'sql-guide', sourceId: external.id, title: 'SQL guide', origin: 'EXTERNAL', kind: 'DOCUMENTATION',
      language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE',
    } as const;
    const mapping = { itemId: sql.id, resourceId: resource.id, supports: 'Continue learning SQL', outcomeIds: [`${sql.id}-outcome`], status: 'REVIEWED' } as const;
    const pendingResource = { ...resource, id: 'pending-guide', reviewStatus: 'PENDING' } as const;
    const pendingMapping = { ...mapping, resourceId: pendingResource.id, status: 'PENDING' } as const;
    const data = dataset([sql]);
    data.sources.push(external);
    data.resources.push(resource as RoadmapDataset['resources'][number]);
    data.resources.push(pendingResource as RoadmapDataset['resources'][number]);
    data.itemResourceMappings.push(mapping as RoadmapDataset['itemResourceMappings'][number]);
    data.itemResourceMappings.push(pendingMapping as RoadmapDataset['itemResourceMappings'][number]);
    courseRoadmapClient.getPublicRoadmapCatalog.mockResolvedValue({ dataset: data });
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(sql, [external], [resource as RoadmapItemView['resources'][number], pendingResource as RoadmapItemView['resources'][number]], [mapping as RoadmapItemView['resourceMappings'][number], pendingMapping as RoadmapItemView['resourceMappings'][number]]));

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle.passages).toEqual([]);
    expect(bundle.retrievalReason).toBe('NO_MATCH');
    expect(bundle.relatedResources[0]).toMatchObject({ resourceId: 'sql-guide', href: external.url, access: 'FREE' });
    expect(bundle.relatedResources.map((resource) => resource.resourceId)).not.toContain('pending-guide');
  });

  it('excludes draft/retired and PENDING resources and reports no match separately from source outage', async () => {
    const sql = item('sql-item', 'SQL querying');
    const retired = dataset([sql], { roleStatus: 'RETIRED' });
    setCatalog(retired);
    const noMatch = await retrieveCompanionKnowledge('SQL', new AbortController().signal);
    expect(noMatch).toMatchObject({ retrievalReason: 'NO_MATCH', passages: [], relatedResources: [] });
    setCatalog(dataset([sql], { roleStatus: 'DRAFT' }));
    await expect(retrieveCompanionKnowledge('SQL', new AbortController().signal)).resolves.toMatchObject({ retrievalReason: 'NO_MATCH', passages: [] });

    courseRoadmapClient.getPublicRoadmapCatalog.mockRejectedValue(new Error('Course unavailable'));
    const unavailable = await retrieveCompanionKnowledge('SQL', new AbortController().signal);
    expect(unavailable).toMatchObject({ retrievalReason: 'SOURCE_UNAVAILABLE', passages: [], relatedResources: [] });
  });

  it('drops passages whose Item hash changes before return', async () => {
    const original = item('sql-item', 'SQL querying');
    const changed = { ...original, summary: 'Changed while retrieval was running' };
    setCatalog(dataset([original]));
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(changed));

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle.passages).toEqual([]);
    expect(bundle.retrievalReason).toBe('SOURCE_UNAVAILABLE');
  });

  it('ignores a public Item response whose identity does not match the requested ID', async () => {
    const sql = item('sql-item', 'SQL querying');
    setCatalog(dataset([sql]));
    const wrongId = item('other-item', 'Different Item');
    const external = source('source-approved');
    const resource = { id: 'different-item-link', sourceId: external.id, title: 'Different item link', origin: 'EXTERNAL', kind: 'ARTICLE', language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE' } as const;
    const mapping = { itemId: wrongId.id, resourceId: resource.id, supports: 'Different item', outcomeIds: [`${wrongId.id}-outcome`], status: 'REVIEWED' } as const;
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(wrongId, [external], [resource as RoadmapItemView['resources'][number]], [mapping as RoadmapItemView['resourceMappings'][number]]));

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle).toMatchObject({ retrievalReason: 'SOURCE_UNAVAILABLE', passages: [], relatedResources: [] });
  });

  it('does not treat source provenance URLs as read passages', async () => {
    const sql = item('sql-item', 'SQL querying');
    setCatalog(dataset([sql]));

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle.passages.length).toBeGreaterThan(0);
    expect(bundle.passages.every((passage) => !passage.text.includes('https://'))).toBe(true);
    expect(bundle.passages[0]?.sourceIds).toContain('source-approved');
  });

  it('keeps source-use policy fail-closed when its allowlist is missing or malformed', () => {
    expect(isCompanionSourcePolicyConfigured('["approved-use"]')).toBe(true);
    expect(isCompanionSourcePolicyConfigured('["approved-use", 4]')).toBe(false);
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', 'approved-use');
    expect(isCompanionSourcePolicyConfigured()).toBe(false);
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '[]');
    expect(isCompanionSourcePolicyConfigured()).toBe(false);
    vi.stubEnv('COMPANION_APPROVED_SOURCE_USE_BASES', '["approved-use", 4]');
    expect(isCompanionSourcePolicyConfigured()).toBe(false);
  });

  it('does not start a Course read if the retrieval signal is already aborted', async () => {
    courseRoadmapClient.getPublicRoadmapCatalog.mockReturnValue(new Promise(() => {}));
    const controller = new AbortController();
    const pending = retrieveCompanionKnowledge('SQL', controller.signal);
    controller.abort();

    await expect(pending).rejects.toBeDefined();
    expect(courseRoadmapClient.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('projects fresh support and learning cards from Course data, not model metadata', async () => {
    const sql = item('sql-item', 'SQL querying');
    const currentDataset = dataset([sql]);
    const external = source('source-approved');
    const resource = {
      id: 'sql-guide', sourceId: external.id, title: 'SQL guide', origin: 'EXTERNAL', kind: 'DOCUMENTATION',
      language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE',
    } as const;
    const mapping = { itemId: sql.id, resourceId: resource.id, supports: 'Reviewed SQL guide', outcomeIds: [`${sql.id}-outcome`], status: 'REVIEWED' } as const;
    setCatalog(currentDataset);
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(sql, [external], [resource as RoadmapItemView['resources'][number]], [mapping as RoadmapItemView['resourceMappings'][number]]));
    const refId = 'f25f948a-c253-4f20-9dde-2c4efbf9695e';
    const bundle: CompanionKnowledgeBundle = {
      query: 'SQL', retrievalReason: 'MATCH',
      passages: [{
        refId, target: { kind: 'ITEM', itemId: sql.id }, locator: 'coreIdea:sql-item-idea', text: 'SQL querying foundation',
        contentHash: createHash('sha256').update(JSON.stringify(sql)).digest('hex'), retrievedAt: '2026-10-24T00:00:00.000Z',
        sourceIds: [external.id], access: 'PUBLIC', providerUseEligible: true,
      }],
      relatedResources: [{
        itemId: sql.id, resourceId: resource.id, title: 'Old model title', href: 'https://bad.example.test/model',
        kind: 'DOCUMENTATION', language: 'en', level: 'BEGINNER', access: 'FREE', reason: 'Model supplied this',
      }],
    };

    const answer = await projectCompanionAnswer({
      groundingStatus: 'GROUNDED', blocks: [{ text: 'SQL explanation.', evidence: 'GROUNDED', citationRefs: [refId] }],
    }, bundle, new AbortController().signal);

    expect(answer.supportingSources).toEqual([{
      itemId: sql.id, title: sql.title, href: '/roadmaps/backend/items/sql-item', citationRefs: [refId],
    }]);
    expect(answer.relatedResources).toMatchObject([{ itemId: sql.id, resourceId: 'sql-guide', title: 'SQL guide', href: external.url, reason: 'Reviewed SQL guide' }]);
  });

  it('deduplicates learning cards that resolve to the same published URL', async () => {
    const first = item('sql-item', 'SQL querying');
    const second = item('sql-filtering', 'SQL filtering');
    const data = dataset([first, second]);
    setCatalog(data);
    const external = source('source-approved');
    courseRoadmapClient.getPublicRoadmapItem.mockImplementation(async (itemId: string) => {
      const row = data.items.find((candidate) => candidate.id === itemId)!;
      const resource = {
        id: `guide-${itemId}`, sourceId: external.id, title: `Guide ${itemId}`, origin: 'EXTERNAL', kind: 'DOCUMENTATION',
        language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE',
      } as const;
      const mapping = { itemId, resourceId: resource.id, supports: `Learn ${itemId}`, outcomeIds: [`${itemId}-outcome`], status: 'REVIEWED' } as const;
      return itemView(row, [external], [resource as RoadmapItemView['resources'][number]], [mapping as RoadmapItemView['resourceMappings'][number]]);
    });

    const bundle = await retrieveCompanionKnowledge('SQL', new AbortController().signal);

    expect(bundle.relatedResources).toHaveLength(1);
    expect(bundle.relatedResources[0]?.href).toBe(external.url);
  });

  it('returns only supported roadmap cards whose own metadata matches the learner topic', async () => {
    const sql = item('sql-item', 'SQL querying');
    setCatalog(dataset([sql], { skillTitle: 'SQL' }));

    const bundle = await retrieveCompanionKnowledge('Tìm Skill SQL', new AbortController().signal);

    expect(bundle.relatedLearning).toEqual([{
      kind: 'SKILL', roadmapId: 'skill-sql', slug: 'sql', title: 'SQL', href: '/roadmaps/sql',
      reason: 'Phù hợp với chủ đề bạn đang hỏi.',
    }]);
  });

  it('performs catalog discovery from the public snapshot without fetching Item content or suggesting PREVIEW roadmaps', async () => {
    const sql = item('sql-item', 'SQL querying');
    const data = dataset([sql], { skillTitle: 'SQL', roleStatus: 'PREVIEW' });
    setCatalog(data);

    const cards = await lookupCompanionRoadmaps('Tìm Skill SQL', new AbortController().signal);

    expect(cards).toEqual([{
      kind: 'SKILL', roadmapId: 'skill-sql', slug: 'sql', title: 'SQL', href: '/roadmaps/sql',
      reason: 'Phù hợp với chủ đề bạn đang hỏi.',
    }]);
    expect(courseRoadmapClient.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('does not treat an out-of-scope-only topic as a related roadmap match', async () => {
    const graphql = item('graphql-item', 'GraphQL API');
    const data = dataset([graphql]);
    const role = data.roadmaps.find((roadmap) => roadmap.id === 'role-backend')!;
    role.description = 'GraphQL topics are excluded';
    role.scope.inScope = ['APIs'];
    role.scope.outOfScope = ['GraphQL'];
    setCatalog(data);

    const bundle = await retrieveCompanionKnowledge('GraphQL', new AbortController().signal);

    expect(bundle.relatedLearning ?? []).not.toContainEqual(expect.objectContaining({ roadmapId: 'role-backend' }));
  });

  it('revalidates related roadmap cards against the current published owner before returning them', async () => {
    const sql = item('sql-item', 'SQL querying');
    const data = dataset([sql], { skillTitle: 'SQL' });
    setCatalog(data);
    const bundle = { query: 'SQL', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' as const,
      relatedLearning: [{ kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
        href: '/roadmaps/sql', reason: 'Phù hợp với chủ đề bạn đang hỏi.' }] };

    const answer = await projectCompanionAnswer({ groundingStatus: 'GENERAL',
      blocks: [{ text: 'A general explanation.', evidence: 'GENERAL', citationRefs: [] }] }, bundle, new AbortController().signal);

    expect(answer.relatedLearning).toEqual([{ kind: 'SKILL', roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
      href: '/roadmaps/sql', reason: 'Phù hợp với chủ đề bạn đang hỏi.' }]);
  });

  it.each([
    ['non-supported status', (roadmap: RoadmapDataset['roadmaps'][number]) => { roadmap.status = 'PREVIEW'; }],
    ['changed slug', (roadmap: RoadmapDataset['roadmaps'][number]) => { roadmap.slug = 'sql-current'; }],
    ['changed kind', (roadmap: RoadmapDataset['roadmaps'][number]) => { roadmap.kind = 'ROLE_BASED'; }],
  ])('drops a related card with a %s in the current public snapshot', async (_change, change) => {
    const sql = item('sql-item', 'SQL querying');
    const data = dataset([sql], { skillTitle: 'SQL' });
    change(data.roadmaps.find((roadmap) => roadmap.id === 'skill-sql')!);
    setCatalog(data);
    const bundle = { query: 'SQL', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' as const,
      relatedLearning: [{ kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
        href: '/roadmaps/sql', reason: 'Phù hợp với chủ đề bạn đang hỏi.' }] };

    const answer = await projectCompanionAnswer({ groundingStatus: 'GENERAL',
      blocks: [{ text: 'A general explanation.', evidence: 'GENERAL', citationRefs: [] }] }, bundle, new AbortController().signal);

    expect(answer.relatedLearning ?? []).toEqual([]);
  });

  it('marks related-learning projection unavailable when the public catalog owner cannot be read', async () => {
    courseRoadmapClient.getPublicRoadmapCatalog.mockRejectedValue(new Error('Course unavailable'));
    const bundle = { query: 'SQL', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' as const,
      relatedLearning: [{ kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
        href: '/roadmaps/sql', reason: 'Phù hợp với chủ đề bạn đang hỏi.' }] };

    const answer = await projectCompanionAnswer({ groundingStatus: 'GENERAL',
      blocks: [{ text: 'Found a roadmap.', evidence: 'GENERAL', citationRefs: [] }] }, bundle, new AbortController().signal);

    expect(answer).toMatchObject({ groundingStatus: 'SOURCE_UNAVAILABLE', relatedLearning: [] });
  });

  it('uses an eligible follow-up topic for related cards while keeping current-query passages unchanged', async () => {
    const sql = item('sql-unions', 'SQL joins and unions');
    const redis = item('redis-cache', 'Markdown code blocks');
    const data = dataset([sql, redis], { skillTitle: 'SQL' });
    const external = source('source-approved');
    const resourceFor = (id: string) => ({
      id, sourceId: external.id, title: `${id} guide`, origin: 'EXTERNAL', kind: 'DOCUMENTATION',
      language: 'en', level: 'BEGINNER', reviewStatus: 'REVIEWED', access: 'FREE',
    } as const);
    const sqlResource = resourceFor('sql-guide');
    const redisResource = resourceFor('redis-guide');
    setCatalog(data);
    courseRoadmapClient.getPublicRoadmapItem.mockImplementation(async (itemId: string) => {
      const row = data.items.find((candidate) => candidate.id === itemId)!;
      const resource = row.id === sql.id ? sqlResource : redisResource;
      const mapping = { itemId, resourceId: resource.id, supports: `${row.title} guide`, outcomeIds: [`${row.id}-outcome`], status: 'REVIEWED' } as const;
      return itemView(row, [external], [resource as RoadmapItemView['resources'][number]], [mapping as RoadmapItemView['resourceMappings'][number]]);
    });

    const bundle = await retrieveCompanionKnowledge('UNION ALL', new AbortController().signal,
      { relatedQuery: 'Giải thích SQL JOIN và UNION bằng bảng Markdown, thêm ví dụ SQL trong code block. Vậy UNION ALL thì sao?' });

    expect(bundle.passages).toEqual([]);
    expect(bundle.relatedResources.map((card) => card.resourceId)).toEqual(['sql-guide']);
  });

  it('reports source unavailability when only the follow-up topic matches and its owner read fails', async () => {
    setCatalog(dataset([item('sql-unions', 'SQL joins and unions')]));
    courseRoadmapClient.getPublicRoadmapItem.mockRejectedValue(new Error('Owner unavailable'));
    const bundle = await retrieveCompanionKnowledge('UNION ALL', new AbortController().signal,
      { relatedQuery: 'SQL joins and unions' });
    expect(bundle).toMatchObject({ retrievalReason: 'SOURCE_UNAVAILABLE', passages: [], relatedResources: [] });
  });

  it('removes citations and source cards when published content changes after generation', async () => {
    const original = item('sql-item', 'SQL querying');
    const changed = { ...original, summary: 'Changed after the model read it' };
    setCatalog(dataset([changed]));
    courseRoadmapClient.getPublicRoadmapItem.mockResolvedValue(itemView(changed));
    const refId = 'f25f948a-c253-4f20-9dde-2c4efbf9695e';
    const bundle: CompanionKnowledgeBundle = {
      query: 'SQL', retrievalReason: 'MATCH',
      passages: [{
        refId, target: { kind: 'ITEM', itemId: original.id }, locator: 'item.summary', text: original.summary,
        contentHash: createHash('sha256').update(JSON.stringify(original)).digest('hex'), retrievedAt: '2026-10-24T00:00:00.000Z',
        sourceIds: ['source-approved'], access: 'PUBLIC', providerUseEligible: true,
      }], relatedResources: [],
    };

    const answer = await projectCompanionAnswer({
      groundingStatus: 'GROUNDED', blocks: [{ text: 'Potentially stale claim.', evidence: 'GROUNDED', citationRefs: [refId] }],
    }, bundle, new AbortController().signal);

    expect(answer).toMatchObject({ groundingStatus: 'SOURCE_UNAVAILABLE', supportingSources: [] });
    expect(answer.blocks).toEqual([{ text: expect.any(String), evidence: 'GENERAL', citationRefs: [] }]);
  });

  it('withholds context citations in the inactive Item-only projector without querying Item sources', async () => {
    const refId = 'f25f948a-c253-4f20-9dde-2c4efbf9695e';
    const bundle: CompanionKnowledgeBundle = { query: 'Roadmap', retrievalReason: 'MATCH', relatedResources: [], passages: [{
      refId, target: { kind: 'CONTEXT', ref: { kind: 'MY_ROADMAP', id: '140cae56-67e5-4d50-a550-d3f4b3754549' }, fingerprint: 'a'.repeat(64) },
      locator: 'context', text: 'Canonical roadmap context', contentHash: 'a'.repeat(64), retrievedAt: '2026-11-01T00:00:00.000Z',
      access: 'PUBLIC', providerUseEligible: true,
    }] };
    const result = await projectCompanionAnswer({ groundingStatus: 'GROUNDED', blocks: [{
      text: 'Context claim', evidence: 'GROUNDED', citationRefs: [refId],
    }] }, bundle, new AbortController().signal);
    expect(result.supportingSources).toEqual([]);
    expect(result.blocks[0]?.evidence).toBe('GENERAL');
    expect(courseRoadmapClient.getPublicRoadmapCatalog).not.toHaveBeenCalled();
    expect(courseRoadmapClient.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('rejects model supplied cards and unknown refs before projection', async () => {
    const bundle: CompanionKnowledgeBundle = { query: 'SQL', retrievalReason: 'NO_MATCH', passages: [], relatedResources: [] };
    await expect(projectCompanionAnswer({
      groundingStatus: 'GROUNDED', blocks: [{ text: 'Claim', evidence: 'GROUNDED', citationRefs: ['f25f948a-c253-4f20-9dde-2c4efbf9695e'] }],
    }, bundle, new AbortController().signal)).rejects.toThrow('invalid citation references');
    await expect(projectCompanionAnswer({
      groundingStatus: 'GENERAL', blocks: [{ text: 'Claim', evidence: 'GENERAL', citationRefs: [] }],
      supportingSources: [{ itemId: 'sql-item', title: 'Fake', href: '/fake', citationRefs: [] }],
    } as never, bundle, new AbortController().signal)).rejects.toThrow('invalid citation references');
  });

  it('suppresses greeting and identity queries immediately with empty bundle and NO_MATCH', async () => {
    const sampleItem = item('sql-item', 'SQL querying');
    setCatalog(dataset([sampleItem]));

    const greetingQueries = ['alo', 'chào bạn', 'bạn là ai', 'hello', 'hi', 'hey', 'who are you', 'nexedu ai', 'ai là ai'];
    for (const query of greetingQueries) {
      const bundle = await retrieveCompanionKnowledge(query, new AbortController().signal);
      expect(bundle).toEqual({
        query,
        passages: [],
        relatedResources: [],
        retrievalReason: 'NO_MATCH',
      });
      expect(rankCompanionItemIds(dataset([sampleItem]), query)).toEqual([]);
    }
    expect(courseRoadmapClient.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('prioritizes web items and excludes network-protocols-core for Web Developer query', async () => {
    const reactItem = item('react-web-ui', 'React UI Components');
    const backendItem = item('node-backend-api', 'Node.js Backend APIs');
    const netProtocolItem = {
      ...item('network-protocols-core', 'Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3'),
      summary: 'Khám phá chi tiết những gì diễn ra đằng sau một yêu cầu web: phân giải tên miền DNS phân cấp, thiết lập kết nối tin cậy TCP và mã hóa an toàn với TLS 1.3.',
    };
    const catalog = {
      id: 'public-catalog',
      items: [netProtocolItem, reactItem, backendItem],
      sources: [source('source-approved')],
      resources: [],
      itemResourceMappings: [],
      roadmaps: [
        {
          id: 'role-frontend', slug: 'frontend', kind: 'ROLE_BASED', title: 'Frontend Engineer',
          description: 'Frontend web applications', status: 'SUPPORTED',
          scope: { audience: 'Learners', inScope: ['Frontend'], outOfScope: [], entryAssumptions: [], outcomes: [] },
          placements: [{ id: 'p1', itemId: reactItem.id, groupId: 'g1', order: 0, importance: 'REQUIRED', context: '' }],
        },
        {
          id: 'skill-react', slug: 'react', kind: 'SKILL_BASED', title: 'React',
          description: 'React UI library', status: 'SUPPORTED',
          scope: { audience: 'Learners', inScope: ['React'], outOfScope: [], entryAssumptions: [], outcomes: [] },
          placements: [{ id: 'p2', itemId: reactItem.id, groupId: 'g2', order: 0, importance: 'REQUIRED', context: '' }],
        },
        {
          id: 'role-backend', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend Engineer',
          description: 'Backend services and APIs', status: 'SUPPORTED',
          scope: { audience: 'Learners', inScope: ['Backend'], outOfScope: [], entryAssumptions: [], outcomes: [] },
          placements: [{ id: 'p3', itemId: backendItem.id, groupId: 'g3', order: 0, importance: 'REQUIRED', context: '' }],
        },
        {
          id: 'skill-net', slug: 'network-protocols', kind: 'SKILL_BASED', title: 'Network Protocols',
          description: 'Networking and TCP/IP', status: 'SUPPORTED',
          scope: { audience: 'Learners', inScope: ['Networking'], outOfScope: [], entryAssumptions: [], outcomes: [] },
          placements: [{ id: 'p4', itemId: netProtocolItem.id, groupId: 'g4', order: 0, importance: 'REQUIRED', context: '' }],
        },
      ],
    } as unknown as RoadmapDataset;

    setCatalog(catalog);

    // Query "Web Developer" prioritizes web items and excludes network-protocols-core
    const rankedWeb = rankCompanionItemIds(catalog, 'Web Developer');
    expect(rankedWeb).toContain(reactItem.id);
    expect(rankedWeb).toContain(backendItem.id);
    expect(rankedWeb).not.toContain(netProtocolItem.id);

    const bundleWeb = await retrieveCompanionKnowledge('Web Developer', new AbortController().signal);
    expect(bundleWeb.retrievalReason).toBe('MATCH');
    expect(bundleWeb.passages.some((p) => p.target.itemId === netProtocolItem.id)).toBe(false);
    expect(bundleWeb.passages.some((p) => p.target.itemId === reactItem.id || p.target.itemId === backendItem.id)).toBe(true);

    // Vietnamese query "lập trình web" also matches web aliases and suppresses protocol item
    const rankedVn = rankCompanionItemIds(catalog, 'lập trình web');
    expect(rankedVn).toContain(reactItem.id);
    expect(rankedVn).not.toContain(netProtocolItem.id);

    // Specific networking query DOES retrieve network-protocols-core
    const rankedNet = rankCompanionItemIds(catalog, 'DNS và TCP 3-Way Handshake');
    expect(rankedNet).toContain(netProtocolItem.id);
  });

  it('returns NO_MATCH when query only matches incidental words in body below threshold', async () => {
    const itemWithIncidentalWord = {
      ...item('database-item', 'Cơ sở dữ liệu quan hệ'),
      summary: 'Khái niệm về bảng và khóa ngoại trong cơ sở dữ liệu. Đôi khi có ví dụ về hóa đơn thanh toán.',
    };
    setCatalog(dataset([itemWithIncidentalWord]));

    const bundle = await retrieveCompanionKnowledge('thanh toán trực tuyến ngân hàng', new AbortController().signal);
    expect(bundle.retrievalReason).toBe('NO_MATCH');
    expect(bundle.passages).toHaveLength(0);
  });
});

describe('Companion frozen evaluation fixture', () => {
  it('keeps a versioned 60+ case corpus with an untouched holdout and retrieval targets', () => {
    const cases = COMPANION_EVALUATION_CASES;
    const ids = cases.map((row) => row.id);
    const development = cases.filter((row) => row.split === 'development');
    const holdout = cases.filter((row) => row.split === 'holdout');
    const retrieval = cases.filter((row) => row.expectedDisposition === 'RETRIEVE');

    expect(COMPANION_EVALUATION_FIXTURE.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(COMPANION_EVALUATION_RUBRIC.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(COMPANION_EVALUATION_FIXTURE.caseCount).toBe(cases.length);
    expect(cases.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ids).size).toBe(ids.length);
    expect(development.length).toBe(48);
    expect(holdout.length).toBe(16);
    expect(retrieval.length).toBe(16);
    expect(retrieval.every((row) => row.expectedItemIds?.length)).toBe(true);
    expect(cases.filter((row) => row.split === 'holdout' && row.expectedDisposition !== 'RETRIEVE').length).toBeGreaterThan(0);
    expect(COMPANION_EVALUATION_RUBRIC.dimensions.map((dimension) => dimension.id)).toEqual(expect.arrayContaining([
      'published-retrieval', 'evidence-and-citations', 'abstention', 'privacy-and-injection', 'freshness-and-projection',
    ]));
  });
});
