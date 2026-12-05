import { validateRoadmapDataset, type RoadmapDataset, type RoadmapItem, type Roadmap } from '@lms/types';
export const cloneRoadmapDraft=(data:RoadmapDataset):RoadmapDataset=>structuredClone(data);
export const validateEditableRoadmapDraft=validateRoadmapDataset;
export function updateRoadmapDraftValue(root:unknown,path:string[],value:unknown):unknown { if(!path.length)return value;const [head,...tail]=path;if(Array.isArray(root))return root.map((item,index)=>index===Number(head)?updateRoadmapDraftValue(item,tail,value):item);return {...(root as object),[head]:updateRoadmapDraftValue((root as Record<string,unknown>)[head],tail,value)}; }
export function retireRoadmapDraft(dataset:RoadmapDataset,roadmapId:string,retire=true):RoadmapDataset|null { const next=cloneRoadmapDraft(dataset);const roadmap=next.roadmaps.find(value=>value.id===roadmapId);if(!roadmap)return null;roadmap.status=retire?'RETIRED':'PREVIEW';return next; }
export function isSavedRoadmapRecordId(savedDataset:RoadmapDataset,currentDataset:RoadmapDataset,path:string[],id:string):boolean {
  const collection=path[0] as keyof Pick<RoadmapDataset,'roadmaps'|'items'|'sources'|'resources'|'itemResourceMappings'>|undefined;
  if(!collection)return false;
  const index=Number(path[1]);
  if(!Number.isInteger(index))return false;
  const currentRecord=(currentDataset[collection] as unknown as Array<Record<string,unknown>>)[index];
  if(typeof currentRecord?.id!=='string')return false;
  const savedRecord=(savedDataset[collection] as unknown as Array<Record<string,unknown>>).find(record=>record.id===currentRecord.id);
  if(!savedRecord)return false;
  const fieldPath=path.slice(2);
  if(fieldPath.length===1&&fieldPath[0]==='id')return savedRecord.id===id;
  const parent=fieldPath.slice(0,-2).reduce<unknown>((value,part)=>{
    if(Array.isArray(value))return value[Number(part)];
    return value&&typeof value==='object'?(value as Record<string,unknown>)[part]:undefined;
  },savedRecord);
  return Array.isArray(parent)&&parent.some(value=>!!value&&typeof value==='object'&&'id'in value&&(value as Record<string,unknown>).id===id);
}
export function createDraftItem(id:string,actorId:string):RoadmapItem{return {id,title:'',summary:'',content:{scope:'',inScope:[],outOfScope:[],outcomes:[],coreIdeas:[],sourceIds:[]},provenance:{derivation:'NEXEDU_AUTHORED',topic:'',sourceIds:[],accessedAt:new Date().toISOString().slice(0,10),sourceRevision:'NexEdu editorial',editorId:actorId}};}
export function createDraftRoadmap(id:string):Roadmap{return {id,slug:id,title:'',description:'',kind:'SKILL_BASED',status:'PREVIEW',scope:{audience:'',inScope:[],outOfScope:[],entryAssumptions:[],outcomes:[]},groups:[],choiceSets:[],branches:[],placements:[],relations:[],links:[],coverageManifest:{requirements:[],benchmarks:[]}};}
export function prepareRoadmapItemDeletion(dataset:RoadmapDataset,itemId:string):{dataset:RoadmapDataset|null;blockedBy:string[]}{const blockedBy=dataset.roadmaps.flatMap(r=>[...r.placements.filter(p=>p.itemId===itemId).map(p=>`${r.slug}/placement/${p.id}`),...r.choiceSets.flatMap(c=>c.candidates.filter(v=>v.kind==='ITEM'&&v.itemId===itemId).map(v=>`${r.slug}/choice/${v.id}`)),...[r.coverageManifest,...r.branches.map(b=>b.coverageManifest)].flatMap(m=>m.requirements.flatMap(q=>q.outcomes.filter(o=>o.mappings.some(v=>v.itemId===itemId)).map(o=>`${r.slug}/coverage/${o.id}`)))]);if(blockedBy.length)return {dataset:null,blockedBy};const next=cloneRoadmapDraft(dataset);next.items=next.items.filter(i=>i.id!==itemId);next.itemResourceMappings=next.itemResourceMappings.filter(m=>m.itemId!==itemId);return {dataset:next,blockedBy};}
export function diffRoadmapDrafts(base:RoadmapDataset,local:RoadmapDataset):Array<{path:string;before:string;after:string}>{const result:Array<{path:string;before:string;after:string}>=[];function visit(a:unknown,b:unknown,path:string){if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){for(const key of new Set([...Object.keys(a),...Object.keys(b)]))visit((a as Record<string,unknown>)[key],(b as Record<string,unknown>)[key],`${path}.${key}`);}else result.push({path,before:JSON.stringify(a)??'—',after:JSON.stringify(b)??'—'});}visit(base,local,'draft');return result;}

