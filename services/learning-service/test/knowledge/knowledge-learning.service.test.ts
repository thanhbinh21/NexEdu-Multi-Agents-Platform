import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KnowledgeLearningError, KnowledgeLearningService } from '../../src/modules/roadmap-knowledge/knowledge/knowledge-learning.service.js';
import { getKnowledgeGraphSnapshot } from '../../src/modules/roadmap-knowledge/clients/course-knowledge-client.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-knowledge-client.js', () => ({ getKnowledgeGraphSnapshot: vi.fn() }));

const unitContent = {
  scope: 'SQL foundations', inScope: ['queries'], outOfScope: ['database administration'], outcomes: ['Read a query'],
  granularityRationale: 'A coherent course-sized unit', reviewQuestionRationale: 'Core checks',
  coreIdeas: [{ id: 'core.query', title: 'Query', explanation: 'A query reads data.', examples: [], sourceIds: ['src.sql'] }],
  reviewQuestions: [
    { id: 'q.sql-1', prompt: 'Which clause filters rows?', answer: 'WHERE', explanation: 'WHERE filters rows.', options: ['WHERE', 'ORDER BY'], correctOption: 0, coreIdeaIds: ['core.query'] },
    { id: 'q.sql-2', prompt: 'Explain a query plan.', answer: 'It describes execution.', explanation: 'Plans show execution strategy.', coreIdeaIds: ['core.query'] },
  ], sourceIds: ['src.sql'],
};
const nodes: any[] = [
  { id: 'role.backend', kind: 'ROLE', title: 'Backend Developer', summary: 'Backend', technologies: [], competency: [], sources: [], relationships: [] },
  { id: 'skill.persistence', kind: 'SKILL', title: 'Persistence', summary: 'Data access', technologies: [], competency: [], sources: [], relationships: [] },
  { id: 'module.sql', kind: 'MODULE', title: 'Database access', summary: 'Queries', technologies: [], competency: [], sources: [], relationships: [] },
  { id: 'unit.sql', kind: 'UNIT', title: 'SQL', summary: 'SQL foundations', technologies: [], competency: [], content: unitContent, sources: [{ id: 'src.sql', title: 'SQL docs', organization: 'PostgreSQL', url: 'https://example.test/sql', version: 'current', accessedAt: '2026-10-09', useBasis: 'link-only' }], relationships: [] },
  { id: 'unit.prereq', kind: 'UNIT', title: 'Data modeling', summary: 'Relational data', technologies: [], competency: [], content: unitContent, sources: [], relationships: [] },
];
const relationships: any[] = [
  { id: 'e1', sourceId: 'role.backend', targetId: 'skill.persistence', type: 'Contains', optional: false, order: 0, context: 'Persistence competence' },
  { id: 'e2', sourceId: 'skill.persistence', targetId: 'module.sql', type: 'Contains', optional: false, order: 0, context: 'Use data stores' },
  { id: 'e3', sourceId: 'module.sql', targetId: 'unit.sql', type: 'Contains', optional: false, order: 0, context: 'Shared SQL foundation' },
  { id: 'r1', sourceId: 'unit.sql', targetId: 'unit.prereq', type: 'Requires', optional: false, order: 0, context: 'Relational model first' },
];

function graph(revision = 3) { return { nodes, relationships, graphRevision: revision }; }

