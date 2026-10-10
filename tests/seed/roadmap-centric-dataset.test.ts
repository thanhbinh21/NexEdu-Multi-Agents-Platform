import { describe, expect, it } from 'vitest';
import { ROADMAP_CENTRIC_DATASET, ROADMAP_OUTCOME_FAMILY_LEDGER } from '../../scripts/roadmap-centric/dataset.js';
import { KNOWLEDGE_FOUNDATION_DATASET } from '../../scripts/knowledge-foundation/dataset.js';
import { validateRoadmapDataset } from '../../packages/types/src/roadmap.js';

const roleSlugs = ['backend', 'frontend', 'full-stack', 'devops', 'qa', 'data-engineer', 'ai-ml-engineer'];
const skillSlugs = ['java', 'python', 'javascript', 'typescript', 'sql', 'git-github', 'linux', 'networking', 'react', 'nodejs', 'spring-boot', 'docker', 'kubernetes'];
const hasVietnameseDiacritics = (value: string) => /[ăâđêôơưĂÂĐÊÔƠƯà-ỹÀ-Ỹ]/u.test(value);
const addedSourceTitles = new Map([
  ['src.js-guide', 'JavaScript Guide'], ['src.linux-ip', 'ip(7) Linux manual page'],
  ['src.linux-resolv', 'resolv.conf(5) Linux manual page'], ['src.linux-signal', 'signal(7) Linux manual page'],
  ['src.linux-chmod', 'chmod(2) Linux manual page'], ['src.dns-rfc1034', 'RFC 1034: Domain Names—Concepts and Facilities'],
  ['src.tcp-rfc9293', 'RFC 9293: Transmission Control Protocol (TCP)'],
  ['src.tls-rfc8446', 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3'],
  ['src.linux-ps', 'ps(1) Linux manual page'], ['src.airflow', 'Apache Airflow: DAG Runs and Backfills'],
  ['src.html-standard', 'HTML Standard'],
  ['src.spring', 'Spring Boot Reference Documentation'], ['src.wcag', 'Web Content Accessibility Guidelines (WCAG) 2.2'],
  ['src.web-vitals', 'Web Vitals'], ['src.terraform', 'Terraform language documentation'],
  ['src.nist-stat', 'NIST/SEMATECH e-Handbook of Statistical Methods'], ['src.pandas', 'Pandas User Guide'],
  ['src.testing-syllabus-v4-0-1', 'ISTQB Certified Tester Foundation Level Syllabus v4.0.1'],
  ['src.pact-how-it-works', 'How Pact works'],
]);

describe('roadmap-centric canonical dataset', () => {
  it('has the requested 7 role and 13 directly discoverable skill roadmaps over generic reusable items', () => {
    const { items, roadmaps } = ROADMAP_CENTRIC_DATASET;
    expect(new Set(items.map(item => item.id)).size).toBe(items.length);
    expect(roadmaps.filter(roadmap => roadmap.kind === 'ROLE_BASED').map(roadmap => roadmap.slug).sort()).toEqual([...roleSlugs].sort());
    expect(roadmaps.filter(roadmap => roadmap.kind === 'SKILL_BASED').map(roadmap => roadmap.slug).sort()).toEqual([...skillSlugs].sort());
    expect(new Set(roadmaps.map(roadmap => roadmap.slug)).size).toBe(20);
    expect(validateRoadmapDataset(ROADMAP_CENTRIC_DATASET)).toEqual([]);
    for (const rows of [items, roadmaps, ROADMAP_CENTRIC_DATASET.resources, ROADMAP_CENTRIC_DATASET.sources]) {
      expect(rows.map(row => row.id)).toEqual([...rows.map(row => row.id)].sort());
    }
    const sourceById = new Map(ROADMAP_CENTRIC_DATASET.sources.map(source => [source.id, source]));
    for (const resource of ROADMAP_CENTRIC_DATASET.resources) {
      const source = sourceById.get(resource.sourceId)!;
      expect(source.type).toBeTruthy();
      expect(source.language).toBeTruthy();
      expect(source.category).toBeTruthy();
      expect(resource.supports).toMatch(/^Tài liệu này /);
      expect(resource.supports).toContain('Item sau:');
    }
  });

  it('teaches each canonical item with substantive authored content and at least one free source', () => {
    const { items, resources, sources } = ROADMAP_CENTRIC_DATASET;
    const sourceIds = new Set(sources.map(source => source.id));
    const resourceById = new Map(resources.map(resource => [resource.id, resource]));
    for (const item of items) {
      expect(item.content.scope.length, item.id).toBeGreaterThan(60);
      expect(item.content.inScope.length, item.id).toBeGreaterThanOrEqual(2);
      expect(item.content.outOfScope.length, item.id).toBeGreaterThanOrEqual(1);
      expect(item.content.outcomes.length, item.id).toBeGreaterThanOrEqual(2);
      expect(item.content.coreIdeas.length, item.id).toBeGreaterThanOrEqual(3);
      expect(item.content.reviewQuestions.length, item.id).toBeGreaterThanOrEqual(2);
      expect(item.resourceIds.some(id => resourceById.get(id)?.tier === 'FREE'), item.id).toBe(true);
      for (const idea of item.content.coreIdeas) {
        expect(idea.explanation.length, `${item.id}/${idea.id}`).toBeGreaterThan(80);
        expect(idea.examples.length, `${item.id}/${idea.id}`).toBeGreaterThanOrEqual(1);
        expect(idea.sourceIds.length, `${item.id}/${idea.id}`).toBeGreaterThan(0);
        expect(idea.sourceIds.every(id => sourceIds.has(id)), `${item.id}/${idea.id}`).toBe(true);
      }
    }
  });

  it('stores Vietnamese editorial prose while preserving external source titles and technical examples', () => {
    const addedItemIds = new Set([
      'programming-foundations', 'javascript-fundamentals', 'git-collaboration', 'linux-fundamentals',
      'networking-fundamentals', 'spring-boot-foundations', 'integration-testing', 'qa-risk-testing',
      'web-accessibility-responsive', 'frontend-performance-delivery', 'infrastructure-as-code',
      'data-pipeline-quality', 'statistics-experimental-reasoning', 'eda-visualization',
    ]);
    const assertVietnamese = (value: string, label: string) => expect.soft(hasVietnameseDiacritics(value), `${label}: ${value}`).toBe(true);
    const itemProse = ROADMAP_CENTRIC_DATASET.items.flatMap(item => [
      [`${item.id}.title`, item.title], [`${item.id}.summary`, item.summary], [`${item.id}.scope`, item.content.scope],
      ...item.content.inScope.map((value, index) => [`${item.id}.inScope[${index}]`, value] as const),
      ...item.content.outOfScope.map((value, index) => [`${item.id}.outOfScope[${index}]`, value] as const),
      ...item.content.outcomes.map((value, index) => [`${item.id}.outcomes[${index}]`, value] as const),
      ...(item.content.coreIdeas ?? []).flatMap(idea => [
        [`${item.id}.${idea.id}.title`, idea.title], [`${item.id}.${idea.id}.explanation`, idea.explanation],
        ...idea.examples.flatMap((example, index) => [
          [`${item.id}.${idea.id}.examples[${index}].title`, example.title],
          [`${item.id}.${idea.id}.examples[${index}].explanation`, example.explanation],
          ...(example.expectedResult ? [[`${item.id}.${idea.id}.examples[${index}].expectedResult`, example.expectedResult] as const] : []),
        ]),
      ]),
      ...(item.content.reviewQuestions ?? []).flatMap((question, index) => [
        [`${item.id}.reviewQuestions[${index}].prompt`, question.prompt],
        [`${item.id}.reviewQuestions[${index}].answer`, question.answer],
        [`${item.id}.reviewQuestions[${index}].explanation`, question.explanation],
        ...(question.options ?? []).map((option, optionIndex) => [`${item.id}.reviewQuestions[${index}].options[${optionIndex}]`, option] as const),
      ]),
      ...(item.content.learningReferences ?? []).map((reference, index) => [`${item.id}.learningReferences[${index}].supports`, reference.supports] as const),
      ...(item.content.granularityRationale ? [[`${item.id}.granularityRationale`, item.content.granularityRationale] as const] : []),
      ...(item.content.reviewQuestionRationale ? [[`${item.id}.reviewQuestionRationale`, item.content.reviewQuestionRationale] as const] : []),
    ] as Array<readonly [string, string]>);
    expect(ROADMAP_CENTRIC_DATASET.items.filter(item => addedItemIds.has(item.id))).toHaveLength(14);
    for (const [label, value] of itemProse) {
      if (label === 'docker.title') expect(value).toBe('Docker');
      else if (label === 'sql.title') expect(value).toBe('SQL');
      else assertVietnamese(value, label);
    }

    for (const resource of ROADMAP_CENTRIC_DATASET.resources) assertVietnamese(resource.supports, resource.id);
    for (const roadmap of ROADMAP_CENTRIC_DATASET.roadmaps) {
      assertVietnamese(roadmap.description, `${roadmap.slug}.description`);
      for (const group of roadmap.groups) assertVietnamese(group.title, group.id);
      for (const alternative of roadmap.alternatives) assertVietnamese(alternative.title, alternative.id);
      for (const branch of roadmap.branches) assertVietnamese(branch.title, branch.id);
      for (const placement of roadmap.placements) assertVietnamese(placement.context, `${roadmap.slug}/${placement.itemId}`);
      for (const relation of roadmap.relations) assertVietnamese(relation.reason, relation.id);
      for (const provenance of roadmap.provenance ?? []) assertVietnamese(provenance.rationale, `${roadmap.slug}/${provenance.sourceSlug}`);
    }

    const sourceById = new Map(ROADMAP_CENTRIC_DATASET.sources.map(source => [source.id, source]));
    expect(sourceById.size).toBe(ROADMAP_CENTRIC_DATASET.sources.length);
    const referencedSourceIds = [...new Set(ROADMAP_CENTRIC_DATASET.items.flatMap(item => [
      ...(item.content.sourceIds ?? []),
      ...(item.content.learningReferences ?? []).map(reference => reference.sourceId),
      ...(item.content.coreIdeas ?? []).flatMap(idea => idea.sourceIds),
    ]))].sort();
    expect(ROADMAP_CENTRIC_DATASET.sources.map(source => source.id)).toEqual(referencedSourceIds);
    expect(sourceById.has('src.testing')).toBe(false);
    expect(ROADMAP_CENTRIC_DATASET.resources.some(resource => resource.sourceId === 'src.testing')).toBe(false);
    const originalById = new Map(KNOWLEDGE_FOUNDATION_DATASET.sources.map(source => [source.id, source]));
    for (const source of ROADMAP_CENTRIC_DATASET.sources) {
      const original = originalById.get(source.id);
      if (original) {
        expect(source.title).toBe(original.title);
        expect(source.type).toBe(original.type);
        expect(source.language).toBe(original.language);
        expect(source.category).toBe(original.category);
        expect(source.url).toBe(original.url);
        expect(source.version).toBe(original.version);
      }
    }
    const newlyAddedSources = ROADMAP_CENTRIC_DATASET.sources.filter(source => !originalById.has(source.id));
    expect(newlyAddedSources.map(source => source.id)).toEqual([...addedSourceTitles.keys()].sort());
    for (const source of newlyAddedSources) {
      expect(source.title).toBe(addedSourceTitles.get(source.id));
      expect(source.type).toBe('DOCUMENTATION');
      expect(source.language).toBe('en');
      expect(source.category).toBe('KNOWLEDGE');
      assertVietnamese(source.useBasis, `${source.id}.useBasis`);
    }
    expect(ROADMAP_CENTRIC_DATASET.items.flatMap(item => item.content.coreIdeas ?? []).flatMap(idea => idea.examples).some(example => example.code?.includes('const '))).toBe(true);
  });

  it('reuses each selected legacy Unit body once and keeps JavaScript separate from TypeScript', () => {
    const deferredLegacyIds = new Set(['unit.go-fundamentals', 'unit.csharp-dotnet-fundamentals']);
    const legacyUnits = KNOWLEDGE_FOUNDATION_DATASET.nodes.filter(node => node.kind === 'UNIT' && node.content && !deferredLegacyIds.has(node.id));
    const reused = ROADMAP_CENTRIC_DATASET.items.filter(item => item.legacyNodeId);
    expect(reused).toHaveLength(20);
    expect(new Set(reused.map(item => item.legacyNodeId)).size).toBe(20);
    for (const legacy of legacyUnits) {
      const item = reused.find(candidate => candidate.legacyNodeId === legacy.id);
      expect(item?.id).toBe(legacy.id.replace(/^unit\./, ''));
      expect(item?.content.coreIdeas.map(idea => idea.id)).toEqual(legacy.content.coreIdeas.map(idea => idea.id));
      const activeSourceId = (sourceId: string) => sourceId === 'src.testing' ? 'src.testing-syllabus-v4-0-1' : sourceId;
      expect(item?.content.sourceIds).toEqual(legacy.content.sourceIds.map(activeSourceId));
      expect(item?.content.coreIdeas.map(idea => idea.sourceIds)).toEqual(legacy.content.coreIdeas.map(idea => idea.sourceIds.map(activeSourceId)));
      expect(item?.content.coreIdeas.flatMap(idea => idea.examples.map(example => example.code))).toEqual(legacy.content.coreIdeas.flatMap(idea => idea.examples.map(example => example.code)));
    }
    const javascript = ROADMAP_CENTRIC_DATASET.items.find(item => item.id === 'javascript-fundamentals')!;
    const typescript = ROADMAP_CENTRIC_DATASET.items.find(item => item.id === 'typescript-fundamentals')!;
    expect(javascript.content.coreIdeas.map(idea => idea.id)).not.toEqual(typescript.content.coreIdeas.map(idea => idea.id));
    expect(javascript.content.sourceIds).toContain('src.js-guide');
    expect(typescript.content.sourceIds).toContain('src.typescript');
  });

  it('records the fixed 40 outcome families and counts every corpus-supported family', () => {
    const itemIds = new Set(ROADMAP_CENTRIC_DATASET.items.map(item => item.id));
    expect(ROADMAP_OUTCOME_FAMILY_LEDGER).toHaveLength(40);
    expect(new Set(ROADMAP_OUTCOME_FAMILY_LEDGER.map(([id]) => id)).size).toBe(40);
    const covered = ROADMAP_OUTCOME_FAMILY_LEDGER.filter(([, , itemId]) => itemId !== null);
    expect(covered).toHaveLength(38);
    expect(covered.every(([, , itemId]) => itemIds.has(itemId!))).toBe(true);
    expect(ROADMAP_OUTCOME_FAMILY_LEDGER.filter(([, , itemId]) => itemId === null).map(([id]) => id).sort()).toEqual(['distributed-data', 'retrieval-grounding']);
  });

  it('keeps roadmap kind and local placement semantics independent of canonical Item identity', () => {
    const itemIds = new Set(ROADMAP_CENTRIC_DATASET.items.map(item => item.id));
    for (const roadmap of ROADMAP_CENTRIC_DATASET.roadmaps) {
      expect(roadmap.placements.length, roadmap.slug).toBeGreaterThan(0);
      expect(roadmap.placements.every(placement => itemIds.has(placement.itemId)), roadmap.slug).toBe(true);
      expect(roadmap.provenance?.length, roadmap.slug).toBeGreaterThan(0);
    }
    expect(ROADMAP_CENTRIC_DATASET.items.some(item => item.id === 'javascript-fundamentals')).toBe(true);
    expect(ROADMAP_CENTRIC_DATASET.items.some(item => item.id === 'typescript-fundamentals')).toBe(true);
    const javaRoadmap = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'java')!;
    expect(javaRoadmap.placements.map(placement => placement.itemId)).toEqual(expect.arrayContaining([
      'java-fundamentals', 'spring-boot-foundations', 'http-api-fundamentals', 'sql', 'docker',
    ]));
    const networking = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'networking')!;
    expect(networking.provenance?.every(source => !source.sourceUrl.endsWith('/networking'))).toBe(true);
    for (const slug of ['backend', 'frontend']) {
      const roadmap = ROADMAP_CENTRIC_DATASET.roadmaps.find(candidate => candidate.slug === slug)!;
      expect(roadmap.placements.map(placement => placement.itemId)).toEqual(expect.arrayContaining(['git-collaboration', 'software-testing']));
    }
  });

  it('keeps language foundations, claim-specific test citations, and roadmap guidance explicit', () => {
    const typescript = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'typescript')!;
    const placementByItem = new Map(typescript.placements.map(placement => [placement.itemId, placement]));
    expect(placementByItem.get('javascript-fundamentals')?.importance).toBe('REQUIRED');
    expect(placementByItem.get('typescript-fundamentals')?.importance).toBe('REQUIRED');
    expect(placementByItem.get('git-collaboration')?.importance).toBe('RECOMMENDED');
    expect(placementByItem.get('software-testing')?.importance).toBe('RECOMMENDED');
    expect(typescript.relations).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'PREREQUISITE', fromItemId: 'javascript-fundamentals', toItemId: 'typescript-fundamentals' }),
    ]));

    const python = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'python')!;
    expect(python.placements.map(placement => placement.itemId)).toEqual(expect.arrayContaining([
      'programming-foundations', 'git-collaboration', 'python-fundamentals', 'software-testing',
    ]));
    expect(python.relations).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'RECOMMENDED_BEFORE', fromItemId: 'programming-foundations', toItemId: 'python-fundamentals' }),
      expect.objectContaining({ type: 'RECOMMENDED_BEFORE', fromItemId: 'python-fundamentals', toItemId: 'software-testing' }),
    ]));

    const integration = ROADMAP_CENTRIC_DATASET.items.find(item => item.id === 'integration-testing')!;
    const ideasById = new Map(integration.content.coreIdeas.map(idea => [idea.id, idea]));
    expect(ideasById.get('integration-testing.boundary')?.sourceIds).toEqual(['src.http', 'src.learn.test-pyramid']);
    expect(ideasById.get('integration-testing.contract')?.sourceIds).toEqual(['src.pact-how-it-works']);
    expect(ideasById.get('integration-testing.reliability')?.sourceIds).toEqual(['src.learn.test-e2e-cost', 'src.learn.test-pyramid']);
    for (const sourceId of integration.content.sourceIds) {
      const expectedIdeaIds = integration.content.coreIdeas.filter(idea => idea.sourceIds.includes(sourceId)).map(idea => idea.id);
      const reference = integration.content.learningReferences?.find(candidate => candidate.sourceId === sourceId);
      expect(reference?.coreIdeaIds).toEqual(expectedIdeaIds);
    }
    for (const item of ROADMAP_CENTRIC_DATASET.items) {
      const ideaSources = [...new Set(item.content.coreIdeas.flatMap(idea => idea.sourceIds))].sort();
      expect([...item.content.sourceIds].sort()).toEqual(ideaSources);
    }
  });

  it('models language choices as roadmap-local branches and keeps shared prerequisites explicit', () => {
    const backend = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'backend')!;
    const track = backend.alternatives.find(alternative => alternative.id === 'backend.implementation-track')!;
    const trackBranches = backend.branches.filter(branch => branch.alternativeGroup === track.id);
    expect(track.required).toBe(true);
    expect(trackBranches.map(branch => branch.id).sort()).toEqual(['backend.java', 'backend.node', 'backend.python']);
    for (const branch of trackBranches) {
      expect(backend.placements.filter(placement => placement.branchId === branch.id).length).toBeGreaterThan(0);
      expect(backend.placements.filter(placement => placement.branchId === branch.id).every(placement => placement.alternativeGroup === track.id)).toBe(true);
    }
    expect(backend.relations).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'BRANCH', fromItemId: 'http-api-fundamentals', toItemId: 'nodejs-backend-fundamentals', branchId: 'backend.node' }),
      expect.objectContaining({ type: 'PREREQUISITE', fromItemId: 'typescript-fundamentals', toItemId: 'nodejs-backend-fundamentals' }),
      expect.objectContaining({ type: 'PREREQUISITE', fromItemId: 'networking-fundamentals', toItemId: 'http-api-fundamentals' }),
    ]));
    expect(new Set(backend.groups.map(group => group.title))).toEqual(new Set(['Nền tảng', 'Thực hành ứng dụng', 'Triển khai và vận hành']));
    const fullStack = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'full-stack')!;
    expect(fullStack.branches.map(branch => branch.id).sort()).toEqual(['full-stack.java', 'full-stack.node']);
    for (const sharedItemId of ['javascript-fundamentals', 'typescript-fundamentals']) {
      expect(fullStack.placements.find(placement => placement.itemId === sharedItemId)?.branchId).toBeUndefined();
    }
    expect(fullStack.placements.find(placement => placement.itemId === 'nodejs-backend-fundamentals')?.branchId).toBe('full-stack.node');
    const aiMl = ROADMAP_CENTRIC_DATASET.roadmaps.find(roadmap => roadmap.slug === 'ai-ml-engineer')!;
    expect(aiMl.placements.find(placement => placement.itemId === 'deep-learning-fundamentals')?.importance).toBe('OPTIONAL');
  });
});