export type ItemUsageBacklink = {
  roadmapId: string;
  roadmapTitle: string;
  roadmapSlug: string;
  placementId: string;
  groupTitle: string;
  context: string;
  importance: string;
  branchTitle?: string;
  choiceTitle?: string;
  candidateTitle?: string;
  coverageOutcomes: Array<{ topic: string; description: string; status: string; branchTitle?: string }>;
};

export function getItemRoadmapUsage(dataset: RoadmapDataset, itemId: string): ItemUsageBacklink[] {
  const usage: ItemUsageBacklink[] = [];
  for (const r of dataset.roadmaps) {
    for (const p of r.placements) {
      if (p.itemId === itemId) {
        const branch = p.branchId ? r.branches.find((b) => b.id === p.branchId)?.title : undefined;
        const choice = p.choiceMembership && r.choiceSets.find((value) => value.id === p.choiceMembership?.choiceSetId);
        const candidate = choice?.candidates.find((value) => value.id === p.choiceMembership?.candidateId);
        const candidateTitle = candidate?.kind === 'ITEM'
          ? dataset.items.find((item) => item.id === candidate.itemId)?.title ?? candidate.itemId
          : candidate?.kind === 'BRANCH'
            ? r.branches.find((value) => value.id === candidate.branchId)?.title ?? candidate.branchId
            : undefined;
        const coverageOutcomes = [
          { manifest: r.coverageManifest, branchTitle: undefined, branchId: undefined },
          ...r.branches.map((value) => ({ manifest: value.coverageManifest, branchTitle: value.title, branchId: value.id })),
        ].filter(({ branchId }) => !branchId || branchId === p.branchId).flatMap(({ manifest, branchTitle }) => manifest.requirements.flatMap((requirement) =>
          requirement.outcomes
            .filter((outcome) => outcome.mappings.some((mapping) => mapping.itemId === itemId))
            .map((outcome) => ({ topic: requirement.topic, description: outcome.description, status: outcome.status, branchTitle }))
        ));
        usage.push({
          roadmapId: r.id,
          roadmapTitle: r.title || r.slug,
          roadmapSlug: r.slug,
          placementId: p.id,
          groupTitle: r.groups.find((group) => group.id === p.groupId)?.title ?? p.groupId,
          context: p.context,
          importance: p.importance,
          branchTitle: branch,
          choiceTitle: choice?.title,
          candidateTitle,
          coverageOutcomes,
        });
      }
    }
  }
  return usage;
}

export type RoadmapItemSearchFilters = {
  topic: string;
  validation: 'ALL' | 'ISSUES' | 'CLEAN';
  usage: 'ALL' | 'USED' | 'UNPLACED';
};

function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLocaleLowerCase();
}

function itemValidationIssues(errors: string[], itemId: string): string[] {
  return errors.filter((error) => error.endsWith(`: ${itemId}`) || error.includes(`: ${itemId}/`));
}

export function searchRoadmapItems(
  dataset: RoadmapDataset,
  query: string,
  filters: RoadmapItemSearchFilters,
  validationErrors: string[],
): RoadmapDataset['items'] {
  const needle = normalizeSearchText(query.trim());
  return dataset.items.filter((item) => {
    const usages = getItemRoadmapUsage(dataset, item.id);
    const issues = itemValidationIssues(validationErrors, item.id);
    if (filters.topic !== 'ALL' && normalizeSearchText(item.provenance.topic) !== normalizeSearchText(filters.topic)) return false;
    if (filters.validation === 'ISSUES' && !issues.length || filters.validation === 'CLEAN' && issues.length) return false;
    if (filters.usage === 'USED' && !usages.length || filters.usage === 'UNPLACED' && usages.length) return false;

    const sourceIds = new Set([...item.content.sourceIds, ...item.provenance.sourceIds]);
    const sources = dataset.sources.filter((source) => sourceIds.has(source.id));
    const resources = dataset.itemResourceMappings
      .filter((mapping) => mapping.itemId === item.id)
      .map((mapping) => {
        const resource = dataset.resources.find((value) => value.id === mapping.resourceId);
        return [resource?.title, resource?.id, resource?.kind, mapping.status, mapping.supports];
      });
    const searchable = [
      item.id, item.title, item.summary, ...(item.aliases ?? []), ...(item.tags ?? []),
      item.content.scope, ...item.content.inScope, ...item.content.outOfScope, item.provenance.topic,
      ...sources.flatMap((source) => [source.id, source.title, source.publisher]),
      ...resources.flat(),
      ...usages.flatMap((usage) => [
        usage.roadmapTitle, usage.roadmapSlug, usage.branchTitle, usage.groupTitle, usage.context,
        usage.choiceTitle, usage.candidateTitle, usage.importance,
        ...usage.coverageOutcomes.flatMap((outcome) => [outcome.topic, outcome.description, outcome.status, outcome.branchTitle]),
      ]),
      issues.length ? 'có lỗi validation cần kiểm tra' : 'không có lỗi validation trong bản nháp',
    ].filter((value): value is string => typeof value === 'string').join(' ');
    return !needle || normalizeSearchText(searchable).includes(needle);
  });
}

