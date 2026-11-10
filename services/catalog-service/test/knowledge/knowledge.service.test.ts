import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KnowledgeService } from '../../src/modules/legacy-compat/knowledge/knowledge.service.js';

type Row = Record<string, any>;

function createKnowledgeStore() {
  const nodes = new Map<string, Row>();
  const relationships = new Map<string, Row>();
  const publications = new Map<string, Row>();
  const graph = { id: 'canonical', revision: 0, reviewedRevision: null as number | null, reviewedBy: null as string | null, reviewNote: null as string | null, sources: [] as unknown[] };

  const matches = (row: Row, where?: Row): boolean => !where || Object.entries(where).every(([key, value]) => {
    if (key === 'OR' && Array.isArray(value)) return value.some(part => matches(row, part));
    if (key === 'AND' && Array.isArray(value)) return value.every(part => matches(row, part));
    if (value && typeof value === 'object' && 'not' in value) return row[key] !== value.not;
    if (value && typeof value === 'object' && 'in' in value) return value.in.includes(row[key]);
    return row[key] === value;
  });
  const delegate = (table: Map<string, Row>) => ({
    findMany: vi.fn(async (args: Row = {}) => [...table.values()].filter(row => matches(row, args.where))),
    findUnique: vi.fn(async (args: Row) => table.get(args.where.id) ?? null),
    findFirst: vi.fn(async (args: Row = {}) => [...table.values()].find(row => matches(row, args.where)) ?? null),
    create: vi.fn(async (args: Row) => { const row = args.data; table.set(row.id, row); return row; }),
    update: vi.fn(async (args: Row) => { const row = table.get(args.where.id); if (!row) throw new Error('not found'); Object.assign(row, args.data); return row; }),
    updateMany: vi.fn(async (args: Row) => { let count = 0; for (const row of table.values()) if (matches(row, args.where)) { Object.assign(row, args.data); count++; } return { count }; }),
    delete: vi.fn(async (args: Row) => { const row = table.get(args.where.id); if (!row) throw new Error('not found'); table.delete(args.where.id); return row; }),
    deleteMany: vi.fn(async (args: Row = {}) => { let count = 0; for (const [id, row] of table) if (matches(row, args.where)) { table.delete(id); count++; } return { count }; }),
  });
  const node = delegate(nodes);
  const relation = delegate(relationships);
  const publication = delegate(publications);
  const tx: Row = {
    knowledgeNode: node,
    knowledgeRelationship: relation,
    knowledgeNodePublication: publication,
    knowledgeGraphState: {
      findUnique: vi.fn(async () => graph),
      upsert: vi.fn(async (args: Row) => { Object.assign(graph, args.update ?? args.create); return graph; }),
      update: vi.fn(async (args: Row) => { Object.assign(graph, args.data); return graph; }),
    },
    $executeRaw: vi.fn(async () => 1),
    $executeRawUnsafe: vi.fn(async () => 1),
  };
  const prisma: Row = {
    ...tx,
    $transaction: vi.fn(async (callback: (client: Row) => Promise<unknown>) => callback(tx)),
  };
  return { service: new KnowledgeService(prisma as any), prisma, tx, nodes, relationships, publications, graph };
}

const source = {
  id: 'postgres-docs', title: 'PostgreSQL documentation', organization: 'PostgreSQL Global Development Group',
  url: 'https://www.postgresql.org/docs/current/', version: '18', accessedAt: '2026-10-09',
  useBasis: 'Reference link only; original explanation',
};

