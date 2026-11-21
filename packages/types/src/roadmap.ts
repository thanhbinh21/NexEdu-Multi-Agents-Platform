/** Canonical Roadmap model. Stable identities; one editable draft and one published catalog. */

export type RoadmapSupportStatus = 'DRAFT' | 'PREVIEW' | 'SUPPORTED' | 'RETIRED';
export type RoadmapImportance = 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL';
export type RoadmapKind = 'ROLE_BASED' | 'SKILL_BASED';
export type RoadmapCoverageStatus = 'ACCEPTED' | 'PARTIAL' | 'MISSING' | 'OUT_OF_SCOPE';

export function normalizeRoadmapSearchText(value: string): string {
  return value.normalize('NFKC').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/gu, 'd').toLowerCase().trim().replace(/\s+/gu, ' ');
}

export function normalizeRoadmapSearchPhrase(value: string): string {
  return normalizeRoadmapSearchText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/gu, ' ');
}

export function hasRoadmapSearchWholePhrase(text: string, phrase: string): boolean {
  const normalizedText = normalizeRoadmapSearchPhrase(text);
  const normalizedPhrase = normalizeRoadmapSearchPhrase(phrase);
  if (!normalizedText || !normalizedPhrase) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPhrase} `);
}

export function roadmapIdentityPhrases(roadmap: { title: string; slug?: string }): string[] {
  const phrases = new Set<string>();
  const add = (raw: string | undefined) => {
    if (!raw) return;
    const text = normalizeRoadmapSearchText(raw);
    const phrase = normalizeRoadmapSearchPhrase(raw);
    if (text.length >= 2) phrases.add(text);
    if (phrase.length >= 2) phrases.add(phrase);
  };
  add(roadmap.title);
  const parenMatch = /^([^(]+)\(([^)]+)\)/u.exec(roadmap.title);
  if (parenMatch) {
    add(parenMatch[1]);
    add(parenMatch[2]);
  }
  if (roadmap.slug) add(roadmap.slug);
  return [...phrases];
}

const ROADMAP_SEARCH_CONNECTOR_TOKENS = new Set([
  'va', 'and', 'vs', 'versus', 'hoac', 'or', 'voi', 'cung',
]);

export function resolveRoadmapSearchTargets(
  rawQuery: string,
  roadmaps: ReadonlyArray<{ title: string; slug?: string }>,
  items?: ReadonlyArray<{ id?: string; title: string; aliases?: string[] }>,
): string[] {
  const needle = normalizeRoadmapSearchText(rawQuery);
  if (!needle) return [];
  const phraseNeedle = normalizeRoadmapSearchPhrase(rawQuery);

  const matchesSingleRoadmapIdentity = roadmaps.some((roadmap) =>
    roadmapIdentityPhrases(roadmap).some((phrase) =>
      phrase.includes(needle) || (phraseNeedle.length >= 2 && phrase.includes(phraseNeedle))));
  if (matchesSingleRoadmapIdentity) return [needle];

  const matchesSingleItemIdentity = (items ?? []).some((item) =>
    [item.id ?? '', item.title, ...(item.aliases ?? [])].filter(Boolean).some((value) =>
      normalizeRoadmapSearchText(value).includes(needle)
      || (phraseNeedle.length >= 2 && normalizeRoadmapSearchPhrase(value).includes(phraseNeedle))));
  if (matchesSingleItemIdentity) return [needle];

  const knownPhrases = new Set<string>();
  for (const roadmap of roadmaps) {
    for (const phrase of roadmapIdentityPhrases(roadmap)) {
      const norm = normalizeRoadmapSearchPhrase(phrase);
      if (norm.length >= 2) knownPhrases.add(norm);
    }
  }
  for (const item of items ?? []) {
    for (const raw of [item.id ?? '', item.title, ...(item.aliases ?? [])].filter(Boolean)) {
      const norm = normalizeRoadmapSearchPhrase(raw);
      if (norm.length >= 2) knownPhrases.add(norm);
    }
  }

  const segmentKnownPhrases = (clause: string): string[] | undefined => {
    const tokens = normalizeRoadmapSearchPhrase(clause).split(' ').filter(Boolean);
    if (tokens.length < 2) return undefined;
    const memo = new Map<number, string[] | null>();
    const solve = (index: number): string[] | null => {
      if (index >= tokens.length) return [];
      if (memo.has(index)) return memo.get(index)!;
      for (let end = tokens.length; end > index; end -= 1) {
        const candidate = tokens.slice(index, end).join(' ');
        if (candidate.length < 2 || !knownPhrases.has(candidate)) continue;
        const rest = solve(end);
        if (rest !== null) {
          const result = [candidate, ...rest];
          memo.set(index, result);
          return result;
        }
      }
      if (ROADMAP_SEARCH_CONNECTOR_TOKENS.has(tokens[index]!)) {
        const skipped = solve(index + 1);
        if (skipped !== null) {
          memo.set(index, skipped);
          return skipped;
        }
      }
      memo.set(index, null);
      return null;
    };
    const covered = solve(0);
    if (!covered) return undefined;
    const unique = [...new Set(covered)];
    return unique.length >= 2 ? unique : undefined;
  };

  const wholeCovered = segmentKnownPhrases(rawQuery);
  if (wholeCovered) return wholeCovered;

  const rawClauses = rawQuery
    .split(/(?:\s*[,;|/&+]\s*|\s+\b(?:và|va|and|vs|versus|hoặc|hoac|or|với|voi|cùng|cung)\b\s+)/iu)
    .map((part) => part.trim())
    .filter(Boolean);
  if (rawClauses.length >= 2) {
    const expanded = rawClauses.flatMap((clause) => {
      const sub = segmentKnownPhrases(clause);
      if (sub) return sub;
      const norm = normalizeRoadmapSearchText(clause);
      return norm.length >= 2 ? [norm] : [];
    });
    const unique = [...new Set(expanded)];
    if (unique.length >= 2) return unique;
  }

  return [needle];
}



export interface RoadmapOutcome {
  id: string;
  description: string;
}

export interface RoadmapCoreIdea {
  id: string;
  title: string;
  explanation: string;
  sourceIds: string[];
  outcomeIds: string[];
}

export interface RoadmapExample {
  title: string;
  explanation: string;
  code?: string;
  language?: string;
  expectedResult?: string;
}

export interface RoadmapReviewQuestion {
  id: string;
  prompt: string;
  answer: string;
  explanation: string;
  coreIdeaIds: string[];
  options?: string[];
  correctOption?: number;
}

export interface RoadmapPractice {
  id: string;
  title: string;
  instructions: string;
  sourceIds: string[];
}

export interface RoadmapLearningReference {
  sourceId: string;
  supports: string;
  coreIdeaIds: string[];
}

export interface RoadmapItemContent {
  granularityRationale?: string;
  reviewQuestionRationale?: string;
  scope: string;
  inScope: string[];
  outOfScope: string[];
  outcomes: RoadmapOutcome[];
  coreIdeas: RoadmapCoreIdea[];
  sourceIds: string[];
  examples?: RoadmapExample[];
  reviewQuestions?: RoadmapReviewQuestion[];
  practice?: RoadmapPractice[];
  learningReferences?: RoadmapLearningReference[];
}


export interface RoadmapItemProvenance {
  derivation: 'BOOTSTRAP_PARAPHRASE' | 'NEXEDU_AUTHORED';
  topic: string;
  sourceIds: string[];
  accessedAt: string;
  sourceRevision: string;
  editorId: string;
}

export interface RoadmapItem {
  id: string;
  aliases?: string[];
  tags?: string[];
  title: string;
  summary: string;
  content: RoadmapItemContent;
  provenance: RoadmapItemProvenance;
}

export interface RoadmapSource {
  id: string;
  title: string;
  publisher: string;
  url: string;
  version: string;
  accessedAt: string;
  useBasis: string;
  language: string;
  courseReference?: {
    courseId: string;
    courseVersionId: string;
    creatorId: string;
  };
}

export type RoadmapPremiumResourceSelector =
  | { kind: 'SECTION'; courseVersionId: string; sectionVersionId: string }
  | { kind: 'LESSON'; courseVersionId: string; lessonVersionId: string }
  | { kind: 'RESOURCE'; courseVersionId: string; resourceKey: string };

interface RoadmapResourceBase {
  id: string;
  sourceId: string;
  title: string;
  origin: 'EXTERNAL' | 'PLATFORM' | 'CREATOR';
  kind: 'ARTICLE' | 'VIDEO' | 'TUTORIAL' | 'DOCUMENTATION' | 'COURSE';
  language: string;
  level: string;
  reviewStatus: 'PENDING' | 'REVIEWED' | 'REJECTED';
}

export type RoadmapResource = RoadmapResourceBase & (
  | { access: 'FREE'; origin: 'EXTERNAL' | 'PLATFORM'; premiumSelector?: never; courseSelector?: never; creatorId?: never }
  | { access: 'FREE'; origin: 'CREATOR'; courseSelector: RoadmapPremiumResourceSelector; creatorId: string; premiumSelector?: never }
  | { access: 'PREMIUM'; premiumSelector: RoadmapPremiumResourceSelector; courseSelector?: never; creatorId: string }
);

export interface RoadmapItemResourceMapping {
  itemId: string;
  resourceId: string;
  supports: string;
  outcomeIds: string[];
  status: 'PENDING' | 'REVIEWED' | 'REJECTED';
  additionalValue?: string;
}

export interface RoadmapScope {
  audience: string;
  inScope: string[];
  outOfScope: string[];
  entryAssumptions: string[];
  outcomes: RoadmapScopeOutcome[];
}

export interface RoadmapScopeOutcome {
  id: string;
  description: string;
}

export interface RoadmapGroup {
  id: string;
  title: string;
  order: number;
  parentId?: string;
}

/** Group order is scoped to siblings. Keep each parent's block next to its descendants. */
export function orderedRoadmapGroups(groups: RoadmapGroup[]): RoadmapGroup[] {
  const sorted = [...groups].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const result: RoadmapGroup[] = [];
  function visit(group: RoadmapGroup) {
    if (seen.has(group.id)) return;
    seen.add(group.id); result.push(group);
    sorted.filter(child => child.parentId === group.id).forEach(visit);
  }
  sorted.filter(group => !group.parentId || !groups.some(parent => parent.id === group.parentId)).forEach(visit);
  sorted.forEach(visit);
  return result;
}

export type RoadmapChoiceCandidate =
  | { id: string; kind: 'ITEM'; itemId: string }
  | { id: string; kind: 'BRANCH'; branchId: string };

export interface RoadmapChoiceSet {
  id: string;
  title: string;
  required: boolean;
  candidates: RoadmapChoiceCandidate[];
}

export interface RoadmapCoverageMapping {
  itemId: string;
  outcomeId: string;
  coreIdeaIds: string[];
  resourceIds: string[];
}

export type RoadmapProgressStatus = 'NOT_STARTED' | 'LEARNING' | 'REVIEWED' | 'COMPLETED';
export interface RoadmapAdminState { revision: number; status: 'DRAFT' | 'REVIEW' | 'PUBLISHED'; reviewedBy: string | null; reviewNote: string | null; editedBy: string[]; dataset: RoadmapDataset }
/** Public visibility uses support status; the full canonical seed remains available to owner/Admin. */
function publicCoverageManifest(manifest:RoadmapCoverageManifest,itemIds:Set<string>,mappings:RoadmapItemResourceMapping[]):RoadmapCoverageManifest {
  return {...manifest,requirements:manifest.requirements.map(requirement=>({...requirement,outcomes:requirement.outcomes.map(outcome=>({...outcome,mappings:outcome.mappings.flatMap(mapping=>{
    if(!itemIds.has(mapping.itemId))return [];
    const resourceIds=mapping.resourceIds.filter(id=>mappings.some(resource=>resource.itemId===mapping.itemId&&resource.resourceId===id&&resource.outcomeIds.includes(mapping.outcomeId)));
    return resourceIds.length?[{...mapping,resourceIds}]:[];
  })}))}))};
}
export function publicRoadmapDataset(dataset:RoadmapDataset):RoadmapDataset {
  const visible=dataset.roadmaps.filter(r=>r.status==='PREVIEW'||r.status==='SUPPORTED');
  const roadmapIds=new Set(visible.map(r=>r.id));
  const roadmaps=visible.map(r=>{
    const branches=r.branches.filter(b=>b.status==='PREVIEW'||b.status==='SUPPORTED');
    const branchIds=new Set(branches.map(b=>b.id));
    const placements=r.placements.filter(p=>!p.branchId||branchIds.has(p.branchId));
    const choiceSets=r.choiceSets.flatMap(choice=>{
      const candidates=choice.candidates.filter(candidate=>placements.some(p=>p.choiceMembership?.choiceSetId===choice.id&&p.choiceMembership.candidateId===candidate.id&&(candidate.kind==='ITEM'?p.itemId===candidate.itemId:p.branchId===candidate.branchId)));
      return candidates.length||choice.required?[{...choice,candidates}]:[];
    });
    const candidateIds=new Map(choiceSets.map(choice=>[choice.id,new Set(choice.candidates.map(candidate=>candidate.id))]));
    const retainedPlacements=placements.filter(p=>!p.choiceMembership||candidateIds.get(p.choiceMembership.choiceSetId)?.has(p.choiceMembership.candidateId));
    const retainedPlacementIds=new Set(retainedPlacements.map(p=>p.id));
    const retainedBranchIds=new Set(choiceSets.flatMap(choice=>choice.candidates.flatMap(candidate=>candidate.kind==='BRANCH'?[candidate.branchId]:[])));
    const groupsById=new Map(r.groups.map(group=>[group.id,group]));
    const groupIds=new Set(retainedPlacements.map(p=>p.groupId));
    for(const id of [...groupIds])for(let parentId=groupsById.get(id)?.parentId;parentId&&!groupIds.has(parentId);parentId=groupsById.get(parentId)?.parentId)groupIds.add(parentId);
    const routeItemIds=new Set(retainedPlacements.map(p=>p.itemId));
    const resourceIds=new Set(dataset.resources.map(resource=>resource.id));
    const mappings=dataset.itemResourceMappings.filter(mapping=>routeItemIds.has(mapping.itemId)&&resourceIds.has(mapping.resourceId));
    const coverageManifest=publicCoverageManifest(r.coverageManifest,routeItemIds,mappings);
    return {...r,groups:r.groups.filter(group=>groupIds.has(group.id)),choiceSets,
      placements:retainedPlacements,relations:r.relations.filter(relation=>retainedPlacementIds.has(relation.fromPlacementId)&&retainedPlacementIds.has(relation.toPlacementId)),
      links:r.links.filter(link=>roadmapIds.has(link.targetRoadmapId)),coverageManifest,
      branches:branches.filter(branch=>retainedBranchIds.has(branch.id)).map(branch=>({...branch,coverageManifest:publicCoverageManifest(branch.coverageManifest,routeItemIds,mappings)}))};
  });
  const itemIds=new Set(roadmaps.flatMap(r=>r.placements.map(p=>p.itemId)));
  const items=dataset.items.filter(i=>itemIds.has(i.id));
  const resourceIdSet=new Set(dataset.resources.map(r=>r.id));
  const itemResourceMappings=dataset.itemResourceMappings.filter(m=>itemIds.has(m.itemId)&&resourceIdSet.has(m.resourceId));
  const resourceIds=new Set(itemResourceMappings.map(m=>m.resourceId));
  const resources=dataset.resources.filter(r=>resourceIds.has(r.id));
  const sourceIds=new Set([...items.flatMap(i=>i.provenance.sourceIds),...items.flatMap(i=>i.content.sourceIds),...resources.map(r=>r.sourceId)]);
  return {...dataset,roadmaps,items,itemResourceMappings,resources,sources:dataset.sources.filter(s=>sourceIds.has(s.id))};
}
export interface RoadmapCatalogSnapshot { dataset: RoadmapDataset }
export interface RoadmapDetailView { roadmap: Roadmap; items: RoadmapItem[] }
export interface RoadmapItemView { item: RoadmapItem; sources: RoadmapSource[]; resources: (RoadmapResource & { courseSlug?: string })[]; resourceMappings: RoadmapItemResourceMapping[] }
export interface RoadmapProgressUpdate {
  expectedRevision: number;
  itemId?: string;
  status?: RoadmapProgressStatus;
  cursorItemId?: string | null;
  choices?: Record<string, string>;
  choiceChanges?: Record<string, string | null>;
  placementId?: string;
  skipped?: boolean;
  note?: string;
}
export interface RoadmapProgressSummary {
  requiredTotal: number;
  requiredCompleted: number;
  recommendedTotal: number;
  recommendedCompleted: number;
  optionalTotal: number;
  optionalCompleted: number;
  unresolvedRequiredChoices: string[];
  percent: number | null;
}
export interface RoadmapProgressView { roadmapId: string; revision: number; statuses: Record<string, RoadmapProgressStatus>; cursorItemId: string | null; choices: Record<string,string>; skippedPlacementIds: string[]; notes: Record<string,string>; evidenceType: 'SELF_REPORTED'; affectsMastery: false }
export interface RoadmapResumeEntry {
  roadmapId: string;
  slug: string;
  title: string;
  updatedAt: string;
  cursorItemId: string | null;
  nextItemId: string | null;
  choices: Record<string, string>;
  summary: RoadmapProgressSummary;
}
export interface RoadmapProgressHistory { revision: number; entries: RoadmapResumeEntry[] }

export function roadmapProgressSummary(roadmap: Roadmap, statuses: Record<string, RoadmapProgressStatus>, choices: Record<string, string>): RoadmapProgressSummary {
  const importanceByItem = new Map<string, RoadmapImportance>();
  const priority: Record<RoadmapImportance, number> = { REQUIRED: 3, RECOMMENDED: 2, OPTIONAL: 1 };
  for (const placement of roadmap.placements) {
    if (placement.choiceMembership && choices[placement.choiceMembership.choiceSetId] !== placement.choiceMembership.candidateId) continue;
    const current = importanceByItem.get(placement.itemId);
    if (!current || priority[placement.importance] > priority[current]) importanceByItem.set(placement.itemId, placement.importance);
  }
  const items = (importance: RoadmapImportance) => [...importanceByItem].filter(([, value]) => value === importance).map(([id]) => id);
  const completed = (ids: string[]) => ids.filter(id => statuses[id] === 'COMPLETED').length;
  const unresolvedRequiredChoices = roadmap.choiceSets
    .filter(choice => choice.required && !choice.candidates.some(candidate => candidate.id === choices[choice.id]))
    .map(choice => choice.id);
  const requiredItems = items('REQUIRED');
  const requiredTotal = requiredItems.length;
  const requiredCompleted = completed(requiredItems);
  return {
    requiredTotal, requiredCompleted,
    recommendedTotal: items('RECOMMENDED').length, recommendedCompleted: completed(items('RECOMMENDED')),
    optionalTotal: items('OPTIONAL').length, optionalCompleted: completed(items('OPTIONAL')),
    unresolvedRequiredChoices,
    percent: requiredTotal === 0 || unresolvedRequiredChoices.length > 0 ? null : Math.round(requiredCompleted / requiredTotal * 100),
  };
}

export function emptyRoadmapDataset(): RoadmapDataset { return { id: 'nexedu-roadmaps', roadmaps: [], items: [], sources: [], resources: [], itemResourceMappings: [] }; }
const record = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 50000;
const stableId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{1,119}$/.test(v);
const list = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const https = (v: unknown) => { try { const url = new URL(String(v)); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; } };

/** Input validation shared by seed, editor and the Course owner. No content version adapters. */
export function validateRoadmapDataset(value: unknown): string[] {
  const errors: string[] = [];
  const fail = (message: string) => errors.push(message);
  function identities(rows: any[], path: string): Map<string, any> {
    const found = new Map<string, any>();
    for (const row of rows) { if (!record(row) || !stableId(row.id)) fail(`Invalid identity: ${path}`); else { if(found.has(row.id)) fail(`Duplicate identity: ${path}/${row.id}`); found.set(row.id,row); } }
    return found;
  }
  function cycle(edges: [string,string][], path: string) {
    const active=new Set<string>(),seen=new Set<string>();
    const visit=(id:string):boolean=>{ if(active.has(id)) return true; if(seen.has(id)) return false; active.add(id); for(const [,to] of edges.filter(([from])=>from===id)) if(visit(to)) return true; active.delete(id);seen.add(id);return false; };
    if(edges.some(([id])=>visit(id))) fail(`Cycle: ${path}`);
  }
  try {
    if(!record(value)||!stableId(value.id)||Object.keys(value).some(k=>!['id','items','roadmaps','sources','resources','itemResourceMappings'].includes(k))||!['items','roadmaps','sources','resources','itemResourceMappings'].every(k=>Array.isArray(value[k]))) return ['Invalid roadmap dataset'];
    if(new TextEncoder().encode(JSON.stringify(value)).byteLength>7_500_000||value.items.length>1500||value.roadmaps.length>200) return ['Roadmap dataset exceeds limits'];
    const obsoleteFields=new Set(['schemaVersion','contentRevision','learningRevision','catalogRevision','itemRevisions','learningRevisions','publishedRevision','reviewedRevision','publicationHistory']);
    function rejectObsolete(node:unknown) {if(Array.isArray(node))node.forEach(rejectObsolete);else if(record(node))for(const [key,child] of Object.entries(node)){if(obsoleteFields.has(key))fail(`Obsolete Roadmap field: ${key}`);rejectObsolete(child);}}
    rejectObsolete(value);
    const items=identities(value.items,'items'),sources=identities(value.sources,'sources'),resources=identities(value.resources,'resources'),roadmaps=identities(value.roadmaps,'roadmaps');
    for(const s of sources.values()) {
      const validRef = s.courseReference ? (record(s.courseReference) && text(s.courseReference.courseId) && text(s.courseReference.courseVersionId) && text(s.courseReference.creatorId)) : true;
      const validUrl = s.courseReference ? (typeof s.url === 'string' && /^\/courses\/[a-z0-9-]+$/.test(s.url)) : https(s.url);
      if(!['title','publisher','version','accessedAt','useBasis','language'].every(k=>text(s[k]))||!validRef||!validUrl||!/^\d{4}-\d{2}-\d{2}$/.test(s.accessedAt)) fail(`Invalid source: ${s.id}`);
    }
    for(const r of resources.values()) {
      if(!sources.has(r.sourceId)||!['title','language','level'].every(k=>text(r[k]))||!['EXTERNAL','PLATFORM','CREATOR'].includes(r.origin)||!['ARTICLE','VIDEO','TUTORIAL','DOCUMENTATION','COURSE'].includes(r.kind)||!['PENDING','REVIEWED','REJECTED'].includes(r.reviewStatus)||!['FREE','PREMIUM'].includes(r.access)) fail(`Invalid resource: ${r.id}`);
      if(r.access==='PREMIUM'&&(!text(r.creatorId)||!record(r.premiumSelector)||r.courseSelector!==undefined||!text(r.premiumSelector.courseVersionId)||!['SECTION','LESSON','RESOURCE'].includes(r.premiumSelector.kind)||r.premiumSelector.kind==='SECTION'&&!text(r.premiumSelector.sectionVersionId)||r.premiumSelector.kind==='LESSON'&&!text(r.premiumSelector.lessonVersionId)||r.premiumSelector.kind==='RESOURCE'&&!text(r.premiumSelector.resourceKey))) fail(`Invalid premium selector: ${r.id}`);
      if(r.access==='FREE'&&r.origin==='CREATOR'&&(!text(r.creatorId)||!record(r.courseSelector)||r.premiumSelector!==undefined||!text(r.courseSelector.courseVersionId)||!['SECTION','LESSON','RESOURCE'].includes(r.courseSelector.kind)||r.courseSelector.kind==='SECTION'&&!text(r.courseSelector.sectionVersionId)||r.courseSelector.kind==='LESSON'&&!text(r.courseSelector.lessonVersionId)||r.courseSelector.kind==='RESOURCE'&&!text(r.courseSelector.resourceKey))) fail(`Invalid free creator selector: ${r.id}`);
      if(r.access==='FREE'&&r.origin!=='CREATOR'&&(r.creatorId!==undefined||r.courseSelector!==undefined||r.premiumSelector!==undefined)) fail(`Invalid external free selector: ${r.id}`);
    }
    for(const item of items.values()) {
      if(Object.keys(item).some(k=>!['id','aliases','tags','title','summary','content','provenance'].includes(k))||!text(item.title)||!text(item.summary)) fail(`Invalid item: ${item.id}`);
      const c=item.content,p=item.provenance;
      if(record(c)&&c.granularityRationale!==undefined&&!text(c.granularityRationale))fail(`Invalid granularity rationale: ${item.id}`);
      if(record(c)&&c.reviewQuestionRationale!==undefined&&!text(c.reviewQuestionRationale))fail(`Invalid question rationale: ${item.id}`);
      if(!record(c)||!text(c.scope)||!list(c.inScope)||!c.inScope.length||!list(c.outOfScope)||!list(c.sourceIds)||!c.sourceIds.length||!Array.isArray(c.outcomes)||!c.outcomes.length||!Array.isArray(c.coreIdeas)||!c.coreIdeas.length) { fail(`Invalid core: ${item.id}`);continue; }
      const outcomes=identities(c.outcomes,`${item.id}/outcomes`),ideas=identities(c.coreIdeas,`${item.id}/ideas`);
      for(const o of outcomes.values()) if(!text(o.description)) fail(`Invalid outcome: ${o.id}`);
      for(const idea of ideas.values()) if(!text(idea.title)||!text(idea.explanation)||!list(idea.sourceIds)||!idea.sourceIds.length||idea.sourceIds.some((id:string)=>!sources.has(id)||!c.sourceIds.includes(id))||!list(idea.outcomeIds)||!idea.outcomeIds.length||idea.outcomeIds.some((id:string)=>!outcomes.has(id))) fail(`Invalid idea attribution: ${item.id}/${idea.id}`);
      if(c.sourceIds.some((id:string)=>!sources.has(id))) fail(`Unknown item source: ${item.id}`);
      for(const o of outcomes.values()) if(![...ideas.values()].some(i=>i.outcomeIds?.includes(o.id))) fail(`Outcome has no teaching idea: ${item.id}/${o.id}`);
      if(!record(p)||!['NEXEDU_AUTHORED','BOOTSTRAP_PARAPHRASE'].includes(p.derivation)||!['topic','accessedAt','sourceRevision','editorId'].every(k=>text(p[k]))||!list(p.sourceIds)||p.sourceIds.some((id:string)=>!sources.has(id))||c.sourceIds.some((id:string)=>!p.sourceIds.includes(id))||c.sourceIds.some((id:string)=>p.accessedAt<sources.get(id)?.accessedAt)) fail(`Invalid provenance: ${item.id}`);
      if(c.examples!==undefined&&(!Array.isArray(c.examples)||c.examples.some((e:any)=>!record(e)||!text(e.title)||!text(e.explanation)))) fail(`Invalid examples: ${item.id}`);
      if(c.reviewQuestions!==undefined) {
        if(!Array.isArray(c.reviewQuestions)) fail(`Invalid questions: ${item.id}`);
        else {
          identities(c.reviewQuestions,`${item.id}/questions`);
          if(c.reviewQuestions.some((q:any)=>!record(q)||!text(q.prompt)||!text(q.answer)||!text(q.explanation)||!list(q.coreIdeaIds)||!q.coreIdeaIds.length||q.coreIdeaIds.some((id:string)=>!ideas.has(id))||(q.options===undefined?q.correctOption!==undefined:!list(q.options)||q.options.length<2||new Set(q.options).size!==q.options.length||!Number.isSafeInteger(q.correctOption)||q.correctOption<0||q.correctOption>=q.options.length))) fail(`Invalid questions: ${item.id}`);
        }
      }
      if(c.learningReferences!==undefined&&(!Array.isArray(c.learningReferences)||c.learningReferences.some((r:any)=>!record(r)||!sources.has(r.sourceId)||!c.sourceIds.includes(r.sourceId)||!text(r.supports)||!list(r.coreIdeaIds)||!r.coreIdeaIds.length||r.coreIdeaIds.some((id:string)=>!ideas.has(id)||!ideas.get(id).sourceIds.includes(r.sourceId))))) fail(`Invalid learning references: ${item.id}`);
      if(c.practice!==undefined&&(!Array.isArray(c.practice)||c.practice.some((p:any)=>!record(p)||!stableId(p.id)||!text(p.title)||!text(p.instructions)||!list(p.sourceIds)||p.sourceIds.some((id:string)=>!sources.has(id))))) fail(`Invalid practice: ${item.id}`);
    }
    const mappingKeys=new Set<string>();
    for(const m of value.itemResourceMappings) {
      const item=items.get(m?.itemId),key=`${m?.itemId}/${m?.resourceId}`;
      if(mappingKeys.has(key)) fail(`Duplicate resource mapping: ${key}`);mappingKeys.add(key);
      if(!record(m)||!item||!resources.has(m.resourceId)||!text(m.supports)||!list(m.outcomeIds)||!m.outcomeIds.length||m.outcomeIds.some((id:string)=>!item.content.outcomes.some((o:any)=>o.id===id))||!['PENDING','REVIEWED','REJECTED'].includes(m.status)) fail(`Invalid resource mapping: ${key}`);
      if(m.additionalValue!==undefined&&(typeof m.additionalValue!=='string'||m.additionalValue.length>2000)) fail(`Invalid additionalValue: ${key}`);
    }
    function scope(s:any,path:string) { if(!record(s)||!text(s.audience)||!list(s.inScope)||!list(s.outOfScope)||!list(s.entryAssumptions)||!Array.isArray(s.outcomes)) fail(`Invalid scope: ${path}`); else {identities(s.outcomes,`${path}/scope`);if(s.outcomes.some((o:any)=>!text(o.description))) fail(`Invalid scope outcome: ${path}`);} }
    function coverage(manifest:any,s:any,placements:any[],path:string,supported:boolean,routeManifests:any[]=[manifest]) {
      if(!record(manifest)||!Array.isArray(manifest.requirements)||!Array.isArray(manifest.benchmarks)) {fail(`Invalid coverage: ${path}`);return;}
      identities(manifest.requirements,`${path}/requirements`);
      for(const req of manifest.requirements) {
        if(!text(req.topic)||!['REQUIRED','RECOMMENDED','OPTIONAL'].includes(req.importance)||!['ACCEPTED','PARTIAL','MISSING','OUT_OF_SCOPE'].includes(req.status)||!Array.isArray(req.outcomes)||!req.outcomes.length) {fail(`Invalid requirement: ${path}`);continue;}
        identities(req.outcomes,`${path}/${req.id}/outcomes`);
        for(const outcome of req.outcomes) {
          if(!text(outcome.description)||!list(outcome.scopeOutcomeIds)||!outcome.scopeOutcomeIds.length||outcome.scopeOutcomeIds.some((id:string)=>!s.outcomes.some((o:any)=>o.id===id))||!['ACCEPTED','PARTIAL','MISSING','OUT_OF_SCOPE'].includes(outcome.status)||!Array.isArray(outcome.mappings)) {fail(`Invalid coverage outcome: ${path}`);continue;}
          if(outcome.status==='ACCEPTED'&&!outcome.mappings.length) fail(`Accepted outcome without mapping: ${path}/${outcome.id}`);
          for(const m of outcome.mappings) {
            const item=items.get(m.itemId);
            if(!item||!placements.some(p=>p.itemId===m.itemId)||!item.content.outcomes.some((o:any)=>o.id===m.outcomeId)||!list(m.coreIdeaIds)||!m.coreIdeaIds.length||!list(m.resourceIds)||!m.resourceIds.length) {fail(`Invalid coverage mapping: ${path}/${outcome.id}`);continue;}
            for(const id of m.coreIdeaIds) if(!item.content.coreIdeas.some((i:any)=>i.id===id&&i.outcomeIds.includes(m.outcomeId))) fail(`Unrelated coverage idea: ${path}/${id}`);
            for(const id of m.resourceIds) {
              const r=resources.get(id),rm=(value as RoadmapDataset).itemResourceMappings.find((r:any)=>r.itemId===m.itemId&&r.resourceId===id&&r.outcomeIds.includes(m.outcomeId));
              if(!r||r.access!=='FREE'||!rm||!item.content.coreIdeas.some((i:any)=>m.coreIdeaIds.includes(i.id)&&i.sourceIds.includes(r.sourceId))||outcome.status==='ACCEPTED'&&(r.reviewStatus!=='REVIEWED'||rm.status!=='REVIEWED')) fail(`Unrelated or unreviewed coverage resource: ${path}/${id}`);
            }
          }
          if(req.status==='ACCEPTED'&&outcome.status!=='ACCEPTED'&&outcome.status!=='OUT_OF_SCOPE') fail(`Inconsistent accepted requirement: ${path}/${req.id}`);
        }
        if(supported&&req.importance!=='OPTIONAL'&&req.status!=='ACCEPTED'&&req.status!=='OUT_OF_SCOPE') fail(`Supported scope has coverage gap: ${path}/${req.id}`);
      }
      if(supported&&(!manifest.requirements.length||s.outcomes.some((o:any)=>!manifest.requirements.some((r:any)=>r.outcomes.some((v:any)=>v.scopeOutcomeIds.includes(o.id)&&v.status==='ACCEPTED'))))) fail(`Uncovered supported scope: ${path}`);
      for(const b of manifest.benchmarks) if(!https(b.url)||!['title','publisher','version','accessedAt','useBasis'].every(k=>text(b[k]))) fail(`Invalid benchmark: ${path}`);
      if(supported)for(const placement of placements.filter(p=>p.importance!=='OPTIONAL'||p.choiceMembership)){
        const item=items.get(placement.itemId);if(!item)continue;
        for(const outcome of item.content.outcomes){
          const covered=routeManifests.some(manifest=>manifest.requirements.some((r:any)=>r.outcomes.some((o:any)=>o.status==='ACCEPTED'&&o.mappings.some((m:any)=>m.itemId===item.id&&m.outcomeId===outcome.id))));
          const free=(value as RoadmapDataset).itemResourceMappings.some(m=>m.itemId===item.id&&m.status==='REVIEWED'&&m.outcomeIds.includes(outcome.id)&&resources.get(m.resourceId)?.access==='FREE'&&resources.get(m.resourceId)?.reviewStatus==='REVIEWED');
          if(!covered||!free)fail(`Supported route has unready Item outcome: ${path}/${item.id}/${outcome.id}`);
        }
      }
    }
    if(new Set([...roadmaps.values()].map(r=>r.slug)).size!==roadmaps.size) fail('Duplicate roadmap slug');
    for(const r of roadmaps.values()) {
      if(!text(r.title)||!text(r.description)||!stableId(r.slug)||!['ROLE_BASED','SKILL_BASED'].includes(r.kind)||!['DRAFT','PREVIEW','SUPPORTED','RETIRED'].includes(r.status)) fail(`Invalid roadmap: ${r.id}`);
      scope(r.scope,r.id);
      const groups=identities(r.groups,`${r.id}/groups`),placements=identities(r.placements,`${r.id}/placements`),branches=identities(r.branches,`${r.id}/branches`),choices=identities(r.choiceSets,`${r.id}/choices`);
      if(new Set(r.placements.map((p:any)=>p.itemId)).size!==r.placements.length)fail(`Duplicate item placement: ${r.id}`);
      for(const g of groups.values()) if(!text(g.title)||!Number.isSafeInteger(g.order)||g.order<0||g.parentId&&!groups.has(g.parentId)) fail(`Invalid group: ${r.id}/${g.id}`);
      cycle([...groups.values()].filter(g=>g.parentId).map(g=>[g.parentId,g.id]),`${r.id}/groups`);
      for(const choice of choices.values()) {if(!text(choice.title)||typeof choice.required!=='boolean'||!Array.isArray(choice.candidates)||!choice.candidates.length&&!(r.status==='PREVIEW'&&choice.required)) fail(`Invalid choice: ${r.id}/${choice.id}`);else {identities(choice.candidates,`${r.id}/${choice.id}`);for(const c of choice.candidates) if(c.kind==='ITEM'?!items.has(c.itemId):c.kind!=='BRANCH'||!branches.has(c.branchId)||branches.get(c.branchId).choiceSetId!==choice.id) fail(`Invalid choice candidate: ${r.id}/${c.id}`);} }
      for(const p of placements.values()) {if(!items.has(p.itemId)||!groups.has(p.groupId)||!Number.isSafeInteger(p.order)||p.order<0||!text(p.context)||!['REQUIRED','RECOMMENDED','OPTIONAL'].includes(p.importance)||p.branchId&&!branches.has(p.branchId)) fail(`Invalid placement: ${r.id}/${p.id}`);if(p.choiceMembership){const choice=choices.get(p.choiceMembership.choiceSetId),c=choice?.candidates?.find((c:any)=>c.id===p.choiceMembership.candidateId);if(!c||(c.kind==='ITEM'?c.itemId!==p.itemId:c.branchId!==p.branchId)) fail(`Invalid choice membership: ${r.id}/${p.id}`);}if(p.branchId&&(!p.choiceMembership||branches.get(p.branchId)?.choiceSetId!==p.choiceMembership.choiceSetId))fail(`Branch placement without choice: ${r.id}/${p.id}`);}
      for(const choice of choices.values())for(const candidate of choice.candidates??[])if(!r.placements.some((p:any)=>p.choiceMembership?.choiceSetId===choice.id&&p.choiceMembership?.candidateId===candidate.id))fail(`Choice candidate has no route: ${r.id}/${candidate.id}`);
      if(r.status==='SUPPORTED')for(const choice of choices.values())for(const candidate of choice.candidates??[])if(candidate.kind==='BRANCH'&&branches.get(candidate.branchId)?.status!=='SUPPORTED')fail(`Supported roadmap offers unsupported branch: ${r.id}/${candidate.branchId}`);
      identities(r.relations,`${r.id}/relations`);
      for(const e of r.relations){const a=placements.get(e.fromPlacementId),b=placements.get(e.toPlacementId);if(!a||!b||a.id===b.id||!text(e.reason)||!['PREREQUISITE','RECOMMENDED_BEFORE'].includes(e.type))fail(`Invalid relation: ${r.id}/${e.id}`);else{if(a.order>=b.order)fail(`Relation conflicts with order: ${r.id}/${e.id}`);if(e.type==='PREREQUISITE'&&(a.branchId&&a.branchId!==b.branchId||a.choiceMembership&&(a.choiceMembership.choiceSetId!==b.choiceMembership?.choiceSetId||a.choiceMembership.candidateId!==b.choiceMembership?.candidateId)))fail(`Prerequisite outside route: ${r.id}/${e.id}`);}}
      cycle(r.relations.map((e:any)=>[e.fromPlacementId,e.toPlacementId]),`${r.id}/relations`);
      coverage(r.coverageManifest,r.scope,r.placements,r.id,r.status==='SUPPORTED',[r.coverageManifest,...r.branches.map((b:any)=>b.coverageManifest)]);
      for(const b of branches.values()){scope(b.scope,b.id);if(!['DRAFT','PREVIEW','SUPPORTED','RETIRED'].includes(b.status)||!text(b.title))fail(`Invalid branch: ${b.id}`);if(!choices.has(b.choiceSetId)||!choices.get(b.choiceSetId).candidates.some((c:any)=>c.kind==='BRANCH'&&c.branchId===b.id))fail(`Branch not offered by choice: ${b.id}`);coverage(b.coverageManifest,b.scope,r.placements.filter((p:any)=>!p.branchId||p.branchId===b.id),b.id,b.status==='SUPPORTED',[r.coverageManifest,b.coverageManifest]);}
      identities(r.links,`${r.id}/links`);for(const link of r.links)if(!roadmaps.has(link.targetRoadmapId)||link.targetRoadmapId===r.id||!text(link.reason))fail(`Invalid roadmap link: ${r.id}`);
    }
  } catch { fail('Malformed nested roadmap dataset'); }
  return errors;
}
export function roadmapNextItem(roadmap: Roadmap, statuses: Record<string,RoadmapProgressStatus>, choices: Record<string,string>, cursorItemId?: string|null, skippedPlacementIds: string[] = []): string|null {
  const placements = [...roadmap.placements].sort((a,b)=>a.order-b.order);
  const skipped = new Set(skippedPlacementIds);
  const eligible = (p: RoadmapPlacement) => !skipped.has(p.id) && statuses[p.itemId] !== 'COMPLETED' && (!p.choiceMembership || choices[p.choiceMembership.choiceSetId] === p.choiceMembership.candidateId);
  return placements.find(p=>p.itemId===cursorItemId && eligible(p))?.itemId ?? placements.find(eligible)?.itemId ?? null;
}

export interface RoadmapCoverageOutcome {
  id: string;
  description: string;
  scopeOutcomeIds: string[];
  status: RoadmapCoverageStatus;
  mappings: RoadmapCoverageMapping[];
}

export interface RoadmapCoverageRequirement {
  id: string;
  topic: string;
  importance: RoadmapImportance;
  status: RoadmapCoverageStatus;
  outcomes: RoadmapCoverageOutcome[];
}

export type RoadmapBenchmarkCategory = 'ROADMAP_SH' | 'CURRICULUM' | 'OFFICIAL';

export interface RoadmapBenchmark {
  category: RoadmapBenchmarkCategory;
  title: string;
  publisher: string;
  url: string;
  version: string;
  accessedAt: string;
  useBasis: string;
}


export interface RoadmapCoverageManifest {
  requirements: RoadmapCoverageRequirement[];
  benchmarks: RoadmapBenchmark[];
}

export interface RoadmapBranch {
  id: string;
  title: string;
  choiceSetId: string;
  status: RoadmapSupportStatus;
  scope: RoadmapScope;
  coverageManifest: RoadmapCoverageManifest;
}

export interface RoadmapPlacement {
  id: string;
  itemId: string;
  groupId: string;
  order: number;
  importance: RoadmapImportance;
  context: string;
  branchId?: string;
  choiceMembership?: { choiceSetId: string; candidateId: string };
}

export interface RoadmapOrderingRelation {
  id: string;
  type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE';
  fromPlacementId: string;
  toPlacementId: string;
  reason: string;
}

export interface RoadmapLink {
  id: string;
  targetRoadmapId: string;
  kind: 'FURTHER_LEARNING';
  reason: string;
}

export interface Roadmap {
  id: string;
  slug: string;
  kind: RoadmapKind;
  title: string;
  description: string;
  status: RoadmapSupportStatus;
  scope: RoadmapScope;
  groups: RoadmapGroup[];
  choiceSets: RoadmapChoiceSet[];
  branches: RoadmapBranch[];
  placements: RoadmapPlacement[];
  relations: RoadmapOrderingRelation[];
  links: RoadmapLink[];
  coverageManifest: RoadmapCoverageManifest;
}

export interface RoadmapDataset {
  id: string;
  items: RoadmapItem[];
  roadmaps: Roadmap[];
  sources: RoadmapSource[];
  resources: RoadmapResource[];
  itemResourceMappings: RoadmapItemResourceMapping[];
}