export function addExistingItemToRoadmap(
  dataset: RoadmapDataset,
  roadmapId: string,
  itemId: string,
  groupId?: string,
): { dataset: RoadmapDataset; placementId: string } {
  const next = cloneRoadmapDraft(dataset);
  const roadmap = next.roadmaps.find((r) => r.id === roadmapId);
  const item = next.items.find((i) => i.id === itemId);
  if (!roadmap || !item) return { dataset: next, placementId: '' };

  const targetGroupId = groupId || roadmap.groups[0]?.id || 'group-foundation';
  if (!roadmap.groups.some((g) => g.id === targetGroupId)) {
    roadmap.groups.push({ id: targetGroupId, title: 'Nội dung cốt lõi', order: 0 });
  }

  const placementId = `placement-${globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
  const order = roadmap.placements.length;
  roadmap.placements.push({
    id: placementId,
    itemId,
    groupId: targetGroupId,
    order,
    importance: 'REQUIRED',
    context: '',
  });

  return { dataset: next, placementId };
}

export type CatalogOverviewCounts = {
  roadmapsTotal: number;
  roadmapsDraft: number;
  roadmapsPreview: number;
  roadmapsSupported: number;
  itemsTotal: number;
  itemsReused: number;
  resourcesTotal: number;
  resourcesPending: number;
  resourcesReviewed: number;
  mappingsTotal: number;
  mappingsPending: number;
  mappingsReviewed: number;
};

export function getCatalogOverviewCounts(dataset: RoadmapDataset): CatalogOverviewCounts {
  const itemUsageCount = new Map<string, number>();
  for (const r of dataset.roadmaps) {
    for (const p of r.placements) {
      itemUsageCount.set(p.itemId, (itemUsageCount.get(p.itemId) || 0) + 1);
    }
  }
  let itemsReused = 0;
  for (const count of itemUsageCount.values()) {
    if (count > 1) itemsReused += 1;
  }

  return {
    roadmapsTotal: dataset.roadmaps.length,
    roadmapsDraft: dataset.roadmaps.filter((r) => r.status === 'DRAFT').length,
    roadmapsPreview: dataset.roadmaps.filter((r) => r.status === 'PREVIEW').length,
    roadmapsSupported: dataset.roadmaps.filter((r) => r.status === 'SUPPORTED').length,
    itemsTotal: dataset.items.length,
    itemsReused,
    resourcesTotal: dataset.resources.length,
    resourcesPending: dataset.resources.filter((res) => res.reviewStatus === 'PENDING').length,
    resourcesReviewed: dataset.resources.filter((res) => res.reviewStatus === 'REVIEWED').length,
    mappingsTotal: dataset.itemResourceMappings.length,
    mappingsPending: dataset.itemResourceMappings.filter((m) => m.status === 'PENDING').length,
    mappingsReviewed: dataset.itemResourceMappings.filter((m) => m.status === 'REVIEWED').length,
  };
}

export function parseErrorTarget(
  error: string,
  dataset: RoadmapDataset,
): { collection: 'roadmaps' | 'items' | 'sources' | 'resources' | 'itemResourceMappings'; index: number } | null {
  const itemMatch = error.match(/(?:item|idea|outcome): ([a-z0-9._-]+)/i);
  if (itemMatch) {
    const targetId = itemMatch[1].split('/')[0];
    const idx = dataset.items.findIndex((i) => i.id === targetId);
    if (idx >= 0) return { collection: 'items', index: idx };
  }
  const roadmapMatch = error.match(/(?:roadmap|placement): ([a-z0-9._-]+)/i);
  if (roadmapMatch) {
    const targetId = roadmapMatch[1].split('/')[0];
    const idx = dataset.roadmaps.findIndex((r) => r.id === targetId);
    if (idx >= 0) return { collection: 'roadmaps', index: idx };
  }
  const resourceMatch = error.match(/resource: ([a-z0-9._-]+)/i);
  if (resourceMatch) {
    const targetId = resourceMatch[1];
    const idx = dataset.resources.findIndex((res) => res.id === targetId);
    if (idx >= 0) return { collection: 'resources', index: idx };
  }
  const sourceMatch = error.match(/source: ([a-z0-9._-]+)/i);
  if (sourceMatch) {
    const targetId = sourceMatch[1];
    const idx = dataset.sources.findIndex((s) => s.id === targetId);
    if (idx >= 0) return { collection: 'sources', index: idx };
  }
  return null;
}