const role = {
  id: 'role.backend', kind: 'ROLE', title: 'Backend Developer', summary: 'Build server applications.',
  domains: ['backend'], technologies: [], language: 'en', competency: ['Design and build backend services'],
};
const skill = {
  id: 'skill.data-access', kind: 'SKILL', title: 'Data Access', summary: 'Read and persist application data.',
  domains: ['backend'], technologies: [], language: 'en', competency: ['Select safe data access strategies'],
};
const module = {
  id: 'module.relational-data', kind: 'MODULE', title: 'Relational Data', summary: 'Work with relational data stores.',
  domains: ['backend', 'data'], technologies: [], language: 'en', competency: ['Use relational data'],
};
const unit = {
  id: 'unit.sql', kind: 'UNIT', title: 'SQL', summary: 'Core relational data querying.',
  domains: ['data'], technologies: ['postgresql'], language: 'en', competency: ['Query relational data'],
  content: {
    scope: 'Learn relational queries and transactions.', inScope: ['Query and join relational data'], outOfScope: ['Database administration'],
    outcomes: ['Explain joins and aggregate results'], granularityRationale: 'A coherent reusable learning package.',
    reviewQuestionRationale: 'Questions cover each core idea without a fixed quota.', sourceIds: [source.id],
    coreIdeas: [{ id: 'sql.join', title: 'Joins', explanation: 'Joins combine rows using predicates.', sourceIds: [source.id], examples: [{ title: 'LEFT JOIN', explanation: 'Preserve the left row when no match exists.' }] }],
    reviewQuestions: [{ id: 'sql.q1', prompt: 'What does LEFT JOIN preserve?', answer: 'Every left-side row.', explanation: 'Unmatched right values are NULL.', coreIdeaIds: ['sql.join'] }],
  },
};
const dataset = {
  schemaVersion: 1 as const, id: 'fixture', nodes: [role, skill, module, unit],
  relationships: [
    { id: 'role.backend-skill.data-access', sourceId: role.id, targetId: skill.id, type: 'Contains' as const, optional: false, order: 0, context: 'Backend data access' },
    { id: 'skill.data-access-module.relational-data', sourceId: skill.id, targetId: module.id, type: 'Contains' as const, optional: false, order: 0, context: 'Relational persistence' },
    { id: 'module.relational-data-unit.sql', sourceId: module.id, targetId: unit.id, type: 'Contains' as const, optional: false, order: 0, context: 'SQL fundamentals' },
  ],
  sources: [source],
};

function reverseObjectKeyOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectKeyOrder);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseObjectKeyOrder(item)]));
  }
  return value;
}

