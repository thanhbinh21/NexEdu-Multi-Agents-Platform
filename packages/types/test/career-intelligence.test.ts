import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  careerCatalogFingerprint,
  careerScopeForSpan,
  careerSkillIdentity,
  groupCareerSkills,
  extractCareerMentions,
  matchCareerRoadmaps,
  resolveCareerSkillItems,
  setCareerRequirementsIncluded,
  type CareerRequirement,
} from '../src/career-intelligence.js';
import { publicRoadmapDataset } from '../src/roadmap.js';
import type { RoadmapDataset } from '../src/roadmap.js';

function dataset(): RoadmapDataset {
  const item = (id: string, title: string, aliases: string[] = []) => ({
    id, title, aliases, summary: `${title} fundamentals`, tags: [],
    content: {
      scope: `${title} fundamentals`, inScope: [`${title} basics`], outOfScope: [],
      outcomes: [{ id: `${id}.outcome`, description: `${title} basics` }], coreIdeas: [], sourceIds: [],
    },
    provenance: { derivation: 'NEXEDU_AUTHORED' as const, topic: title, sourceIds: [], accessedAt: '2026-01-01', sourceRevision: '1', editorId: 'editor' },
  });
  const roadmap = (id: string, title: string, itemIds: string[], status: 'SUPPORTED' | 'DRAFT' = 'SUPPORTED') => ({
    id, slug: id, title, description: title, kind: 'SKILL_BASED' as const, status,
    scope: { audience: 'Learner', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
    groups: [], choiceSets: [], branches: [],
    placements: itemIds.map((itemId, order) => ({ id: `${id}.p${order}`, itemId, groupId: 'main', order, importance: 'REQUIRED' as const, context: '' })),
    relations: [], links: [], coverageManifest: { requirements: [], benchmarks: [] },
  });
  return {
    id: 'catalog',
    items: [item('sql', 'SQL', ['Structured Query Language']), item('java', 'Java'), item('javascript', 'JavaScript'), item('kotlin', 'Kotlin'), item('node', 'Node.js')],
    roadmaps: [roadmap('backend', 'Backend foundations', ['sql', 'java']), roadmap('frontend', 'Frontend foundations', ['node']), roadmap('draft-only', 'Draft', ['javascript'], 'DRAFT')],
    sources: [], resources: [], itemResourceMappings: [],
  };
}

function publicCatalog(): RoadmapDataset {
  const catalog = JSON.parse(readFileSync(new URL('../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8')) as RoadmapDataset;
  const roadmaps = catalog.roadmaps.filter((roadmap) => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED');
  const itemIds = new Set(roadmaps.flatMap((roadmap) => roadmap.placements.filter((placement) => !placement.branchId
    || roadmap.branches.some((branch) => branch.id === placement.branchId && (branch.status === 'PREVIEW' || branch.status === 'SUPPORTED'))).map((placement) => placement.itemId)));
  return { ...catalog, roadmaps, items: catalog.items.filter((item) => itemIds.has(item.id)) };
}

const requirement = (
  id: string,
  label: string,
  priority: CareerRequirement['priority'] = 'MUST',
  alternativeGroup?: string,
): CareerRequirement => ({
  id, label, sourceKind: 'JD', sourceText: label, start: 0, end: label.length,
  priority, negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true,
  ...(alternativeGroup ? { alternativeGroup } : {}),
});

describe('career intelligence contracts', () => {
  it('refreshes lookups when an alias changes in place', () => {
    const source = dataset();
    const aliases = source.items[0]!.aliases!;
    expect(resolveCareerSkillItems(source, aliases[0]!).itemIds).toEqual(['sql']);
    aliases[0] = 'AlternateName';
    expect(resolveCareerSkillItems(source, 'AlternateName').itemIds).toEqual(['sql']);
  });

  it('does not reuse a public mapping after the roadmap becomes a draft', () => {
    const source = dataset();
    source.items.push(...Array.from({ length: 15 }, (_, i) => ({ ...source.items[0]!, id: 'unused-' + i })));
    expect(resolveCareerSkillItems(source, 'SQL').itemIds).toEqual(['sql']);
    source.roadmaps[0]!.status = 'DRAFT';
    expect(resolveCareerSkillItems(source, 'SQL').itemIds).toEqual([]);
  });

  it('keeps explicitly reviewed learning intent when bulk selecting eligible evidence', () => {
    const reviewed = { ...requirement('java', 'Java'), intent: 'REVIEW' as const };
    expect(setCareerRequirementsIncluded([reviewed], true)).toEqual([reviewed]);
  });

  it.each(['Node.js Fundamentals', 'Nền tảng Node.js'])('maps an unqualified skill to %s when advanced content also exists', async (title) => {
    const source = dataset();
    source.roadmaps = source.roadmaps.map((roadmap) => ({ ...roadmap, kind: 'ROLE_BASED' }));
    source.items.find(({ id }) => id === 'node')!.title = title;
    source.items.find(({ id }) => id === 'java')!.title = 'Node.js Streaming and Backpressure';
    const result = await matchCareerRoadmaps(source, { version: 2, requirements: [requirement('node', 'NodeJS')] });
    expect(result.mappings).toEqual([expect.objectContaining({ status: 'EXACT', itemIds: ['node'] })]);
    expect(result.recommendations.find(({ roadmapId }) => roadmapId === 'backend')).toMatchObject({ matchedWeight: 1, totalWeight: 2 });
  });

  it('keeps canonical technology identities and conflicting CV evidence in one V2 row', () => {
    const cv = 'Backend Developer\nNode.js, NodeJS, JavaScript, React Native, React. We go beyond. No experience with Redis. Redis used in a lab. Kafka and Apache Kafka. Docker, Docker.';
    const jd = 'Java and Apache Kafka required, Redis preferred. Rust.';
    const mentions = extractCareerMentions([{ kind: 'CV', text: cv }, { kind: 'JD', text: jd }], publicCatalog(), 2);
    const skills = groupCareerSkills(mentions);
    expect(skills.map(({ label }) => label)).toEqual(['Node.js', 'JavaScript', 'React Native', 'React', 'Redis', 'Kafka', 'Docker', 'Java', 'Rust']);
    expect(skills.filter(({ label }) => label === 'Kafka')).toHaveLength(1);
    expect(skills.find(({ label }) => label === 'Redis')).toMatchObject({
      category: 'DATABASE', gap: 'REVIEW', evidence: [
        { sourceKind: 'CV', evidenceState: 'UNKNOWN' }, { sourceKind: 'CV', evidenceState: 'ASSERTED' },
        { sourceKind: 'JD', priority: 'NICE' },
      ],
    });
    expect(skills.find(({ label }) => label === 'Kafka')).toMatchObject({ gap: 'EVIDENCED' });
    expect(skills.find(({ label }) => label === 'Java')).toMatchObject({ gap: 'MISSING' });
    expect(mentions.every((mention) => (mention.sourceKind === 'CV' ? cv : jd).slice(mention.start, mention.end) === mention.sourceText)).toBe(true);
  });

  it('keeps Kafka Streams distinct from Kafka and Kafka Connect without losing source spans or common aliases', () => {
    const text = 'Kafka Streams and Kafka Connect are required.';
    const mentions = extractCareerMentions([{ kind: 'JD', text }], undefined, 2);

    expect(mentions.map(({ label, start, end }) => [label, text.slice(start, end)])).toEqual([
      ['Kafka Streams', 'Kafka Streams'], ['Kafka Connect', 'Kafka Connect'],
    ]);
    expect(careerSkillIdentity('Kafka Streams')).toMatchObject({ skillKey: 'kafka streams', label: 'Kafka Streams', category: 'TOOLS' });
    expect(careerSkillIdentity('Kafka Streams').skillKey).not.toBe(careerSkillIdentity('Kafka').skillKey);
    expect(careerSkillIdentity('Kafka Streams').skillKey).not.toBe(careerSkillIdentity('Kafka Connect').skillKey);
    expect(careerSkillIdentity('NodeJS').skillKey).toBe(careerSkillIdentity('Node.js').skillKey);
    expect(careerSkillIdentity('ReactJS').skillKey).toBe(careerSkillIdentity('React').skillKey);
    expect(careerSkillIdentity('K8s').skillKey).toBe(careerSkillIdentity('Kubernetes').skillKey);
  });

  it.each([
    ['React and Next.js', ['React', 'Next.js'], ['Vue', 'Pinia'], ['FRAMEWORK_RUNTIME', 'FRAMEWORK_RUNTIME']],
    ['Node.js', ['Node.js'], ['FastAPI', 'Angular'], ['FRAMEWORK_RUNTIME']],
    ['Docker', ['Docker'], ['Ansible', 'Kubernetes'], ['CLOUD_DEVOPS']],
  ])('keeps %s inside its named technology boundary', async (text, expectedLabels, unrelatedLabels, expectedCategories) => {
    const source = publicCatalog();
    const mentions = extractCareerMentions([{ kind: 'JD', text }], source, 2);
    expect(mentions.map(({ label }) => label)).toEqual(expectedLabels);
    expect(mentions.every(({ start, end, sourceText }) => text.slice(start, end) === sourceText)).toBe(true);
    expect(groupCareerSkills(mentions).map(({ label, category }) => [label, category]))
      .toEqual(expectedLabels.map((label, index) => [label, expectedCategories[index]]));

    const unrelatedIds = new Set(unrelatedLabels.flatMap((label) => resolveCareerSkillItems(source, label).itemIds));
    expect(unrelatedIds.size).toBeGreaterThan(0);
    const mapped = await matchCareerRoadmaps(source, { version: 2, requirements: mentions.map((mention) => ({
      ...mention, id: mention.label, confirmed: true, intent: 'LEARN' as const,
    })) });
    expect(mapped.mappings).toHaveLength(expectedLabels.length);
    expect(mapped.mappings.every(({ status, itemIds }) => (status === 'EXACT' || status === 'PARTIAL') && itemIds.length > 0)).toBe(true);
    expect(mapped.mappings.flatMap(({ itemIds }) => itemIds).some((itemId) => unrelatedIds.has(itemId))).toBe(false);
  });

  it('keeps unfamiliar labels in an explicit skills list for review and evaluates JD alternatives together', () => {
    const skills = groupCareerSkills(extractCareerMentions([
      { kind: 'CV', text: 'Skills: Java, Java, NexEdu Fixture Language.\nContact: someone@example.invalid' },
      { kind: 'JD', text: 'Java or Kotlin required.' },
    ], undefined, 2));
    expect(skills.find(({ label }) => label === 'NexEdu Fixture Language')).toMatchObject({ confidence: 'REVIEW_REQUIRED', gap: 'CV_ONLY' });
    expect(skills.find(({ label }) => label === 'Kotlin')).toMatchObject({ gap: 'EVIDENCED' });
    expect(skills).toHaveLength(3);
  });

  it('keeps comma-separated requirements distinct and flags conflicting CV-only experience', () => {
    const jd = extractCareerMentions([{ kind: 'JD', text: 'Redis is not required, Kafka is required.' }], undefined, 2);
    expect(jd.map(({ label, evidenceState, priority }) => [label, evidenceState, priority])).toEqual([
      ['Redis', 'NOT_REQUIRED', 'UNSPECIFIED'], ['Kafka', 'ASSERTED', 'MUST'],
    ]);
    const cv = groupCareerSkills(extractCareerMentions([{ kind: 'CV', text: 'No experience with Redis. Redis used in a lab.' }], undefined, 2));
    expect(cv[0]?.gap).toBe('REVIEW');
  });

  it('uses explicit JD section priority and keeps planned CV work out of evidence', () => {
    const mentions = extractCareerMentions([
      { kind: 'CV', text: 'Planning to learn Kafka next month. Built APIs with Java.' },
      { kind: 'JD', text: 'Minimum qualifications\n- Kafka workloads\nPreferred qualifications\n- Java experience\nBenefits:\nDocker workshops' },
    ], undefined, 2);
    expect(mentions).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceKind: 'CV', label: 'Kafka', evidenceState: 'UNKNOWN' }),
      expect.objectContaining({ sourceKind: 'JD', label: 'Kafka', priority: 'MUST' }),
      expect.objectContaining({ sourceKind: 'JD', label: 'Java', priority: 'NICE' }),
      expect.objectContaining({ sourceKind: 'JD', label: 'Docker', priority: 'UNSPECIFIED' }),
    ]));
    expect(groupCareerSkills(mentions).find(({ label }) => label === 'Kafka')).toMatchObject({ gap: 'REVIEW' });
  });

  it('scores only the reviewed demand on a single public Role route and explains weighted coverage', async () => {
    const source = dataset();
    const role = source.roadmaps[0]!;
    role.kind = 'ROLE_BASED';
    const [sql, java] = source.items;
    java!.title = 'Kafka Consumer Groups';
    java!.content.scope = 'Kafka consumer offsets';
    sql!.title = 'Node.js';
    const result = await matchCareerRoadmaps(source, {
      version: 2, requirements: [requirement('node', 'NodeJS'), requirement('kafka', 'Apache Kafka'), requirement('redis', 'Redis', 'NICE'),
        { ...requirement('sql', 'SQL'), evidenceState: 'NOT_REQUIRED' }],
    });
    expect(result.recommendations).toHaveLength(1);
    expect(result.recommendations[0]).toMatchObject({ slug: 'backend', matchedWeight: 3, totalWeight: 5, breakdown: [
      { labels: ['Node.js'], status: 'EXACT', points: 2 }, { labels: ['Kafka'], status: 'PARTIAL', points: 1 },
      { labels: ['Redis'], status: 'UNSUPPORTED', points: 0 },
    ] });
    await expect(matchCareerRoadmaps(source, {
      version: 2, requirements: [requirement('mobile', 'React Native')],
      mappings: [{ requirementId: 'mobile', status: 'EXACT', itemIds: ['sql'] }],
    })).rejects.toThrow();
  });
  it('extracts bounded source spans, negation, priorities, and OR groups', () => {
    const text = 'Yêu cầu SQL bắt buộc. Redis không yêu cầu; Java hoặc Kotlin là lợi thế.';
    const result = extractCareerMentions([{ kind: 'JD', text }]);

    const languageStart = text.indexOf('Java');
    expect(result.map(({ label, priority, negated, alternativeGroup, start, end }) => ({
      label, priority, negated, alternativeGroup, evidence: text.slice(start, end),
    }))).toEqual([
      { label: 'SQL', priority: 'MUST', negated: false, alternativeGroup: undefined, evidence: 'SQL' },
      { label: 'Redis', priority: 'UNSPECIFIED', negated: false, alternativeGroup: undefined, evidence: 'Redis' },
      { label: 'Java', priority: 'NICE', negated: false, alternativeGroup: `jd-${languageStart}-or`, evidence: 'Java' },
      { label: 'Kotlin', priority: 'NICE', negated: false, alternativeGroup: `jd-${languageStart}-or`, evidence: 'Kotlin' },
    ]);
    expect(result.every((mention) => mention.confirmed === false)).toBe(true);
  });

  it('keeps a whole chain of OR alternatives in one requirement group', () => {
    const result = extractCareerMentions([{ kind: 'JD', text: 'Java or Kotlin or Go language experience is required.' }]);
    const groups = new Set(result.map((mention) => mention.alternativeGroup));

    expect(result.map((mention) => mention.label)).toEqual(['Java', 'Kotlin', 'Go']);
    expect(groups.size).toBe(1);
  });

  it.each([
    'Java, Kotlin, or C# is required.',
    'Java, Kotlin hoặc C# is required.',
  ])('groups comma-list alternatives when the final connector is OR: %s', (text) => {
    const mentions = extractCareerMentions([{ kind: 'JD', text }]);

    expect(mentions.map(({ label }) => label)).toEqual(['Java', 'Kotlin', 'C#']);
    expect(new Set(mentions.map(({ alternativeGroup }) => alternativeGroup)).size).toBe(1);
    expect(mentions[0]?.alternativeGroup).toBeTruthy();
  });

  it('keeps comma lists joined with AND as independent requirements', () => {
    const mentions = extractCareerMentions([{ kind: 'JD', text: 'Java, Kotlin and C# are required.' }]);

    expect(mentions.map(({ label, alternativeGroup }) => [label, alternativeGroup])).toEqual([
      ['Java', undefined], ['Kotlin', undefined], ['C#', undefined],
    ]);
  });

  it.each([
    'Required Java or Kotlin and SQL.',
    'Bắt buộc Java hoặc Kotlin và SQL.',
  ])('keeps an independent skill after OR alternatives: %s', async (text) => {
    const mentions = extractCareerMentions([{ kind: 'JD', text }]);
    expect(mentions.map(({ label, alternativeGroup }) => [label, Boolean(alternativeGroup)])).toEqual([
      ['Java', true], ['Kotlin', true], ['SQL', false],
    ]);

    const result = await matchCareerRoadmaps(dataset(), {
      requirements: mentions.map((mention) => ({ ...mention, confirmed: true, intent: 'LEARN' })),
    });
    expect(result.recommendations.find(({ roadmapId }) => roadmapId === 'backend')).toMatchObject({ matchedWeight: 4, totalWeight: 4 });
  });

  it.each([
    ['No Java or Kotlin required.', ['Java', 'Kotlin']],
    ['Không yêu cầu Java hoặc Kotlin.', ['Java', 'Kotlin']],
  ])('keeps non-required alternatives distinct from exclusions in %s', (text, labels) => {
    const mentions = extractCareerMentions([{ kind: 'JD', text }]);

    expect(mentions.map(({ label, negated, evidenceState }) => [label, negated, evidenceState]))
      .toEqual(labels.map((label) => [label, false, 'NOT_REQUIRED']));
  });

  it.each(['SQL is not required.', 'SQL không bắt buộc.'])('does not turn a non-mandatory skill into MUST: %s', (text) => {
    const mention = extractCareerMentions([{ kind: 'JD', text }])[0];

    expect(mention?.priority).not.toBe('MUST');
    expect(mention).toMatchObject({ negated: false, evidenceState: 'NOT_REQUIRED' });
  });

  it('keeps an explicit usage prohibition separate from a non-required skill', () => {
    const mention = extractCareerMentions([{ kind: 'JD', text: 'Redis must not be used.' }])[0];

    expect(mention).toMatchObject({ label: 'Redis', negated: true, evidenceState: 'EXCLUDED' });
  });

  it('keeps non-mandatory priority local to its clause', () => {
    const mentions = extractCareerMentions([{ kind: 'JD', text: 'SQL is not required, but Java is required.' }]);

    expect(mentions.map(({ label, priority, negated }) => [label, priority, negated])).toEqual([
      ['SQL', 'UNSPECIFIED', false], ['Java', 'MUST', false],
    ]);
  });

  it('enforces the aggregate UTF-8 source limit across reviewed sources', () => {
    const text = '🧭'.repeat(12_500);
    expect(() => extractCareerMentions([{ kind: 'CV', text }, { kind: 'GOAL', text }])).toThrow(RangeError);
  });

  it('extracts repeated CV skills once while preserving their first source span', () => {
    const text = 'React developer. React experience.';
    const mentions = extractCareerMentions([{ kind: 'CV', text }]);

    expect(mentions).toHaveLength(1);
    expect(text.slice(mentions[0]!.start, mentions[0]!.end)).toBe('React');
    expect(mentions[0]).toMatchObject({ sourceKind: 'CV', intent: 'UNDECIDED', confirmed: false });
  });

  it.each([
    'No SQL or MongoDB required.',
    'Không yêu cầu SQL hoặc MongoDB.',
  ])('preserves non-required state and OR groups for public catalog skills: %s', (text) => {
    const mentions = extractCareerMentions([{ kind: 'JD', text }], publicCatalog());

    expect(mentions.map(({ label, negated, alternativeGroup }) => [label, negated, Boolean(alternativeGroup)])).toEqual([
      ['SQL', false, true], ['MongoDB', false, true],
    ]);
  });

  it('extracts HTTP from the public catalog in Vietnamese learning goals', () => {
    const text = 'Muốn học SQL và ôn HTTP cơ bản.';
    const mentions = extractCareerMentions([{ kind: 'GOAL', text }], publicCatalog());

    expect(mentions.map(({ label, start, end }) => [label, text.slice(start, end)])).toEqual([
      ['SQL', 'SQL'], ['HTTP', 'HTTP'],
    ]);
  });

  it('prioritizes a qualified public Item title over incidental content mentions', async () => {
    const result = await matchCareerRoadmaps(publicCatalog(), { requirements: [requirement('react', 'React')] });

    expect(result.mappings[0]).toMatchObject({ status: 'EXACT', itemIds: ['react-fundamentals'] });
  });

  it.each([
    ['advanced SQL', 'advanced'],
    ['SQL nâng cao', 'nâng cao'],
  ])('preserves the skill span and maps adjacent level scope as partial: %s', async (text, scope) => {
    const mention = extractCareerMentions([{ kind: 'GOAL', text }])[0]!;
    const start = text.indexOf('SQL');

    expect({ label: mention.label, sourceText: mention.sourceText, scope: mention.scope, start: mention.start, end: mention.end })
      .toEqual({ label: 'SQL', sourceText: 'SQL', scope, start, end: start + 3 });

    const result = await matchCareerRoadmaps(dataset(), { requirements: [{ ...mention, intent: 'LEARN', confirmed: true }] });
    expect(result.mappings[0]).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  });

  it('extracts and matches AI skill terms against the real public catalog without claiming CV mastery', async () => {
    const catalog = publicCatalog();
    const text = 'Prompt Engineering, LLMs, and Retrieval-Augmented Generation';
    const mentions = extractCareerMentions([{ kind: 'CV', text }], catalog);

    expect(mentions.map(({ label }) => label)).toEqual(['Prompt Engineering', 'LLMs', 'Retrieval-Augmented Generation']);
    expect(mentions.every(({ intent, confirmed }) => intent === 'UNDECIDED' && !confirmed)).toBe(true);

    const requirements = mentions.map((mention) => ({ ...mention, intent: 'LEARN' as const, confirmed: true }));
    const result = await matchCareerRoadmaps(catalog, { requirements });

    expect(result.mappings).toMatchObject([
      { requirementId: requirements[0]!.id, status: 'UNSUPPORTED', itemIds: [] },
      { requirementId: requirements[1]!.id, status: 'PARTIAL', itemIds: ['llm-applications', 'llm-evals-agents-guardrails'] },
      { requirementId: requirements[2]!.id, status: 'PARTIAL', itemIds: ['rag-architecture-embeddings'] },
    ]);
    expect(result.recommendations[0]?.roadmapId).toBe('roadmap.ai-ml-engineer');
  });

  it('abstains when a source scope is explicitly out of scope even if it appears as a tag', async () => {
    const catalog = publicCatalog();
    const sql = catalog.items.find((item) => item.id === 'sql')!;
    const excludedScope = sql.content.outOfScope[0]!;
    sql.tags = [excludedScope];
    const scoped = { ...requirement('sql-admin', 'SQL'), scope: excludedScope };

    const result = await matchCareerRoadmaps(catalog, { requirements: [scoped] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'sql-admin', status: 'UNSUPPORTED', itemIds: [] });
  });

  it('maps Vietnamese and English LLM synonyms to existing content as partial coverage', async () => {
    const catalog = publicCatalog();
    const result = await matchCareerRoadmaps(catalog, { requirements: [
      requirement('llm-en', 'Large Language Models'),
      requirement('llm-vi', 'Mô hình ngôn ngữ lớn'),
    ] });
    expect(result.mappings).toMatchObject([
      { requirementId: 'llm-en', status: 'PARTIAL', itemIds: ['llm-applications', 'llm-evals-agents-guardrails'] },
      { requirementId: 'llm-vi', status: 'PARTIAL', itemIds: ['llm-applications', 'llm-evals-agents-guardrails'] },
    ]);
  });

  it('extracts and maps vector database terminology in Vietnamese and English from the real RAG Item', async () => {
    const catalog = publicCatalog();
    const text = 'Built vector databases and cơ sở dữ liệu vector for retrieval.';
    const mentions = extractCareerMentions([{ kind: 'CV', text }], catalog);

    expect(mentions.map(({ label }) => label)).toEqual(['vector databases', 'cơ sở dữ liệu vector']);
    const result = await matchCareerRoadmaps(catalog, { requirements: mentions.map((mention) => ({ ...mention, intent: 'REVIEW' as const, confirmed: true })) });
    expect(result.mappings).toMatchObject([
      { requirementId: mentions[0]!.id, status: 'PARTIAL', itemIds: ['rag-architecture-embeddings'] },
      { requirementId: mentions[1]!.id, status: 'PARTIAL', itemIds: ['rag-architecture-embeddings'] },
    ]);
  });

  it('keeps supported basic SQL exact and abstains on explicitly excluded advanced content', async () => {
    const catalog = publicCatalog();
    const result = await matchCareerRoadmaps(catalog, { requirements: [
      { ...requirement('sql-basic', 'SQL'), scope: 'DML, transaction cơ bản' },
      { ...requirement('sql-advanced', 'SQL'), scope: catalog.items.find((item) => item.id === 'sql')!.content.outOfScope.at(-1)! },
    ] });
    expect(result.mappings).toMatchObject([
      { requirementId: 'sql-basic', status: 'EXACT', itemIds: ['sql'] },
      { requirementId: 'sql-advanced', status: 'UNSUPPORTED', itemIds: [] },
    ]);
  });

  it('abstains when a familiar skill has no canonical evidence for the requested scope', async () => {
    const scoped = { ...requirement('sql', 'SQL'), scope: 'advanced query tuning' };
    const result = await matchCareerRoadmaps(dataset(), { requirements: [scoped] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'sql', status: 'UNSUPPORTED', itemIds: [] });
    expect(result.recommendations).toEqual([]);
  });

  it('does not call a multi-capability scope exact when canonical content supports only one capability', async () => {
    const catalog = dataset();
    const sql = catalog.items.find((item) => item.id === 'sql')!;
    sql.content.scope = 'SQL query optimization';
    sql.content.inScope = ['Query optimization'];
    sql.content.outcomes = [{ id: 'sql.outcome', description: 'Optimize SQL queries' }];

    const result = await matchCareerRoadmaps(catalog, {
      requirements: [{ ...requirement('sql-mixed-scope', 'SQL'), scope: 'query optimization, indexing, and transaction management' }],
    });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'sql-mixed-scope', status: 'PARTIAL', itemIds: ['sql'] });
  });

  it('prefers an exact Item title over tags and phrase overlap for SQL', async () => {
    const catalog = dataset();
    const sparkSql = structuredClone(catalog.items.find((item) => item.id === 'sql')!);
    sparkSql.id = 'spark-sql';
    sparkSql.title = 'Spark SQL';
    sparkSql.tags = ['SQL'];
    sparkSql.content.outcomes[0]!.description = 'SQL';
    catalog.items.push(sparkSql);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.spark-sql', itemId: 'spark-sql', groupId: 'main', order: 2, importance: 'REQUIRED', context: '' });
    const sqlInjection = structuredClone(sparkSql);
    sqlInjection.id = 'sql-injection';
    sqlInjection.title = 'SQL injection';
    sqlInjection.tags = [];
    sqlInjection.content.outcomes[0]!.description = 'Parameterized queries';
    catalog.items.push(sqlInjection);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.sql-injection', itemId: 'sql-injection', groupId: 'main', order: 3, importance: 'REQUIRED', context: '' });

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('sql', 'SQL')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'sql', status: 'EXACT', itemIds: ['sql'] });
  });

  it('does not match a common stopword in unrelated Item text', async () => {
    const catalog = dataset();
    const unrelated = structuredClone(catalog.items[0]!);
    unrelated.id = 'release-planning';
    unrelated.title = 'Release planning';
    unrelated.aliases = [];
    unrelated.summary = 'Operations on releases';
    unrelated.content.scope = 'Operations on releases';
    unrelated.content.inScope = ['Operations on releases'];
    unrelated.content.outcomes = [{ id: 'release.outcome', description: 'Operations on releases' }];
    catalog.items.push(unrelated);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.release', itemId: unrelated.id, groupId: 'main', order: 2, importance: 'REQUIRED', context: '' });

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('rails', 'Ruby on Rails')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'rails', status: 'UNSUPPORTED', itemIds: [] });
  });

  it('does not treat unordered keyword overlap as a skill match', async () => {
    const catalog = dataset();
    const unrelated = structuredClone(catalog.items[0]!);
    unrelated.id = 'release-planning';
    unrelated.title = 'Release planning';
    unrelated.aliases = [];
    unrelated.content.scope = 'Release operations workflows';
    unrelated.content.inScope = ['Plan a release and operate the rollout'];
    unrelated.content.outcomes = [{ id: 'release.outcome', description: 'Release operations' }];
    catalog.items.push(unrelated);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.release', itemId: unrelated.id, groupId: 'main', order: 2, importance: 'REQUIRED', context: '' });

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('operations-release', 'operations release')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'operations-release', status: 'UNSUPPORTED', itemIds: [] });
  });

  it('requires every meaningful REST API token to occur in one Item field', async () => {
    const catalog = dataset();
    for (const [id, title] of [['rest-only', 'REST'], ['api-only', 'API']]) {
      const item = structuredClone(catalog.items[0]!);
      item.id = id;
      item.title = title;
      item.aliases = [];
      item.summary = `${title} fundamentals`;
      item.tags = [];
      item.content.scope = `${title} fundamentals`;
      item.content.inScope = [`${title} basics`];
      item.content.outcomes = [{ id: `${id}.outcome`, description: `${title} basics` }];
      catalog.items.push(item);
      catalog.roadmaps[0]!.placements.push({ id: `backend.${id}`, itemId: id, groupId: 'main', order: catalog.roadmaps[0]!.placements.length, importance: 'REQUIRED', context: '' });
    }

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('rest-api', 'REST API')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'rest-api', status: 'UNSUPPORTED', itemIds: [] });
  });

  it('treats an exact alias as a direct match', async () => {
    const catalog = dataset();
    const sqlItem = catalog.items.find((item) => item.id === 'sql')!;
    sqlItem.title = 'Relational queries';
    sqlItem.aliases = ['SQL'];

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('sql-alias', 'SQL')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'sql-alias', status: 'EXACT', itemIds: ['sql'] });
  });

  it.each([
    ['Mô hình tài liệu MongoDB và Thiết kế Lược đồ (Schema Design)', 'Schema Design'],
    ['RAG (Retrieval-Augmented Generation)', 'Retrieval-Augmented Generation'],
  ])('extracts parenthetical title text without treating it as an alias: %s', async (title, label) => {
    const catalog = dataset();
    const item = catalog.items.find((candidate) => candidate.id === 'sql')!;
    item.title = title;
    item.aliases = [];
    const source = `Experience with ${label}.`;
    const mentions = extractCareerMentions([{ kind: 'CV', text: source }], catalog);

    expect(mentions.map(({ label: mention }) => mention)).toEqual([label]);
    const req = requirement('parenthetical', label);
    expect((await matchCareerRoadmaps(catalog, { requirements: [req] })).mappings[0])
      .toMatchObject({ requirementId: 'parenthetical', status: 'PARTIAL', itemIds: ['sql'] });

    item.aliases = [label];
    expect((await matchCareerRoadmaps(catalog, { requirements: [req] })).mappings[0])
      .toMatchObject({ requirementId: 'parenthetical', status: 'EXACT', itemIds: ['sql'] });
  });

  it('returns Vietnamese explanations for career mapping outcomes', async () => {
    const result = await matchCareerRoadmaps(dataset(), { requirements: [
      requirement('sql', 'SQL'), requirement('partial', 'Advanced SQL'), requirement('unknown', 'Quantum Widget'),
      { ...requirement('negated', 'SQL'), negated: true },
    ] });

    expect(result.mappings.map(({ reason }) => reason)).toEqual([
      'Tên hoặc bí danh của Hạng mục công khai khớp với yêu cầu, hoặc phạm vi hay đầu ra tương đương hoàn toàn.',
      'Hạng mục công khai có nội dung liên quan nhưng chưa bao phủ đầy đủ phạm vi yêu cầu.',
      'Không tìm thấy Hạng mục công khai phù hợp.',
      'Tuyên bố này loại trừ kỹ năng.',
    ]);
  });

  it('keeps tag and token overlap partial', async () => {
    const catalog = dataset();
    const sqlItem = catalog.items.find((item) => item.id === 'sql')!;
    sqlItem.title = 'Relational queries';
    sqlItem.tags = ['SQL', 'Advanced SQL'];

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('sql-tag', 'SQL'), requirement('advanced-sql', 'Advanced SQL')] });

    expect(result.mappings).toMatchObject([
      { requirementId: 'sql-tag', status: 'PARTIAL', itemIds: ['sql'] },
      { requirementId: 'advanced-sql', status: 'PARTIAL', itemIds: ['sql'] },
    ]);
  });

  it('allows an exact scope or outcome to establish an equivalent label', async () => {
    const catalog = dataset();
    const sqlItem = catalog.items.find((item) => item.id === 'sql')!;
    sqlItem.tags = ['Advanced'];
    sqlItem.content.outcomes[0]!.description = 'Advanced SQL';

    const result = await matchCareerRoadmaps(catalog, { requirements: [requirement('advanced-sql', 'Advanced SQL')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'advanced-sql', status: 'EXACT', itemIds: ['sql'] });
  });

  it('does not increase the denominator for duplicate confirmed skills', async () => {
    const duplicate = { ...requirement('sql-copy', 'SQL'), sourceKind: 'CV' as const, statementType: 'CLAIM' as const };
    const result = await matchCareerRoadmaps(dataset(), { requirements: [requirement('sql', 'SQL'), duplicate] });

    expect(result.recommendations[0]).toMatchObject({ matchedWeight: 2, totalWeight: 2 });
  });

  it('does not match JavaScript to Java and excludes draft candidates', async () => {
    const result = await matchCareerRoadmaps(dataset(), { requirements: [requirement('js', 'JavaScript')] });

    expect(result.mappings[0]).toMatchObject({ requirementId: 'js', status: 'UNSUPPORTED', itemIds: [] });
    expect(result.recommendations.map((recommendation) => recommendation.roadmapId)).not.toContain('draft-only');
  });

  it('returns no route when there is no confirmed demand or no catalog coverage', async () => {
    const empty = await matchCareerRoadmaps(dataset(), { requirements: [] });
    const unsupported = await matchCareerRoadmaps(dataset(), { requirements: [requirement('other', 'Quantum Widget')] });

    expect(empty.recommendations).toEqual([]);
    expect(unsupported.recommendations).toEqual([]);
  });

  it('rejects learner mappings to non-public catalog Items', async () => {
    await expect(matchCareerRoadmaps(dataset(), {
      requirements: [requirement('sql', 'SQL')],
      mappings: [{ requirementId: 'sql', status: 'EXACT', itemIds: ['private-item'] }],
    })).rejects.toThrow('Invalid confirmed career mapping');
  });

  it('keeps unsupported and OR demand in the denominator without inflating exact coverage', async () => {
    const result = await matchCareerRoadmaps(dataset(), { requirements: [
      requirement('sql', 'SQL', 'MUST'),
      requirement('redis', 'Redis', 'NICE'),
      requirement('java', 'Java', 'MUST', 'language'),
      requirement('kotlin', 'Kotlin', 'MUST', 'language'),
    ] });

    expect(result.recommendations[0]).toMatchObject({
      roadmapId: 'backend', matchedWeight: 4, totalWeight: 5,
      mappings: [
        { requirementId: 'sql', status: 'EXACT', itemIds: ['sql'] },
        { requirementId: 'redis', status: 'UNSUPPORTED', itemIds: [] },
        { requirementId: 'java', status: 'EXACT', itemIds: ['java'] },
        { requirementId: 'kotlin', status: 'UNSUPPORTED', itemIds: [] },
      ],
    });
  });

  it('does not combine mutually exclusive branch coverage into one recommendation', async () => {
    const catalog = dataset();
    const roadmap = catalog.roadmaps[0];
    roadmap.choiceSets = [{ id: 'language', title: 'Language', required: true, candidates: [
      { id: 'java-option', kind: 'BRANCH', branchId: 'java-branch' },
      { id: 'kotlin-option', kind: 'BRANCH', branchId: 'kotlin-branch' },
    ] }];
    roadmap.branches = [
      { id: 'java-branch', title: 'Java', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
      { id: 'kotlin-branch', title: 'Kotlin', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
    ];
    roadmap.placements = [
      { id: 'java-placement', itemId: 'java', groupId: 'main', order: 0, importance: 'REQUIRED', context: '', branchId: 'java-branch' },
      { id: 'kotlin-placement', itemId: 'kotlin', groupId: 'main', order: 1, importance: 'REQUIRED', context: '', branchId: 'kotlin-branch' },
    ];
    const result = await matchCareerRoadmaps(catalog, {
      requirements: [requirement('java', 'Java'), requirement('kotlin', 'Kotlin')],
      mappings: [
        { requirementId: 'java', status: 'UNSUPPORTED', itemIds: [] },
        { requirementId: 'kotlin', status: 'EXACT', itemIds: ['kotlin'] },
      ],
    });

    expect(result.recommendations[0]).toMatchObject({ matchedWeight: 2, totalWeight: 4, selectedChoices: { language: 'kotlin-option' } });
    expect(result.recommendations[0].mappings).toMatchObject([
      { requirementId: 'java', status: 'UNSUPPORTED' },
      { requirementId: 'kotlin', status: 'EXACT' },
    ]);
  });

  it('does not suggest other alternatives when a selected route satisfies their OR group', async () => {
    const catalog = dataset();
    const roadmap = catalog.roadmaps[0];
    roadmap.choiceSets = [{ id: 'language', title: 'Language', required: true, candidates: [
      { id: 'java-option', kind: 'BRANCH', branchId: 'java-branch' },
      { id: 'kotlin-option', kind: 'BRANCH', branchId: 'kotlin-branch' },
    ] }];
    roadmap.branches = [
      { id: 'java-branch', title: 'Java', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
      { id: 'kotlin-branch', title: 'Kotlin', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
    ];
    roadmap.placements = [
      { id: 'java-placement', itemId: 'java', groupId: 'main', order: 0, importance: 'REQUIRED', context: '', branchId: 'java-branch' },
      { id: 'kotlin-placement', itemId: 'kotlin', groupId: 'main', order: 1, importance: 'REQUIRED', context: '', branchId: 'kotlin-branch' },
    ];
    const result = await matchCareerRoadmaps(catalog, { requirements: [
      requirement('java', 'Java', 'MUST', 'language'), requirement('kotlin', 'Kotlin', 'MUST', 'language'),
    ] });

    expect(result.recommendations[0].selectedChoices).toEqual({ language: 'java-option' });
    expect(result.recommendations[0].expectedMapping.itemIds).toEqual([]);
  });

  it('does not suggest an inactive base branch Item as a supplemental clone', async () => {
    const catalog = dataset();
    const roadmap = catalog.roadmaps[0];
    roadmap.choiceSets = [{ id: 'language', title: 'Language', required: true, candidates: [
      { id: 'java-option', kind: 'BRANCH', branchId: 'java-branch' },
      { id: 'kotlin-option', kind: 'BRANCH', branchId: 'kotlin-branch' },
    ] }];
    roadmap.branches = [
      { id: 'java-branch', title: 'Java', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
      { id: 'kotlin-branch', title: 'Kotlin', choiceSetId: 'language', status: 'SUPPORTED', scope: roadmap.scope, coverageManifest: { requirements: [], benchmarks: [] } },
    ];
    roadmap.placements = [
      { id: 'java-placement', itemId: 'java', groupId: 'main', order: 0, importance: 'REQUIRED', context: '', branchId: 'java-branch' },
      { id: 'kotlin-placement', itemId: 'kotlin', groupId: 'main', order: 1, importance: 'REQUIRED', context: '', branchId: 'kotlin-branch' },
    ];
    const result = await matchCareerRoadmaps(catalog, { requirements: [
      requirement('java', 'Java'), requirement('kotlin', 'Kotlin'),
    ], mappings: [{ requirementId: 'kotlin', status: 'EXACT', itemIds: ['kotlin'] }] });

    expect(result.recommendations[0].selectedChoices).toEqual({ language: 'java-option' });
    expect(result.recommendations[0].expectedMapping.itemIds).toEqual([]);
  });

  it('keeps global mappings but does not recommend a public roadmap with an unavailable required choice', async () => {
    const catalog = dataset();
    const itemFrom = (id: string, title: string) => {
      const base = structuredClone(catalog.items[0]!);
      return {
        ...base, id, title, aliases: [], summary: `${title} fundamentals`,
        content: { ...base.content, scope: `${title} fundamentals`, inScope: [`${title} basics`], outcomes: [{ id: `${id}.outcome`, description: `${title} basics` }] },
        provenance: { ...base.provenance, topic: title },
      };
    };
    const frontend = catalog.roadmaps.find((roadmap) => roadmap.id === 'frontend')!;
    const backend = catalog.roadmaps.find((roadmap) => roadmap.id === 'backend')!;
    catalog.items.push(itemFrom('typescript', 'TypeScript'), itemFrom('docker', 'Docker'), itemFrom('redis', 'Redis'));
    frontend.choiceSets = [{ id: 'language-choice', title: 'Language', required: true, candidates: [
      { id: 'draft-option', kind: 'BRANCH', branchId: 'draft-language' },
    ] }];
    frontend.branches = [{ id: 'draft-language', title: 'Draft language', choiceSetId: 'language-choice', status: 'DRAFT', scope: frontend.scope, coverageManifest: { requirements: [], benchmarks: [] } }];
    frontend.placements.push(
      { id: 'typescript-core', itemId: 'typescript', groupId: 'main', order: 1, importance: 'REQUIRED', context: '' },
      { id: 'draft-language-item', itemId: 'javascript', groupId: 'main', order: 2, importance: 'REQUIRED', context: '', branchId: 'draft-language', choiceMembership: { choiceSetId: 'language-choice', candidateId: 'draft-option' } },
    );
    backend.placements.push(
      { id: 'docker-core', itemId: 'docker', groupId: 'main', order: 2, importance: 'REQUIRED', context: '' },
      { id: 'redis-core', itemId: 'redis', groupId: 'main', order: 3, importance: 'REQUIRED', context: '' },
    );

    const projected = publicRoadmapDataset(catalog);
    expect(projected.roadmaps.find((roadmap) => roadmap.id === 'frontend')?.choiceSets[0]?.candidates).toEqual([]);
    expect(projected.items.map((item) => item.id)).toEqual(expect.arrayContaining(['typescript', 'docker', 'redis']));
    const result = await matchCareerRoadmaps(projected, { requirements: [
      requirement('typescript', 'TypeScript', 'MUST'), requirement('docker', 'Docker', 'NICE'), requirement('redis', 'Redis', 'NICE'),
    ] });

    expect(result.mappings).toMatchObject([
      { requirementId: 'typescript', status: 'EXACT', itemIds: ['typescript'] },
      { requirementId: 'docker', status: 'EXACT', itemIds: ['docker'] },
      { requirementId: 'redis', status: 'EXACT', itemIds: ['redis'] },
    ]);
    expect(result.recommendations.some((recommendation) => recommendation.roadmapId === 'frontend')).toBe(false);
  });

  it('fingerprints only the selected base and supplemental public items', async () => {
    const catalog = dataset();
    const initial = await careerCatalogFingerprint(catalog, 'backend', ['node'], 'SAVE');
    const createInitial = await careerCatalogFingerprint(catalog, 'backend', ['node']);
    const changed = structuredClone(catalog);
    changed.items.find((item) => item.id === 'kotlin')!.summary = 'Unrelated change';
    expect(await careerCatalogFingerprint(changed, 'backend', ['node'], 'SAVE')).toBe(initial);
    changed.items.find((item) => item.id === 'sql')!.content.scope = 'Edited existing base Item';
    expect(await careerCatalogFingerprint(changed, 'backend', ['node'], 'SAVE')).toBe(initial);
    expect(await careerCatalogFingerprint(changed, 'backend', ['node'])).not.toBe(createInitial);
    changed.items.find((item) => item.id === 'node')!.content.scope = 'Changed public scope';
    expect(await careerCatalogFingerprint(changed, 'backend', ['node'], 'SAVE')).not.toBe(initial);
    const moved = structuredClone(catalog);
    moved.roadmaps.find((roadmap) => roadmap.id === 'backend')!.placements[0]!.order += 1;
    expect(await careerCatalogFingerprint(moved, 'backend', ['node'], 'SAVE')).not.toBe(initial);
  });

  it('fingerprints selected Item exclusions without invalidating unrelated saves', async () => {
    const catalog = dataset();
    const initial = await careerCatalogFingerprint(catalog, 'backend', ['node'], 'SAVE');
    const unrelated = structuredClone(catalog);
    unrelated.items.find((item) => item.id === 'sql')!.content.outOfScope.push('Unrelated excluded scope');
    expect(await careerCatalogFingerprint(unrelated, 'backend', ['node'], 'SAVE')).toBe(initial);

    const selected = structuredClone(catalog);
    selected.items.find((item) => item.id === 'node')!.content.outOfScope.push('Newly excluded scope');
    expect(await careerCatalogFingerprint(selected, 'backend', ['node'], 'SAVE')).not.toBe(initial);
  });

  it('uses explicit canonical scope evidence to select a specialized Item and abstains on excluded scope', async () => {
    const catalog = dataset();
    const foundation = catalog.items.find((item) => item.id === 'sql')!;
    foundation.content.inScope = ['DML and basic transactions'];
    foundation.content.outOfScope = ['Advanced query-plan tuning and optimizer diagnosis'];
    const specialized = structuredClone(foundation);
    specialized.id = 'sql-query-plans';
    specialized.title = 'SQL Query Plans';
    specialized.content.scope = 'Query plans, EXPLAIN, and optimizer diagnosis';
    specialized.content.inScope = ['Advanced query-plan tuning with EXPLAIN'];
    specialized.content.outOfScope = ['High-volume production query-index optimizer tuning'];
    specialized.content.outcomes = [{ id: 'sql-query-plans.outcome', description: 'Diagnose query plans with EXPLAIN and tune indexes.' }];
    catalog.items.push(specialized);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.sql-query-plans', itemId: specialized.id, groupId: 'main', order: 2, importance: 'REQUIRED', context: '' });

    const scoped = await matchCareerRoadmaps(catalog, {
      requirements: [{ ...requirement('sql-query-plans', 'SQL'), scope: 'advanced query-plan tuning and optimizer diagnosis' }],
    });
    const excluded = await matchCareerRoadmaps(catalog, {
      requirements: [{ ...requirement('sql-excluded', 'SQL'), scope: 'High-volume production query-index optimizer tuning' }],
    });

    expect(scoped.mappings[0]).toMatchObject({ status: 'PARTIAL', itemIds: ['sql-query-plans'] });
    expect(excluded.mappings[0]).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  });

  it('preserves bounded context and distinguishes unknown CV claims from non-required and excluded statements', () => {
    const sources = [
      { kind: 'CV' as const, text: 'No experience with Java. I do not know SQL. Không biết Docker.' },
      { kind: 'JD' as const, text: 'SQL is not required. Redis must not be used.' },
    ];
    const requirements = extractCareerMentions(sources);

    expect(requirements.map(({ label, sourceKind, negated, evidenceState, evidenceContext }) => ({
      label, sourceKind, negated, evidenceState, evidenceContext,
    }))).toEqual([
      { label: 'Java', sourceKind: 'CV', negated: false, evidenceState: 'UNKNOWN', evidenceContext: 'No experience with Java' },
      { label: 'SQL', sourceKind: 'CV', negated: false, evidenceState: 'UNKNOWN', evidenceContext: 'I do not know SQL' },
      { label: 'Docker', sourceKind: 'CV', negated: false, evidenceState: 'UNKNOWN', evidenceContext: 'Không biết Docker' },
      { label: 'SQL', sourceKind: 'JD', negated: false, evidenceState: 'NOT_REQUIRED', evidenceContext: 'SQL is not required' },
      { label: 'Redis', sourceKind: 'JD', negated: true, evidenceState: 'EXCLUDED', evidenceContext: 'Redis must not be used' },
    ]);
    expect(requirements.every(({ evidenceContext }, index) => evidenceContext!.length < sources[index < 3 ? 0 : 1]!.text.length)).toBe(true);
  });

  it('extracts the full explicit scope clause needed for conservative catalog matching', () => {
    const mentions = extractCareerMentions([{ kind: 'JD', text:
      'Must use SQL for advanced query-plan tuning and optimizer diagnosis; maintain Node.js streaming services and handle backpressure under burst traffic; understand Kafka for exactly-once processing.' }]);

    expect(mentions.map(({ label, scope }) => [label, scope])).toEqual([
      ['SQL', 'advanced query-plan tuning and optimizer diagnosis'],
      ['Node.js', 'streaming services and handle backpressure under burst traffic'],
      ['Kafka', 'exactly-once processing'],
    ]);
  });

  it('does not treat ordinary trailing narrative as a technology scope', () => {
    const mentions = extractCareerMentions([{ kind: 'CV', text: 'Docker and Git, then wrote release notes for the team.' }]);

    expect(mentions.map(({ label, scope }) => [label, scope])).toEqual([
      ['Docker', undefined], ['Git', undefined],
    ]);
  });

  it('ends a Redis scope before a Vietnamese follow-up activity clause', () => {
    const mentions = extractCareerMentions([{ kind: 'CV', text: 'Used Redis cache, rồi theo dõi biểu đồ latency.' }]);

    expect(mentions.map(({ label, scope }) => [label, scope])).toEqual([['Redis', undefined]]);
  });

  it.each([
    'Do not use Redis. SQL is required.',
    'Do not use Redis, but SQL is required.',
    'Do not use Redis, and use SQL.',
  ])('keeps exclusion evidence local to its clause: %s', (text) => {
    const mentions = extractCareerMentions([{ kind: 'JD', text }]);

    expect(mentions.map(({ label, evidenceState, negated }) => [label, evidenceState, negated])).toEqual([
      ['Redis', 'EXCLUDED', true], ['SQL', 'ASSERTED', false],
    ]);
  });

  it('uses a unique canonical foundation Item for a broad skill and retains scoped specialization evidence', async () => {
    const catalog = dataset();
    const foundation = catalog.items.find((item) => item.id === 'sql')!;
    foundation.title = 'SQL Fundamentals';
    foundation.content.scope = 'SQL fundamentals and basic queries';
    foundation.content.inScope = ['SQL basics and relational tables'];
    foundation.content.outcomes = [{ id: 'sql.outcome', description: 'Write basic SQL queries and transactions.' }];

    const specialized = structuredClone(foundation);
    specialized.id = 'sql-query-tuning';
    specialized.title = 'SQL Query Tuning';
    specialized.content.scope = 'SQL query optimization and tuning';
    specialized.content.inScope = ['Query plans and optimizer tuning'];
    specialized.content.outcomes = [{ id: 'sql-query-tuning.outcome', description: 'Optimize SQL query plans and tune indexes.' }];
    catalog.items.push(specialized);
    catalog.roadmaps[0]!.placements.push({ id: 'backend.sql-query-tuning', itemId: specialized.id, groupId: 'main', order: 2, importance: 'REQUIRED', context: '' });

    const broad = await matchCareerRoadmaps(catalog, { requirements: [requirement('sql-broad', 'SQL')] });
    const scoped = await matchCareerRoadmaps(catalog, {
      requirements: [{ ...requirement('sql-tuning', 'SQL'), scope: 'query optimization and tuning' }],
    });

    expect(broad.mappings[0]).toMatchObject({ status: 'EXACT', itemIds: ['sql'] });
    expect(scoped.mappings[0]).toMatchObject({ status: 'PARTIAL', itemIds: ['sql-query-tuning'] });
  });

  it('preserves accented Vietnamese scope context when extracting a source clause', () => {
    const mentions = extractCareerMentions([{ kind: 'GOAL', text: 'Cần SQL với xử lý dữ liệu và giao dịch nâng cao.' }]);

    expect(mentions.map(({ label, scope }) => [label, scope])).toEqual([
      ['SQL', 'dữ liệu và giao dịch nâng cao'],
    ]);
  });

  it('does not treat current CV study as demonstrated experience', () => {
    const mentions = extractCareerMentions([{ kind: 'CV', text:
      'Currently learning Kafka. Want to learn SQL next. Wants to learn Terraform. Đang học Docker. Built React in a lab. Operated Redis in production.' }], undefined, 2);

    expect(mentions.map(({ label, evidenceState, exposure, intent }) => [label, evidenceState, exposure, intent])).toEqual([
      ['Kafka', 'UNKNOWN', undefined, 'UNDECIDED'],
      ['SQL', 'UNKNOWN', undefined, 'UNDECIDED'],
      ['Terraform', 'UNKNOWN', undefined, 'UNDECIDED'],
      ['Docker', 'UNKNOWN', undefined, 'UNDECIDED'],
      ['React', 'ASSERTED', 'PRACTICE', 'UNDECIDED'],
      ['Redis', 'ASSERTED', 'WORK', 'UNDECIDED'],
    ]);
  });

  it('preserves V1 unsupported scope behavior', async () => {
    const requirements = [{ ...requirement('sql-unknown-scope', 'SQL'), scope: 'federated quantum locks' }];
    const legacy = await matchCareerRoadmaps(dataset(), { requirements });

    expect(legacy.mappings[0]).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  });

  it('uses the same V2 scope rules for direct spans as for extracted mentions', () => {
    const text = 'SQL (EXPLAIN) required.';
    const mention = extractCareerMentions([{ kind: 'JD', text }], undefined, 2)[0]!;

    expect(careerScopeForSpan(text, mention.start, mention.end, undefined, 2)).toBe(mention.scope);
  });

  it('validates all public corpus titles and resolves bilingual skill roadmaps to canonical skills', () => {
    const corpus = publicCatalog();
    const skillRoadmaps = corpus.roadmaps.filter((roadmap) => roadmap.kind === 'SKILL_BASED');
    for (const roadmap of skillRoadmaps) {
      expect(roadmap.title.length).toBeLessThanOrEqual(100);
    }
    expect(careerSkillIdentity('Học máy (Machine Learning)').skillKey).toBe(careerSkillIdentity('Machine Learning').skillKey);
    expect(careerSkillIdentity('Amazon Web Services (AWS)').skillKey).toBe(careerSkillIdentity('AWS').skillKey);
    expect(careerSkillIdentity('Go (Golang)').skillKey).toBe(careerSkillIdentity('Go').skillKey);
    expect(careerSkillIdentity('Git và GitHub').skillKey).toBe(careerSkillIdentity('Git').skillKey);
    expect(careerSkillIdentity('Thiết kế Hệ thống (System Design)').skillKey).toBe(careerSkillIdentity('System Design').skillKey);

    const mlResolved = resolveCareerSkillItems(corpus, 'Học máy (Machine Learning)');
    expect(mlResolved.status).toBe('EXACT');
    expect(mlResolved.itemIds).toContain('machine-learning-fundamentals');
    expect(resolveCareerSkillItems(corpus, 'Machine Learning')).toEqual(mlResolved);
  });
});
