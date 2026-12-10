import { matchCareerRoadmaps } from '../../packages/types/src/career-intelligence.js';
import {describe,it,expect} from 'vitest';
import {buildRoadmapCatalog,WAVE_A_SLUGS,MASTER_PLAN_SLUGS} from '../../data/canonical/build-catalog.js';
import {ROADMAP_DATASET} from '../../data/canonical/dataset.js';
import {validateRoadmapDataset,roadmapNextItem,publicRoadmapDataset} from '../../packages/types/src/roadmap.js';
import {CANDIDATE_ITEMS} from '../../data/canonical/items/index.js';
describe('canonical Roadmap seed',()=>{
  it('keeps the demo selection reusable with practical examples and a substantive review bank',()=>{
    const data=buildRoadmapCatalog();
    const selected=['frontend','full-stack','devops','data-engineer','qa','javascript','react','sql','git-github','docker'];
    const roadmaps=data.roadmaps.filter(r=>selected.includes(r.slug));
    expect(roadmaps.filter(r=>r.kind==='ROLE_BASED')).toHaveLength(5);
    expect(roadmaps.filter(r=>r.kind==='SKILL_BASED')).toHaveLength(5);
    const ids=new Set(roadmaps.flatMap(r=>r.placements.map(p=>p.itemId)));
    expect(ids.size).toBe(89);
    for(const item of data.items.filter(i=>ids.has(i.id))){
      const questions=item.content.reviewQuestions??[];
      expect(questions.length,item.id).toBeGreaterThanOrEqual(15);
      expect(questions.length,item.id).toBeLessThanOrEqual(25);
      expect(new Set(questions.map(q=>q.prompt.trim().toLocaleLowerCase())).size,item.id).toBe(questions.length);
      expect(questions.every(q=>q.answer.trim()&&q.explanation.trim()&&q.coreIdeaIds.length),item.id).toBe(true);
      expect(item.content.examples?.some(e=>e.expectedResult&&e.explanation),item.id).toBe(true);
      expect(item.content.practice?.length,item.id).toBeGreaterThan(0);
    }
    // Stable graph/lifecycle is compared with the published-input baseline until export.
    expect(data.roadmaps).toEqual(ROADMAP_DATASET.roadmaps);
  });
  it('rejects ambiguous public routes and invalid optional learning evidence',()=>{
    const data=buildRoadmapCatalog();
    const supported=structuredClone(data);supported.roadmaps.find(r=>r.slug==='backend')!.status='SUPPORTED';supported.roadmaps.find(r=>r.slug==='backend')!.branches[0].status='PREVIEW';expect(validateRoadmapDataset(supported)).toContain('Supported roadmap offers unsupported branch: roadmap.backend/backend.java');
    supported.roadmaps.find(r=>r.slug==='backend')!.branches[0].status='SUPPORTED';expect(validateRoadmapDataset(supported)).toEqual([]);
    supported.roadmaps.find(r=>r.slug==='backend')!.placements.push({id:'extra.required',itemId:'rust-traits-error-handling',groupId:'foundation',order:100,importance:'REQUIRED',context:'Uncovered extension'});expect(validateRoadmapDataset(supported).some(e=>e.startsWith('Supported route has unready Item outcome:'))).toBe(true);
    const obsolete=structuredClone(data);Object.assign(obsolete.roadmaps[0],{contentRevision:1});expect(validateRoadmapDataset(obsolete)).toContain('Obsolete Roadmap field: contentRevision');
    const duplicate=structuredClone(data);duplicate.roadmaps[1].slug=duplicate.roadmaps[0].slug;expect(validateRoadmapDataset(duplicate)).toContain('Duplicate roadmap slug');
    const question=structuredClone(data),item=question.items[0];
    item.content.reviewQuestions=[{id:'check',prompt:'Reason about the concept',answer:'An explanation',explanation:'A supported explanation',coreIdeaIds:[item.content.coreIdeas[0].id],options:['First','Second'],correctOption:2}];
    expect(validateRoadmapDataset(question)).toContain(`Invalid questions: ${item.id}`);
    item.content.reviewQuestions[0].correctOption=0;expect(validateRoadmapDataset(question)).toEqual([]);
    item.content.learningReferences=[{sourceId:item.content.sourceIds[0],supports:'This idea',coreIdeaIds:['unknown.idea']}];expect(validateRoadmapDataset(question)).toContain(`Invalid learning references: ${item.id}`);
  });
  it('builds one catalog with all six complete minimum mappings and shared Backend branch closure',()=>{
    const data=buildRoadmapCatalog();expect(validateRoadmapDataset(data)).toEqual([]);expect(data).toEqual(ROADMAP_DATASET);expect(data.roadmaps).toHaveLength(70);
    expect(data.roadmaps.filter(r=>MASTER_PLAN_SLUGS.includes(r.slug))).toHaveLength(45);expect(data.roadmaps.filter(r=>!MASTER_PLAN_SLUGS.includes(r.slug))).toHaveLength(25);
    const visible=publicRoadmapDataset(data);expect(visible.roadmaps).toHaveLength(66);expect(visible.roadmaps.every(r=>r.status==='PREVIEW'||r.status==='SUPPORTED')).toBe(true);expect(visible.roadmaps.find(r=>r.slug==='sql')!.status).toBe('SUPPORTED');expect(validateRoadmapDataset(visible)).toEqual([]);
    expect(data.roadmaps.filter(r=>r.status==='SUPPORTED').map(r=>r.slug).sort()).toEqual(['backend','git-github','java','networking','spring-boot','sql']);
    expect(data.roadmaps.filter(r=>r.status==='PREVIEW')).toHaveLength(60);expect(data.roadmaps.filter(r=>r.status==='DRAFT').map(r=>r.slug).sort()).toEqual(['ai-red-teaming','blockchain-developer','embedded-systems','game-developer']);
    expect(data.items.find(i=>i.id==='data-modeling-fundamentals')!.content.coreIdeas.find(i=>i.id==='dm.tradeoffs')!.outcomeIds).toEqual(['data-modeling-fundamentals.outcome.4']);
    expect(data.itemResourceMappings.find(m=>m.itemId==='linux-fundamentals'&&m.resourceId==='resource.src.linux-resolv')!.outcomeIds).toEqual(['linux-fundamentals.outcome.3']);
    expect(new Set(data.items.map(i=>JSON.stringify(i.content.coreIdeas.map(c=>c.explanation)))) .size).toBe(data.items.length);
    for(const candidate of CANDIDATE_ITEMS.filter(i=>i.content.examples||i.content.reviewQuestions)){const item=data.items.find(i=>i.id===candidate.id)!;expect(item.content).toEqual(candidate.content);}
    for(const slug of WAVE_A_SLUGS){const roadmap=data.roadmaps.find(r=>r.slug===slug)!;for(const r of roadmap.coverageManifest.requirements)for(const o of r.outcomes){expect(o.mappings.length).toBeGreaterThan(0);for(const m of o.mappings)expect(data.items.find(i=>i.id===m.itemId)!.content.coreIdeas.filter(i=>m.coreIdeaIds.includes(i.id)).every(i=>i.outcomeIds.includes(m.outcomeId))).toBe(true);}}
    const backend=data.roadmaps.find(r=>r.slug==='backend')!;
    expect(backend.title).toContain('Java, Spring Boot, PostgreSQL');expect(backend.status).toBe('SUPPORTED');expect(backend.branches[0].status).toBe('SUPPORTED');
    expect(backend.branches[0].coverageManifest.requirements.some(r=>r.id==='spring.mvc-validation')).toBe(true);
    expect(backend.placements.some(p=>p.itemId==='spring-boot-web'&&p.branchId==='backend.java')).toBe(true);
    expect(backend.placements.some(p=>p.itemId==='sql-transactions'&&p.branchId==='backend.java')).toBe(true);
    const java=data.roadmaps.find(r=>r.slug==='java')!;
    expect(java.coverageManifest.requirements.find(r=>r.id==='io')!.outcomes[0].mappings[0]).toMatchObject({itemId:'java-io-streams',outcomeId:'java-io-streams.outcome.io',coreIdeaIds:['jios.io-boundaries']});
    const bad=structuredClone(data);bad.roadmaps[0].coverageManifest.requirements[0].outcomes[0].mappings[0].outcomeId='unrelated';expect(validateRoadmapDataset(bad)).not.toEqual([]);
    expect(roadmapNextItem(backend,{}, {},'spring-boot-web')).toBe('programming-foundations');
    expect(roadmapNextItem(backend,{}, {'backend.implementation-track':'backend.java'},'spring-boot-web')).toBe('spring-boot-web');
    expect(data.items.find(i=>i.id==='cicd-pipeline-design')!.content.coreIdeas.find(i=>i.id==='cicd.dependency-cache')!.outcomeIds).toContain('cicd.outcome.caching');
    expect(data.items.find(i=>i.id==='networking-fundamentals')!.content.coreIdeas.find(i=>i.id==='network.request-diagnosis')!.outcomeIds).toEqual(['networking-fundamentals.outcome.request-trace']);
    const networking=data.roadmaps.find(r=>r.slug==='networking')!;
    for(const outcomeId of ['networking-fundamentals.outcome.request-trace','networking-fundamentals.outcome.ports'])expect(networking.coverageManifest.requirements.flatMap(r=>r.outcomes).some(o=>o.status==='ACCEPTED'&&o.mappings.some(m=>m.outcomeId===outcomeId))).toBe(true);
    const noResource=structuredClone(data);noResource.resources.find(r=>r.id===java.coverageManifest.requirements[0].outcomes[0].mappings[0].resourceIds[0])!.reviewStatus='PENDING';expect(validateRoadmapDataset(noResource)).not.toEqual([]);
    const noCandidate=structuredClone(data);noCandidate.roadmaps.find(r=>r.slug==='backend')!.choiceSets[0].candidates.push({id:'missing.choice',kind:'ITEM',itemId:'java-io-streams'});expect(validateRoadmapDataset(noCandidate)).not.toEqual([]);
  });
});