function prisma() {
  const pathRows: any[] = [];
  const attempts: any[] = [];
  const db: any = {
    knowledgeLearningPath: {
      findUnique: vi.fn(async ({ where }: any) => pathRows.find(row => row.id === where.id || row.ownerId_createKey?.ownerId === where.ownerId_createKey?.ownerId && row.createKey === where.ownerId_createKey?.createKey) ?? null),
      findFirst: vi.fn(async ({ where }: any) => pathRows.find(row => row.id === where.id && row.ownerId === where.ownerId) ?? null),
      findMany: vi.fn(async ({ where }: any) => pathRows.filter(row => row.ownerId === where.ownerId && (!where.status || row.status === where.status))),
      create: vi.fn(async ({ data }: any) => { const row = { id: `path-${pathRows.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() }; pathRows.push(row); return row; }),
      updateMany: vi.fn(async ({ where, data }: any) => { const row = pathRows.find(item => item.id === where.id && item.ownerId === where.ownerId && item.revision === where.revision); if (!row) return { count: 0 }; Object.assign(row, data, { updatedAt: new Date() }); return { count: 1 }; }),
    },
    knowledgeReviewAttempt: {
      findUnique: vi.fn(async ({ where }: any) => attempts.find(row => row.userId === where.userId_idempotencyKey?.userId && row.idempotencyKey === where.userId_idempotencyKey?.idempotencyKey) ?? null),
      findMany: vi.fn(async ({ where }: any) => {
        const matches = (row: any, filter: any) => (filter.pathId === undefined || (typeof filter.pathId === 'object' ? row.pathId !== null && row.pathId !== filter.pathId.not : row.pathId === filter.pathId))
          && (filter.unitNodeId === undefined || (typeof filter.unitNodeId === 'string' ? row.unitNodeId === filter.unitNodeId : filter.unitNodeId.in.includes(row.unitNodeId)))
          && (filter.graphRevision === undefined || row.graphRevision === filter.graphRevision);
        return attempts.filter(row => row.userId === where.userId
          && (where.OR ? where.OR.some((filter: any) => matches(row, filter)) : matches(row, where)));
      }),
      create: vi.fn(async ({ data }: any) => { const row = { id: `review-${attempts.length + 1}`, ...data, attemptedAt: new Date() }; attempts.push(row); return row; }),
    },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(db)),
  };
  return db;
}

describe('KnowledgeLearningService', () => {
  beforeEach(() => vi.mocked(getKnowledgeGraphSnapshot).mockReset().mockResolvedValue(graph() as any));

  it('creates an entry path from the current graph and reports prerequisites without adding them', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const result = await service.createPath('learner-1', {
      idempotencyKey: 'create-path-0001', title: 'Backend with SQL', graphRevision: 3, entryNodeId: 'role.backend',
    });

    expect(result.graphRevision).toBe(3);
    expect(result.items.map(item => item.nodeId)).toEqual(['unit.sql']);
    expect(result.missingPrerequisites).toEqual([{ nodeId: 'unit.prereq', title: 'Data modeling', requiredByUnitIds: ['unit.sql'] }]);
    expect(db.knowledgeLearningPath.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ ownerId: 'learner-1', graphRevision: 3, status: 'ACTIVE' }) }));
  });

  it('rejects historical or unpublished graph revisions for a new path', async () => {
    const service = new KnowledgeLearningService(prisma());
    await expect(service.createPath('learner-1', {
      idempotencyKey: 'create-path-0002', title: 'Old Graph', graphRevision: 2, orderedUnitIds: ['unit.sql'],
    })).rejects.toBeInstanceOf(KnowledgeLearningError);
  });

  it('records immutable versioned review evidence and replays the same idempotency key', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', { idempotencyKey: 'create-path-0003', title: 'SQL', entryNodeId: 'unit.sql' });
    const review = await service.recordPathReview('learner-1', path.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.sql', idempotencyKey: 'review-answer-0001', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    expect(review).toMatchObject({ pathId: path.id, pathRevision: 1, graphRevision: 3, unitNodeId: 'unit.sql', correct: true, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false });
    const replay = await service.recordPathReview('learner-1', path.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.sql', idempotencyKey: 'review-answer-0001', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    expect(replay).toMatchObject({ id: review.id, replayed: true, correct: true });
    expect(db.knowledgeReviewAttempt.create).toHaveBeenCalledTimes(1);
    expect((db.knowledgeReviewAttempt.create.mock.calls[0]![0] as any).data.questionSnapshot).toMatchObject({ prompt: 'Which clause filters rows?', answer: 'WHERE', explanation: 'WHERE filters rows.' });
  });

  it('rejects a review against a stale path revision and leaves review history unchanged', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', { idempotencyKey: 'create-path-0004', title: 'SQL', entryNodeId: 'unit.sql' });
    await expect(service.recordPathReview('learner-1', path.id, {
      expectedPathRevision: 2, unitNodeId: 'unit.sql', idempotencyKey: 'review-answer-0002', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    })).rejects.toMatchObject({ statusCode: 409 });
    expect(db.knowledgeReviewAttempt.create).not.toHaveBeenCalled();
  });

  it('preserves a manual Unit order, removes Units, and resumes only at a selected Unit', async () => {
    const service = new KnowledgeLearningService(prisma());
    const path = await service.createPath('learner-1', {
      idempotencyKey: 'create-path-0005', title: 'Custom data path', orderedUnitIds: ['unit.sql', 'unit.prereq'],
    });
    const reordered = await service.updatePath('learner-1', path.id, {
      expectedRevision: 1, orderedUnitIds: ['unit.prereq', 'unit.sql'], resumeUnitNodeId: 'unit.sql',
    });
    expect(reordered.items.map(item => item.nodeId)).toEqual(['unit.prereq', 'unit.sql']);
    expect(reordered.resumeUnitNodeId).toBe('unit.sql');

    const shortened = await service.updatePath('learner-1', path.id, {
      expectedRevision: 2, orderedUnitIds: ['unit.sql'],
    });
    expect(shortened.items.map(item => item.nodeId)).toEqual(['unit.sql']);
    expect(shortened.resumeUnitNodeId).toBe('unit.sql');
    expect(shortened.missingPrerequisites.map(item => item.nodeId)).toContain('unit.prereq');
    const removedResumeUnit = await service.updatePath('learner-1', path.id, {
      expectedRevision: 3, orderedUnitIds: ['unit.prereq'],
    });
    expect(removedResumeUnit.items.map(item => item.nodeId)).toEqual(['unit.prereq']);
    expect(removedResumeUnit.resumeUnitNodeId).toBeNull();
    await expect(service.updatePath('learner-1', path.id, {
      expectedRevision: 4, resumeUnitNodeId: 'unit.sql',
    })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects compare-and-swap conflicts when another update wins', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', { idempotencyKey: 'create-path-0006', title: 'SQL', entryNodeId: 'unit.sql' });
    db.knowledgeLearningPath.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.updatePath('learner-1', path.id, { expectedRevision: 1, title: 'Concurrent edit' }))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it('requires an explicit rebuild before changing an entry path technology track', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', {
      idempotencyKey: 'create-path-track-01', title: 'Backend', entryNodeId: 'role.backend', technology: 'Java',
    });
    await expect(service.updatePath('learner-1', path.id, {
      expectedRevision: 1, technology: 'Go',
    })).rejects.toMatchObject({ statusCode: 400 });
    const unchanged = await service.getPath('learner-1', path.id);
    expect(unchanged.technology).toBe('Java');
    expect(unchanged.items.map(item => item.nodeId)).toEqual(path.items.map(item => item.nodeId));
  });

  it('keeps ordinary Unit additions pinned to the path graph revision', async () => {
    const pinnedGraph = graph(5);
    const publishedGraph = graph(6);
    publishedGraph.nodes = nodes.map(node => node.id === 'unit.sql' ? { ...node, title: 'SQL current revision' } : node) as any;
    vi.mocked(getKnowledgeGraphSnapshot).mockResolvedValue(pinnedGraph as any);
    const service = new KnowledgeLearningService(prisma());
    const path = await service.createPath('learner-1', {
      idempotencyKey: 'create-path-pinned-01', title: 'SQL custom', orderedUnitIds: ['unit.sql'], graphRevision: 5,
    });
    expect(path.availableUnits).toEqual(expect.arrayContaining([
      { id: 'unit.sql', title: 'SQL', graphRevision: 5 },
      { id: 'unit.prereq', title: 'Data modeling', graphRevision: 5 },
    ]));
    vi.mocked(getKnowledgeGraphSnapshot).mockImplementation(async (revision?: number) => (revision === 5 ? pinnedGraph : publishedGraph) as any);
    const edited = await service.updatePath('learner-1', path.id, {
      expectedRevision: 1, orderedUnitIds: ['unit.prereq', 'unit.sql'],
    });
    expect(edited.graphRevision).toBe(5);
    expect(edited.items.map(item => item.title)).toEqual(['Data modeling', 'SQL']);
  });

  it('expands a Module against the requested pinned graph revision', async () => {
    const pinnedGraph = graph(5);
    const latestGraph = graph(6);
    vi.mocked(getKnowledgeGraphSnapshot).mockImplementation(async (revision?: number) => (revision === 5 ? pinnedGraph : latestGraph) as any);
    const service = new KnowledgeLearningService(prisma());

    const expanded = await service.expand({ graphRevision: 5, entryNodeId: 'module.sql' });

    expect(expanded).toMatchObject({ graphRevision: 5, entryNodeId: 'module.sql' });
    expect(expanded.units.map(item => item.nodeId)).toEqual(['unit.sql']);
    expect(expanded.missingPrerequisites.map(item => item.nodeId)).toContain('unit.prereq');
  });

  it('rejects a rebuild when the graph changed after the learner previewed it', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', {
      idempotencyKey: 'create-path-preview-01', title: 'Pinned backend', graphRevision: 3, entryNodeId: 'role.backend', technology: 'Java',
    });
    vi.mocked(getKnowledgeGraphSnapshot).mockResolvedValue(graph(4) as any);

    await expect(service.updatePath('learner-1', path.id, {
      expectedRevision: 1, expectedGraphRevision: 3, technology: 'Go', rebuildFromEntry: true,
    })).rejects.toMatchObject({ statusCode: 409 });
    expect(db.knowledgeLearningPath.updateMany).not.toHaveBeenCalled();
  });

  it('reuses same-Unit review history across paths on the same graph revision', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const first = await service.createPath('learner-1', { idempotencyKey: 'create-path-history-01', title: 'First SQL path', entryNodeId: 'unit.sql' });
    const second = await service.createPath('learner-1', { idempotencyKey: 'create-path-history-02', title: 'Second SQL path', entryNodeId: 'unit.sql' });
    await service.recordPathReview('learner-1', first.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.sql', idempotencyKey: 'review-shared-unit-01', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });

    const history = await service.listPathReviews('learner-1', second.id);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ pathId: first.id, unitNodeId: 'unit.sql', graphRevision: 3, correct: true, affectsMastery: false });
  });

  it('keeps own review history after removing its Unit and aggregates same-revision Unit history for this user', async () => {
    const service = new KnowledgeLearningService(prisma());
    const path = await service.createPath('learner-1', { idempotencyKey: 'create-path-history-remove', title: 'SQL path', entryNodeId: 'unit.sql' });
    const ownAttempt = await service.recordPathReview('learner-1', path.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.sql', idempotencyKey: 'review-history-removed-01', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    await service.updatePath('learner-1', path.id, { expectedRevision: 1, orderedUnitIds: ['unit.prereq'] });

    const otherPath = await service.createPath('learner-1', { idempotencyKey: 'create-path-history-shared', title: 'Data modeling path', entryNodeId: 'unit.prereq' });
    const sharedAttempt = await service.recordPathReview('learner-1', otherPath.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.prereq', idempotencyKey: 'review-history-shared-01', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    const standaloneAttempt = await service.recordUnitReview('learner-1', 'unit.prereq', {
      idempotencyKey: 'review-history-standalone-01', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    const foreignAttempt = await service.recordUnitReview('learner-2', 'unit.prereq', {
      idempotencyKey: 'review-history-foreign-01', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });

    const history = await service.listPathReviews('learner-1', path.id);

    expect(history.map(attempt => attempt.id).sort()).toEqual([ownAttempt.id, sharedAttempt.id, standaloneAttempt.id].sort());
    expect(history.find(attempt => attempt.id === ownAttempt.id)).toMatchObject({ pathId: path.id, unitNodeId: 'unit.sql', graphRevision: 3 });
    expect(history.find(attempt => attempt.id === sharedAttempt.id)).toMatchObject({ pathId: otherPath.id, unitNodeId: 'unit.prereq', graphRevision: 3 });
    expect(history.find(attempt => attempt.id === standaloneAttempt.id)).toMatchObject({ pathId: null, unitNodeId: 'unit.prereq', graphRevision: 3 });
    expect(history.some(attempt => attempt.id === foreignAttempt.id)).toBe(false);
    await expect(service.listPathReviews('learner-1', path.id, 'unit.sql')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('records reflection questions without grading them', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const attempt = await service.recordUnitReview('learner-1', 'unit.sql', {
      idempotencyKey: 'review-reflection-0001', graphRevision: 3, questionId: 'q.sql-2', reflection: 'A query plan describes the execution strategy.',
    });
    expect(attempt).toMatchObject({ selectedOption: null, correct: null, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false });
    expect(attempt.reflection).toContain('execution strategy');
  });

  it('locks and rechecks the path inside the review transaction', async () => {
    const db = prisma();
    const service = new KnowledgeLearningService(db);
    const path = await service.createPath('learner-1', { idempotencyKey: 'create-path-0007', title: 'SQL', entryNodeId: 'unit.sql' });
    const review = await service.recordPathReview('learner-1', path.id, {
      expectedPathRevision: 1, unitNodeId: 'unit.sql', idempotencyKey: 'review-lock-0001', graphRevision: 3, questionId: 'q.sql-1', selectedOption: 0,
    });
    expect(review.correct).toBe(true);
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.knowledgeLearningPath.findFirst).toHaveBeenCalledWith({ where: { id: path.id, ownerId: 'learner-1', status: 'ACTIVE' } });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.knowledgeReviewAttempt.create.mock.invocationCallOrder[0]!);
  });

  it('selects the technology matching candidate from a prerequisite alternative group', async () => {
    const alternativeGraph = graph();
    alternativeGraph.nodes = [
      ...nodes,
      { id: 'unit.java', kind: 'UNIT', title: 'Java', summary: 'Java foundations', technologies: ['Java'], competency: [], content: unitContent, sources: [], relationships: [] },
      { id: 'unit.go', kind: 'UNIT', title: 'Go', summary: 'Go foundations', technologies: ['Go'], competency: [], content: unitContent, sources: [], relationships: [] },
    ] as any;
    alternativeGraph.relationships = [
      ...relationships,
      { id: 'r-java', sourceId: 'unit.sql', targetId: 'unit.java', type: 'Requires', optional: false, order: 0, context: 'Java track', prerequisiteGroup: 'language', technologies: ['Java'] },
      { id: 'r-go', sourceId: 'unit.sql', targetId: 'unit.go', type: 'Requires', optional: false, order: 1, context: 'Go track', prerequisiteGroup: 'language', technologies: ['Go'] },
    ] as any;
    vi.mocked(getKnowledgeGraphSnapshot).mockResolvedValue(alternativeGraph as any);
    const expanded = await new KnowledgeLearningService(prisma()).expand({ orderedUnitIds: ['unit.sql'], technology: 'Go' });
    expect(expanded.missingPrerequisites.map(item => item.nodeId)).toContain('unit.go');
    expect(expanded.missingPrerequisites.map(item => item.nodeId)).not.toContain('unit.java');
  });

  it('surfaces unmatched required track choices and refuses to persist them', async () => {
    const choiceGraph = graph();
    choiceGraph.nodes = [...nodes,
      { id: 'unit.java', kind: 'UNIT', title: 'Java', summary: 'Java foundations', technologies: ['Java'], competency: [], content: unitContent, sources: [], relationships: [] },
      { id: 'unit.typescript', kind: 'UNIT', title: 'TypeScript', summary: 'TypeScript foundations', technologies: ['TypeScript'], competency: [], content: unitContent, sources: [], relationships: [] },
      { id: 'unit.go', kind: 'UNIT', title: 'Go', summary: 'Go foundations', technologies: ['Go'], competency: [], content: unitContent, sources: [], relationships: [] },
    ] as any;
    choiceGraph.relationships = [...relationships,
      ...['unit.java', 'unit.typescript', 'unit.go'].map((targetId, order) => ({
        id: `choice-${targetId}`, sourceId: 'module.sql', targetId, type: 'Contains', optional: false, order,
        context: 'Choose a technology track', alternativeGroup: 'runtime',
      })),
    ] as any;
    vi.mocked(getKnowledgeGraphSnapshot).mockResolvedValue(choiceGraph as any);
    const service = new KnowledgeLearningService(prisma());
    const preview = await service.expand({ entryNodeId: 'role.backend', technology: 'Rust' });
    expect(preview.choices).toContainEqual(expect.objectContaining({ group: 'runtime', required: true, selectedNodeId: null }));
    await expect(service.createPath('learner-1', {
      idempotencyKey: 'create-path-unknown-01', title: 'Backend with Rust', entryNodeId: 'role.backend', technology: 'Rust',
    })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.createPath('learner-1', {
      idempotencyKey: 'create-path-explicit-01', title: 'Backend with Rust', entryNodeId: 'role.backend', technology: 'Rust',
      selectedChoices: { 'module.sql:runtime': 'unit.java' },
    })).resolves.toMatchObject({ selectedChoices: { 'module.sql:runtime': 'unit.java' } });
  });

  it.each([
    ['Java/Spring Boot', 'unit.java'],
    ['TypeScript/Node.js', 'unit.typescript'],
    ['C#/.NET', 'unit.dotnet'],
  ])('matches composite technology track %s to its canonical language option', async (technology, expectedUnit) => {
    const choiceGraph = graph();
    choiceGraph.nodes = [...nodes,
      { id: 'unit.java', kind: 'UNIT', title: 'Java', summary: 'Java foundations', technologies: ['Java'], competency: [], content: unitContent, sources: [], relationships: [] },
      { id: 'unit.typescript', kind: 'UNIT', title: 'TypeScript', summary: 'TypeScript foundations', technologies: ['TypeScript'], competency: [], content: unitContent, sources: [], relationships: [] },
      { id: 'unit.dotnet', kind: 'UNIT', title: 'C#', summary: '.NET foundations', technologies: ['C#'], competency: [], content: unitContent, sources: [], relationships: [] },
    ] as any;
    choiceGraph.relationships = [...relationships,
      ...['unit.java', 'unit.typescript', 'unit.dotnet'].map((targetId, order) => ({
        id: `composite-${targetId}`, sourceId: 'module.sql', targetId, type: 'Contains', optional: false, order,
        context: 'Choose a technology track', alternativeGroup: 'runtime',
      })),
    ] as any;
    vi.mocked(getKnowledgeGraphSnapshot).mockResolvedValue(choiceGraph as any);
    const expanded = await new KnowledgeLearningService(prisma()).expand({ entryNodeId: 'role.backend', technology });
    expect(expanded.choices.find(choice => choice.group === 'runtime')?.selectedNodeId).toBe(expectedUnit);
  });
});