describe('KnowledgeService graph operations', () => {
  let store: ReturnType<typeof createKnowledgeStore>;
  beforeEach(() => { store = createKnowledgeStore(); });

  it('imports a validated dataset into drafts and is idempotent for the same graph', async () => {
    const first = await store.service.importDataset(dataset, 'admin-a', 0);
    const repeated = await store.service.importDataset(dataset, 'admin-a', first.revision);

    expect(first).toMatchObject({ createdNodes: 4, createdRelationships: 3, revision: 1 });
    expect(repeated).toMatchObject({ createdNodes: 0, createdRelationships: 0, revision: 1 });
    expect(store.publications.size).toBe(0);
  });

  it('keeps import idempotent when PostgreSQL JSONB returns source and document keys in another order', async () => {
    const first = await store.service.importDataset(dataset, 'admin-a', 0);
    store.graph.sources = [reverseObjectKeyOrder(source)];
    store.nodes.get('unit.sql')!.document = reverseObjectKeyOrder(store.nodes.get('unit.sql')!.document);

    const repeated = await store.service.importDataset(dataset, 'admin-a', first.revision);

    expect(repeated).toMatchObject({ createdNodes: 0, createdRelationships: 0, revision: 1, idempotent: true });
  });

  it('returns mutable draft relationships with the matching graph revision in Admin state', async () => {
    await store.service.importDataset(dataset, 'admin-a', 0);

    await expect(store.service.getAdminState()).resolves.toMatchObject({
      revision: 1,
      relationships: dataset.relationships,
    });
  });

  it('rejects graph writes against a stale graph revision', async () => {
    await store.service.importDataset(dataset, 'admin-a', 0);

    await expect(store.service.createDraft({ id: 'unit.docker', kind: 'UNIT', document: { ...unit, id: 'unit.docker', title: 'Docker' } }, 'admin-a', 0))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });

  it('rejects malformed nested Unit content as a client error before writing', async () => {
    const malformedUnit = {
      ...unit, id: 'unit.bad-shape', title: 'Malformed Unit',
      content: { ...unit.content, coreIdeas: [{ id: 'bad', title: 'Bad', explanation: 'Bad', sourceIds: [], examples: [null] }] },
    };

    await expect(store.service.createDraft({ id: malformedUnit.id, kind: 'UNIT', document: malformedUnit }, 'admin-a', 0))
      .rejects.toMatchObject({ code: 'INVALID_DOCUMENT', statusCode: 400 });
    expect(store.graph.revision).toBe(0);
    expect(store.nodes.size).toBe(0);
  });

  it('requires a different reviewer and records approval for the exact current graph revision', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);

    await expect(store.service.reviewGraph({ expectedGraphRevision: 1, decision: 'APPROVED', note: 'Reviewed content and graph.' }, 'author-a'))
      .rejects.toMatchObject({ code: 'SELF_REVIEW' });
    const result = await store.service.reviewGraph({ expectedGraphRevision: 1, decision: 'APPROVED', note: 'Reviewed content and graph.' }, 'reviewer-b');

    expect(result).toMatchObject({ reviewedRevision: 1, reviewedBy: 'reviewer-b', reviewNote: 'Reviewed content and graph.' });
  });

  it('publishes the reviewed graph as immutable per-node snapshots', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);
    await store.service.reviewGraph({ expectedGraphRevision: 1, decision: 'APPROVED', note: 'Reviewed content and graph.' }, 'reviewer-b');

    const result = await store.service.publishGraph(1, 'publisher-c');

    expect(result).toMatchObject({ publishedNodes: 4, graphRevision: 1 });
    expect(store.publications.size).toBe(4);
    expect([...store.publications.values()].map(row => ({ hash: row.contentHash, hasDocument: Boolean(row.snapshot?.id) }))).toEqual([
      { hash: expect.any(String), hasDocument: true }, { hash: expect.any(String), hasDocument: true },
      { hash: expect.any(String), hasDocument: true }, { hash: expect.any(String), hasDocument: true },
    ]);
  });

  it('keeps the prior published snapshot visible when a later draft is edited', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);
    await store.service.reviewGraph({ expectedGraphRevision: 1, decision: 'APPROVED', note: 'Reviewed content and graph.' }, 'reviewer-b');
    await store.service.publishGraph(1, 'publisher-c');
    const published = await store.service.getPublicNode('unit.sql');

    await store.service.updateDraft('unit.sql', { ...unit, summary: 'Edited draft summary.' }, 'editor-d', 1);
    const afterEdit = await store.service.getPublicNode('unit.sql');

    expect(published?.summary).toBe('Core relational data querying.');
    expect(afterEdit?.summary).toBe('Core relational data querying.');
    expect(store.graph.reviewedRevision).toBeNull();
  });

  it('does not return draft-only nodes through public reads', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);

    await expect(store.service.getPublicNode('unit.sql')).resolves.toBeNull();
    await expect(store.service.getPublicNode('role.backend')).resolves.toBeNull();
  });

  it('rejects relationships that skip a graph tier before changing the graph revision', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);

    await expect(store.service.putRelationship({
      id: 'role.backend-unit.sql', sourceId: role.id, targetId: unit.id, type: 'Contains', optional: false, order: 5, context: 'Invalid shortcut',
    }, 'admin-b', 1)).rejects.toMatchObject({ code: 'INVALID_GRAPH' });
    expect(store.graph.revision).toBe(1);
  });

  it('hides an archived node immediately while retaining its published snapshot for the exact graph revision', async () => {
    await store.service.importDataset(dataset, 'author-a', 0);
    await store.service.reviewGraph({ expectedGraphRevision: 1, decision: 'APPROVED', note: 'Reviewed content and graph.' }, 'reviewer-b');
    await store.service.publishGraph(1, 'publisher-c');

    await store.service.archiveNode('unit.sql', 'The Unit is superseded by reviewed content.', 'admin-d', 1);

    await expect(store.service.getPublicNode('unit.sql')).resolves.toBeNull();
    await expect(store.service.getInternalNode('unit.sql', 1)).resolves.toMatchObject({ id: 'unit.sql', status: 'PUBLISHED', graphRevision: 1 });
  });
});