describe('GraphQL learning coverage', () => {
  it('teaches its advertised skills with canonical content, direct free references and outcome mappings', () => {
    const dataset = buildRoadmapCatalog();
    const roadmap = dataset.roadmaps.find(roadmap => roadmap.slug === 'graphql')!;
    const ids = ['graphql-schema-operations', 'graphql-resolvers-dataloader', 'graphql-subscriptions-security'];
    expect(roadmap.status).toBe('PREVIEW');
    expect(roadmap.placements.map(placement => placement.id)).toEqual(expect.arrayContaining(['sk.gql.http', 'sk.gql.node', 'sk.gql.sec']));
    for (const id of ids) {
      const item = dataset.items.find(item => item.id === id);
      expect(item, `Canonical teaching content is missing: ${id}`).toBeDefined();
      expect(roadmap.placements.some(placement => placement.itemId === id)).toBe(true);
      expect(item!.content.coreIdeas.length).toBeGreaterThanOrEqual(2);
      for (const outcome of item!.content.outcomes) {
        expect(item!.content.coreIdeas.some(idea => idea.outcomeIds.includes(outcome.id))).toBe(true);
        const mappings = dataset.itemResourceMappings.filter(mapping => mapping.itemId === id && mapping.outcomeIds.includes(outcome.id));
        expect(mappings.some(mapping => mapping.status === 'REVIEWED' && dataset.resources.some(resource => resource.id === mapping.resourceId && resource.access === 'FREE' && resource.reviewStatus === 'REVIEWED'))).toBe(true);
        expect(roadmap.coverageManifest.requirements.some(requirement => requirement.outcomes.some(entry => entry.mappings.some(mapping => mapping.itemId === id && mapping.outcomeId === outcome.id)))).toBe(true);
      }
      expect(item!.content.sourceIds.every(id => dataset.sources.some(source => source.id === id && /^https:\/\/(graphql\.org|github\.com\/graphql\/)/.test(source.url)))).toBe(true);
    }
    expect(validateRoadmapDataset(dataset)).toEqual([]);
  });

  it('matches GraphQL to real published teaching content without a matcher exception', async () => {
    const result = await matchCareerRoadmaps(publicRoadmapDataset(buildRoadmapCatalog()), {
      requirements: [{ id: 'graphql', label: 'GraphQL', sourceKind: 'JD', sourceText: 'GraphQL', start: 0, end: 7,
        priority: 'MUST', negated: false, statementType: 'REQUIREMENT', intent: 'LEARN', confirmed: true }],
    });
    expect(result.mappings[0]).toMatchObject({ status: 'EXACT', itemIds: ['graphql-schema-operations'] });
  });
});

