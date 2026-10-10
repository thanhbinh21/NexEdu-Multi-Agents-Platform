import type { KnowledgeSource, KnowledgeUnitContent } from './knowledge-foundation.js';
import type { KnowledgeResourceSource, PublicKnowledgeResourceMapping } from './knowledge-resource-mapping.js';

export type RoadmapKind = 'ROLE_BASED' | 'SKILL_BASED';
export type RoadmapProgressStatus = 'NOT_STARTED' | 'LEARNING' | 'REVIEWED' | 'COMPLETED';
export interface RoadmapItem { id: string; title: string; summary: string; content: KnowledgeUnitContent; resourceIds: string[]; legacyNodeId?: string }
export type RoadmapResource =
  | { id: string; tier: 'FREE'; sourceId: string; supports: string }
  | { id: string; tier: 'PREMIUM'; title: string; supports: string; creatorId: string; source: KnowledgeResourceSource };
export interface RoadmapPlacement { itemId: string; groupId: string; order: number; importance: 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL'; context: string; alternativeGroup?: string; branchId?: string }
export interface RoadmapDocument {
  id: string; slug: string; kind: RoadmapKind; title: string; description: string;
  groups: Array<{ id: string; title: string; order: number; parentId?: string }>;
  alternatives: Array<{ id: string; title: string; required: boolean }>;
  branches: Array<{ id: string; title: string; alternativeGroup?: string }>;
  placements: RoadmapPlacement[];
  relations: Array<{ id: string; type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE' | 'BRANCH'; fromItemId: string; toItemId: string; reason: string; branchId?: string }>;
  benchmarkUrls?: string[];
  provenance?: Array<{ sourceUrl: string; sourceSlug: string; retrievedAt: string; observedRevision: string; rationale: string }>;
}
export interface RoadmapDataset { schemaVersion: 1; id: string; items: RoadmapItem[]; roadmaps: RoadmapDocument[]; sources: KnowledgeSource[]; resources: RoadmapResource[] }
export interface RoadmapCatalogSnapshot { catalogRevision: number; dataset: RoadmapDataset }
export interface RoadmapDetailView { catalogRevision: number; roadmap: RoadmapDocument; items: RoadmapItem[] }
export interface RoadmapAdminState { revision: number; publishedRevision: number | null; reviewedRevision: number | null; reviewedBy: string | null; editedBy: string[]; dataset: RoadmapDataset; reviewNote?: string | null; publicationHistory?: Array<{ catalogRevision: number; contentHash: string; publishedBy: string; publishedAt: string; editorialAudit: { reviewedBy?: string; reviewNote?: string; editedBy?: string[] } }> }
export interface RoadmapItemView { catalogRevision: number; item: RoadmapItem; sources: KnowledgeSource[]; resources: RoadmapResource[]; creatorResources: PublicKnowledgeResourceMapping[]; creatorResourcesUnavailable?: boolean }
export interface RoadmapProgressView { catalogRevision: number; roadmapId: string; revision: number; statuses: Record<string, RoadmapProgressStatus>; cursorItemId: string | null; choices: Record<string, string>; evidenceType: 'SELF_REPORTED'; affectsMastery: false }

const isRecord = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{1,119}$/.test(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => text(x));
const safeUrl = (v: unknown) => { try { const u = new URL(String(v)); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
function cycles(edges: Array<[string, string]>): boolean {
  const adjacency = new Map<string, string[]>(); edges.forEach(([a, b]) => adjacency.set(a, [...(adjacency.get(a) ?? []), b]));
  const active = new Set<string>(), seen = new Set<string>();
  const visit = (a: string): boolean => { if (active.has(a)) return true; if (seen.has(a)) return false; active.add(a); for (const b of adjacency.get(a) ?? []) if (visit(b)) return true; active.delete(a); seen.add(a); return false; };
  return [...adjacency.keys()].some(visit);
}

/** Validates a complete bounded catalog before any draft/publication mutation. */
export function validateRoadmapDataset(value: unknown): string[] {
  try { return validateDataset(value); } catch { return ['Malformed nested roadmap dataset']; }
}
function validateDataset(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value) || value.schemaVersion !== 1 || !id(value.id)
    || !['items', 'roadmaps', 'sources', 'resources'].every(k => Array.isArray(value[k]))) return ['Invalid roadmap dataset'];
  if (JSON.stringify(value).length > 8_000_000 || value.items.length > 1000 || value.roadmaps.length > 200 || value.resources.length > 5000 || value.sources.length > 5000) return ['Roadmap dataset exceeds supported limits'];
  const identity = (rows: any[], name: string) => { const ids = new Set<string>(); for (const row of rows) { if (!isRecord(row) || !id(row.id)) errors.push(`Invalid ${name} identity`); else if (ids.has(row.id)) errors.push(`Duplicate ${name} ${row.id}`); else ids.add(row.id); } return ids; };
  const itemIds = identity(value.items, 'item'), resourceIds = identity(value.resources, 'resource'), sourceIds = identity(value.sources, 'source'); identity(value.roadmaps, 'roadmap');
  for (const source of value.sources) {
    if (!isRecord(source) || !['title', 'organization', 'version', 'accessedAt', 'useBasis'].every(k => text(source[k])) || !safeUrl(source.url)) errors.push('Invalid source metadata or unsafe URL');
  }
  for (const resource of value.resources) {
    if (!isRecord(resource) || !text(resource.supports)) { errors.push('Invalid resource'); continue; }
    if (resource.tier === 'FREE') { if (!sourceIds.has(resource.sourceId)) errors.push(`Unknown resource source ${resource.id}`); }
    else if (resource.tier === 'PREMIUM') {
      const s = resource.source;
      if (!text(resource.title, 240) || !text(resource.creatorId, 240) || !isRecord(s) || !text(s.courseVersionId, 240)
        || !['COURSE', 'SECTION', 'LESSON', 'RESOURCE'].includes(s.kind)
        || s.kind === 'SECTION' && !text(s.sectionVersionId, 240)
        || s.kind === 'LESSON' && !text(s.lessonVersionId, 240)
        || s.kind === 'RESOURCE' && !text(s.resourceKey, 240)) errors.push(`Invalid premium source ${resource.id}`);
    } else errors.push('Invalid resource tier');
  }
  for (const item of value.items) {
    if (!isRecord(item) || !text(item.title, 180) || !text(item.summary) || !strings(item.resourceIds)) { errors.push('Invalid item'); continue; }
    if (item.legacyNodeId !== undefined && !id(item.legacyNodeId)) errors.push(`Invalid legacy bridge ${item.id}`);
    for (const r of item.resourceIds) if (!resourceIds.has(r)) errors.push(`Unknown resource ${r} on ${item.id}`);
    const c = item.content;
    if (!isRecord(c) || !text(c.scope) || !['inScope', 'outOfScope', 'outcomes', 'sourceIds'].every(k => strings(c[k])) || !c.inScope.length || !c.outcomes.length || !Array.isArray(c.coreIdeas) || !c.coreIdeas.length || !Array.isArray(c.reviewQuestions)) { errors.push(`Invalid core content ${item.id}`); continue; }
    const ideaIds = identity(c.coreIdeas, `idea on ${item.id}`);
    if (!c.sourceIds.length) errors.push(`Item needs citation attribution ${item.id}`);
    identity(c.reviewQuestions, `question on ${item.id}`);
    for (const idea of c.coreIdeas) {
      if (!isRecord(idea) || !text(idea.title, 240) || !text(idea.explanation, 20000) || !strings(idea.sourceIds) || !Array.isArray(idea.examples) || !idea.examples.length
        || !idea.examples.every((e: unknown) => isRecord(e) && text(e.title, 240) && text(e.explanation, 20000) && (e.code === undefined || text(e.code, 50000)))) errors.push(`Invalid teaching idea ${item.id}`);
      else { if (!idea.sourceIds.length) errors.push(`Idea needs citation attribution ${item.id}`); for (const s of idea.sourceIds) if (!sourceIds.has(s)) errors.push(`Unknown idea source ${s}`); }
    }
    for (const q of c.reviewQuestions) {
      if (!isRecord(q) || !['prompt', 'answer', 'explanation'].every(k => text(q[k], 20000)) || !strings(q.coreIdeaIds) || q.coreIdeaIds.some((i: string) => !ideaIds.has(i))
        || q.options !== undefined && (!strings(q.options) || q.options.length < 2 || !Number.isSafeInteger(q.correctOption) || q.correctOption < 0 || q.correctOption >= q.options.length)) errors.push(`Invalid review question ${item.id}`);
    }
    for (const s of c.sourceIds) if (!sourceIds.has(s)) errors.push(`Unknown item source ${s}`);
    const learningSources = new Set<string>(c.sourceIds);
    if (c.learningReferences !== undefined) {
      if (!Array.isArray(c.learningReferences)) errors.push(`Invalid learning references ${item.id}`);
      else for (const ref of c.learningReferences) {
        if (!isRecord(ref) || !sourceIds.has(ref.sourceId) || !text(ref.supports) || !strings(ref.coreIdeaIds) || !ref.coreIdeaIds.length || ref.coreIdeaIds.some((i: string) => !ideaIds.has(i))) errors.push(`Invalid learning reference ${item.id}`);
        else learningSources.add(ref.sourceId);
      }
    }
    if (!item.resourceIds.some((r: string) => value.resources.some((v: any) => v.id === r && v.tier === 'FREE' && learningSources.has(v.sourceId)))) errors.push(`Item needs an attributed free learning resource ${item.id}`);
  }
  const slugs = new Set<string>();
  for (const roadmap of value.roadmaps) {
    if (!isRecord(roadmap) || !id(roadmap.slug) || !['ROLE_BASED', 'SKILL_BASED'].includes(roadmap.kind) || !text(roadmap.title, 180) || !text(roadmap.description)
      || !['groups', 'alternatives', 'branches', 'placements', 'relations'].every(k => Array.isArray(roadmap[k]))) { errors.push('Invalid roadmap'); continue; }
    if (slugs.has(roadmap.slug)) errors.push(`Duplicate roadmap slug ${roadmap.slug}`); slugs.add(roadmap.slug);
    const groups = identity(roadmap.groups, 'group'), alternatives = identity(roadmap.alternatives, 'alternative'), branches = identity(roadmap.branches, 'branch');
    if (!roadmap.placements.length) errors.push(`Empty roadmap ${roadmap.id}`);
    for (const g of roadmap.groups) if (!text(g.title, 240) || !Number.isSafeInteger(g.order) || g.order < 0 || g.parentId !== undefined && !groups.has(g.parentId)) errors.push(`Invalid group ${roadmap.id}`);
    if (cycles(roadmap.groups.filter((g: any) => g.parentId).map((g: any) => [g.parentId, g.id]))) errors.push(`Group cycle ${roadmap.id}`);
    for (const a of roadmap.alternatives) if (!text(a.title, 240) || typeof a.required !== 'boolean') errors.push(`Invalid alternative ${roadmap.id}`);
    for (const b of roadmap.branches) if (!text(b.title, 240) || b.alternativeGroup !== undefined && !alternatives.has(b.alternativeGroup)) errors.push(`Invalid branch ${roadmap.id}`);
    const members = new Set<string>();
    for (const p of roadmap.placements) {
      if (!isRecord(p)) { errors.push('Invalid placement'); continue; }
      if (members.has(p.itemId)) errors.push(`Duplicate placement ${p.itemId}`); members.add(p.itemId);
      if (!itemIds.has(p.itemId) || !groups.has(p.groupId)) errors.push(`Unknown placement target ${p.itemId}`);
      if (!Number.isSafeInteger(p.order) || p.order < 0 || !['REQUIRED', 'RECOMMENDED', 'OPTIONAL'].includes(p.importance) || !text(p.context)) errors.push(`Invalid placement ${p.itemId}`);
      if (p.alternativeGroup !== undefined && !alternatives.has(p.alternativeGroup) || p.branchId !== undefined && !branches.has(p.branchId)) errors.push(`Unknown alternative or branch ${p.itemId}`);
      if (p.branchId && roadmap.branches.find((b: any) => b.id === p.branchId)?.alternativeGroup !== p.alternativeGroup) errors.push(`Branch choice mismatch ${p.itemId}`);
    }
    for (const a of roadmap.alternatives) if (new Set(roadmap.placements.filter((p: any) => p.alternativeGroup === a.id).map((p: any) => p.branchId ?? p.itemId)).size < 2) errors.push(`Alternative needs two distinct choices ${a.id}`);
    for (const b of roadmap.branches) if (!roadmap.placements.some((p: any) => p.branchId === b.id)) errors.push(`Branch needs a placement ${b.id}`);
    identity(roadmap.relations, 'relation');
    for (const r of roadmap.relations) if (!isRecord(r) || !members.has(r.fromItemId) || !members.has(r.toItemId) || r.fromItemId === r.toItemId || !text(r.reason)
      || !['PREREQUISITE', 'RECOMMENDED_BEFORE', 'BRANCH'].includes(r.type) || r.type === 'BRANCH' && (!branches.has(r.branchId) || !roadmap.placements.some((p: any) => p.itemId === r.toItemId && p.branchId === r.branchId))) errors.push(`Invalid relation ${roadmap.id}`);
    for (const r of roadmap.relations.filter((r: any) => r.type === 'PREREQUISITE')) {
      const from = roadmap.placements.find((p: any) => p.itemId === r.fromItemId);
      const to = roadmap.placements.find((p: any) => p.itemId === r.toItemId);
      if (from && to && (from.importance !== 'REQUIRED' && to.importance !== 'OPTIONAL'
        || from.alternativeGroup && (from.alternativeGroup !== to.alternativeGroup || (from.branchId ?? from.itemId) !== (to.branchId ?? to.itemId)))) errors.push(`Contradictory prerequisite ${roadmap.id}: ${r.id}`);
    }
    for (const type of ['PREREQUISITE', 'RECOMMENDED_BEFORE']) if (cycles(roadmap.relations.filter((r: any) => r.type === type).map((r: any) => [r.fromItemId, r.toItemId]))) errors.push(`${type} cycle ${roadmap.id}`);
    if (roadmap.benchmarkUrls !== undefined && (!Array.isArray(roadmap.benchmarkUrls) || !roadmap.benchmarkUrls.every(safeUrl))) errors.push(`Invalid benchmark URL ${roadmap.id}`);
    if (roadmap.provenance !== undefined && (!Array.isArray(roadmap.provenance) || !roadmap.provenance.every((p: unknown) => isRecord(p) && safeUrl(p.sourceUrl) && ['sourceSlug', 'retrievedAt', 'observedRevision', 'rationale'].every(k => text(p[k]))))) errors.push(`Invalid roadmap provenance ${roadmap.id}`);
  }
  return [...new Set(errors)];
}

export function roadmapNextItem(roadmap: RoadmapDocument, statuses: Record<string, RoadmapProgressStatus>, choices: Record<string, string>, cursorItemId?: string | null): string | null {
  const unresolvedOrder = Math.min(...roadmap.alternatives.filter(a => a.required && !choices[a.id]).flatMap(a => roadmap.placements.filter(p => p.alternativeGroup === a.id).map(p => p.order)));
  const eligible = (p: RoadmapPlacement) => statuses[p.itemId] !== 'COMPLETED'
    && p.order < unresolvedOrder
    && (!p.alternativeGroup || choices[p.alternativeGroup] === (p.branchId ?? p.itemId))
    && !roadmap.relations.some(r => r.type === 'PREREQUISITE' && r.toItemId === p.itemId && statuses[r.fromItemId] !== 'COMPLETED');
  const cursor = roadmap.placements.find(p => p.itemId === cursorItemId);
  if (cursor && eligible(cursor)) return cursor.itemId;
  return [...roadmap.placements].sort((a, b) => a.order - b.order || a.itemId.localeCompare(b.itemId)).find(p => p.importance !== 'OPTIONAL' && eligible(p))?.itemId ?? null;
}