describe('SQL learning coverage', () => {
  it('requires the SQL foundation before schema changes and parameterized queries', () => {
    const roadmap = buildRoadmapCatalog().roadmaps.find(roadmap => roadmap.slug === 'sql')!;
    expect(roadmap.status).toBe('SUPPORTED');
    const prerequisites = roadmap.relations
      .filter(relation => relation.type === 'PREREQUISITE')
      .map(({ fromPlacementId, toPlacementId }) => [fromPlacementId, toPlacementId]);

    expect(prerequisites).toEqual(expect.arrayContaining([
      ['sql', 'sql-schema-evolution'],
      ['sql', 'sql-safe-queries'],
    ]));
  });

  it('labels batch backfill bounds as illustrative parameters rather than runnable SQL syntax', () => {
    const item = buildRoadmapCatalog().items.find(item => item.id === 'sql-schema-evolution')!;
    const example = item.content.examples!.find(example => example.title === 'Backfill theo batch')!;

    expect(example.explanation).toContain('minh họa');
    expect(example.explanation).toContain(':last_id');
    expect(example.explanation).toContain(':batch_end');
    expect(example.explanation).toContain('bind');
  });

  it('labels the transaction example named parameter as illustrative and driver-specific', () => {
    const item = buildRoadmapCatalog().items.find(item => item.id === 'sql-transactions')!;
    const example = item.content.examples!.find(example => example.title === 'Update có điều kiện')!;

    expect(example.explanation).toContain(':id');
    expect(example.explanation).toContain('không phải cú pháp SQL portable');
    expect(example.explanation).toContain('placeholder theo driver');
  });

  it('describes the GitLab migration source for what it supports', () => {
    const source = buildRoadmapCatalog().sources.find(source => source.id === 'sql.gitlab.expand-contract')!;

    expect(source.useBasis).toContain('migration/deployment guidance');
    expect(source.useBasis).not.toContain('security guidance');
  });
});
