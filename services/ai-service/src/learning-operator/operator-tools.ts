import { randomUUID, createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { buildCareerSkillComposition, searchCareerCatalog, operatorDecisionSchema, ownerPrepareRequestSchema } from '@lms/types';
import { parseOperatorToolCall } from '../agent-core/tools/capability-definitions.js';
import type { AgentPublicRoadmapSnapshot, CareerSkillSelection, OperatorObservation, OwnerPrepareRequest, OwnerRecipe, RoadmapCatalogSnapshot } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';

type ToolCall = Extract<ReturnType<typeof operatorDecisionSchema.parse>, { kind: 'tool' }>;
type Owner = Pick<RemoteOwnerClient, 'prepare'>;
type PublicSources = {
  getPublicRoadmapSnapshot(requestId: string, traceId: string): Promise<AgentPublicRoadmapSnapshot>;
};

export type RemotePreparedSkills = {
  operationId: string;
  proposalRevision: number;
  controlEpoch: number;
  commandId: string;
  recipe: Extract<OwnerRecipe, { mode: 'SKILLS' }>;
  recipeHash: string;
  effectiveHash: string;
  sourceFingerprint: string;
  documentHash: string;
  initStateHash: string;
  projection: { title: string; document: unknown };
  publicSources: { roadmapIds: string[]; itemIds: string[] };
  gaps: { skillId: string; label: string; priority: 'MUST' | 'NICE' | 'UNSPECIFIED'; status: 'FULL_ROADMAP' | 'ITEM_ONLY' | 'UNSUPPORTED' | 'AMBIGUOUS'; itemIds: string[]; reason: string; roadmapId?: string }[];
};

export type PendingOwnerPrepare = { request: OwnerPrepareRequest; requestHash: string; args: Extract<ToolCall, { name: 'preview_skills' }>['args'] };

export interface OperatorToolContext {
  actorId: string;
  taskId: string;
  traceId: string;
  ownerControlEpoch: number;
  nextProposalRevision: number;
  observedRefs: string[];
  observedSkills: Record<string, CareerSkillSelection>;
  observedItems: string[];
  readSkills: string[];
  candidates: Record<string, RemotePreparedSkills>;
  observedSkillItems?: Record<string, string[]>;
  observedSkillSnapshots?: Record<string, string>;
}

const MAX_OBSERVATION_BYTES = 32 * 1024;
const text = (value: unknown, limit: number) => typeof value === 'string' ? value.slice(0, limit) : '';
const unique = (values: string[]) => [...new Set(values)];
const sourceRef = (kind: string, id: string) => `${kind}:${id}`;
const add = (values: string[], value: string) => { if (!values.includes(value)) values.push(value); };
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

export function stableOwnerOperationId(taskId: string, proposalRevision: number): string {
  return stableOwnerId(taskId, proposalRevision, 'operation');
}

export function stableOwnerCommandId(taskId: string, proposalRevision: number): string {
  return stableOwnerId(taskId, proposalRevision, 'command');
}

function stableOwnerId(taskId: string, proposalRevision: number, kind: string): string {
  const digest = createHash('sha256').update(`nexedu.operator.${kind}.v1\0${taskId}\0${proposalRevision}`).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function observation(status: OperatorObservation['status'], data?: unknown, refs: string[] = [], extra: Partial<OperatorObservation> = {}): OperatorObservation {
  const result: OperatorObservation = { status, ...(data === undefined ? {} : { data }), sourceRefs: unique(refs).slice(0, 20), truncated: false, ...extra };
  if (bytes(result) <= MAX_OBSERVATION_BYTES) return result;
  return { ...result, data: { reason: 'Observation exceeds the safe response limit' }, sourceRefs: result.sourceRefs.slice(0, 4), truncated: true };
}

function safeSelectionId(roadmapId: string): string {
  const value = `skill.${roadmapId}`;
  return value.length <= 120 ? value : `skill.${createHash('sha256').update(roadmapId).digest('hex')}`;
}

function publicSkill(snapshot: RoadmapCatalogSnapshot, id: string) {
  return snapshot.dataset.roadmaps.find(roadmap => roadmap.id === id
    && roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
}

function mentionsWholeTitle(query: string, title: string): boolean {
  const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim().replace(/\s+/gu, ' ');
  const phrase = normalize(title);
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !!phrase && new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(normalize(query));
}

function projectSkill(snapshot: RoadmapCatalogSnapshot, roadmap: NonNullable<ReturnType<typeof publicSkill>>, page: number, limit: number) {
  const itemIds = unique(roadmap.placements.map(({ itemId }) => itemId).filter(id => snapshot.dataset.items.some(item => item.id === id)));
  const start = (page - 1) * limit;
  const ids = itemIds.slice(start, start + limit);
  const items = ids.map(id => {
    const item = snapshot.dataset.items.find(row => row.id === id)!;
    return { id: item.id, title: text(item.title, 120), kind: 'ITEM', summary: text(item.summary, 96) };
  });
  return {
    roadmap: { id: roadmap.id, title: text(roadmap.title, 120), kind: roadmap.kind, status: roadmap.status,
      summary: text(roadmap.description, 160), scope: {
        audience: text(roadmap.scope.audience, 96), inScope: roadmap.scope.inScope.slice(0, 4).map(value => text(value, 80)),
        outOfScope: roadmap.scope.outOfScope.slice(0, 4).map(value => text(value, 80)),
      }, itemTotal: itemIds.length, items },
    ids, nextPage: start + limit < itemIds.length ? page + 1 : undefined, truncated: start + limit < itemIds.length,
  };
}

function projectItem(item: RoadmapCatalogSnapshot['dataset']['items'][number]) {
  const sourceIds = unique([...item.content.sourceIds, ...item.provenance.sourceIds]).slice(0, 20);
  return {
    id: item.id, title: text(item.title, 120), kind: 'ITEM', scope: text(item.content.scope, 240),
    inScope: item.content.inScope.slice(0, 4).map(value => text(value, 96)),
    outOfScope: item.content.outOfScope.slice(0, 4).map(value => text(value, 96)),
    outcomes: item.content.outcomes.slice(0, 3).map(value => ({ id: value.id, description: text(value.description, 120) })),
    sourceIds,
  };
}

function skillSnapshotFingerprint(snapshot: RoadmapCatalogSnapshot, roadmap: NonNullable<ReturnType<typeof publicSkill>>): string {
  const ids = unique(roadmap.placements.map(placement => placement.itemId));
  const items = snapshot.dataset.items.filter(item => ids.includes(item.id));
  const sourceIds = unique(items.flatMap(item => [...item.content.sourceIds, ...item.provenance.sourceIds]));
  const sources = snapshot.dataset.sources.filter(source => sourceIds.includes(source.id));
  return createHash('sha256').update(JSON.stringify({ roadmap, items, sources })).digest('hex');
}

function invalidateSkillRead(ctx: OperatorToolContext, snapshot: RoadmapCatalogSnapshot, roadmapIds: string[]) {
  ctx.observedSkillItems ??= {};
  const invalidated = new Set(roadmapIds);
  ctx.readSkills = ctx.readSkills.filter(roadmapId => {
    const roadmap = publicSkill(snapshot, roadmapId);
    const valid = !invalidated.has(roadmapId) && !!roadmap
      && ctx.observedSkillSnapshots?.[roadmapId] === skillSnapshotFingerprint(snapshot, roadmap);
    if (!valid) invalidated.add(roadmapId);
    return valid;
  });
  for (const roadmapId of invalidated) {
    delete ctx.observedSkillItems[roadmapId];
    delete ctx.observedSkillSnapshots?.[roadmapId];
    const selectionId = Object.entries(ctx.observedSkills).find(([, row]) => row.catalogRef?.kind === 'ROADMAP' && row.catalogRef.id === roadmapId)?.[0];
    if (selectionId) delete ctx.observedSkills[selectionId];
  }
  for (const [candidateId, candidate] of Object.entries(ctx.candidates)) {
    if (candidate.publicSources.roadmapIds.some(roadmapId => invalidated.has(roadmapId))) delete ctx.candidates[candidateId];
  }
  const itemIds = new Set(ctx.readSkills.flatMap(roadmapId => ctx.observedSkillItems?.[roadmapId] ?? []));
  const sourceIds = new Set(snapshot.dataset.items.filter(item => itemIds.has(item.id))
    .flatMap(item => [...item.content.sourceIds, ...item.provenance.sourceIds]));
  const roadmapIdsStillObserved = new Set(Object.values(ctx.observedSkills)
    .filter(row => row.catalogRef?.kind === 'ROADMAP').map(row => row.catalogRef!.id));
  ctx.observedItems = ctx.observedItems.filter(id => itemIds.has(id));
  ctx.observedRefs = ctx.observedRefs.filter(ref => {
    if (ref.startsWith('ITEM:')) return itemIds.has(ref.slice(5));
    if (ref.startsWith('SOURCE:')) return sourceIds.has(ref.slice(7));
    if (ref.startsWith('ROADMAP:')) return roadmapIdsStillObserved.has(ref.slice(8));
    return true;
  });
}

@Injectable()
export class OperatorTools {
  constructor(private readonly owner: Owner, private readonly sources: PublicSources) {}

  private async snapshot(ctx: OperatorToolContext): Promise<AgentPublicRoadmapSnapshot> {
    return this.sources.getPublicRoadmapSnapshot(ctx.taskId, ctx.traceId);
  }

  async execute(ctx: OperatorToolContext, rawCall: unknown,
    persistOwnerPrepare?: (pending: PendingOwnerPrepare) => Promise<void>): Promise<OperatorObservation> {
    const call = parseOperatorToolCall(rawCall);
    if (!call) return observation('denied', undefined, [], { reason: 'INVALID_INPUT' });
    if (call.name === 'search_skills') return this.search(ctx, call);
    if (call.name === 'read_skill') return this.readSkill(ctx, call);
    if (call.name === 'read_item') return this.readItem(ctx, call);
    if (!persistOwnerPrepare) return observation('denied', undefined, [], { reason: 'INTEGRITY_FAILURE' });
    return this.preview(ctx, call, persistOwnerPrepare);
  }

  async reconcilePendingPrepare(ctx: OperatorToolContext, rawPending: unknown): Promise<OperatorObservation> {
    const pending = rawPending as Partial<PendingOwnerPrepare> | null;
    const parsed = ownerPrepareRequestSchema.safeParse(pending?.request);
    if (!parsed.success || pending?.requestHash !== serviceBodyHash(parsed.data)) throw new Error('UNKNOWN_OUTCOME');
    const request = parsed.data;
    const call = parseOperatorToolCall({ kind: 'tool', name: 'preview_skills', args: pending.args });
    const roadmapIds = request.recipe.mode === 'SKILLS' ? request.recipe.skills.map(skill => skill.catalogRef?.id) : [];
    if (!call || call.name !== 'preview_skills'
      || request.recipe.mode !== 'SKILLS' || request.taskId !== ctx.taskId
      || request.operationId !== stableOwnerOperationId(ctx.taskId, request.proposalRevision)
      || request.recipe.commandId !== stableOwnerCommandId(ctx.taskId, request.proposalRevision)
      || request.proposalRevision !== ctx.nextProposalRevision || request.expectedControlEpoch !== ctx.ownerControlEpoch
      || call.args.roadmapIds.length !== roadmapIds.length
      || call.args.roadmapIds.some((id, index) => id !== roadmapIds[index])
      || call.args.title !== undefined && call.args.title !== request.recipe.title) throw new Error('UNKNOWN_OUTCOME');

    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPrepared(ctx, request, call.args.roadmapIds, proposal);
  }

  async prepareSkills(ctx: OperatorToolContext, roadmapIds: string[], title?: string): Promise<RemotePreparedSkills> {
    if (!Array.isArray(roadmapIds) || roadmapIds.length < 1 || roadmapIds.length > 3
      || new Set(roadmapIds).size !== roadmapIds.length) throw new Error('INVALID_INPUT');
    const snapshot = await this.snapshot(ctx);
    const skills = roadmapIds.map((id) => {
      const roadmap = publicSkill({ dataset: snapshot.dataset }, id);
      if (!roadmap) throw new Error('OUTSIDE_SCOPE');
      return { id: safeSelectionId(id), label: roadmap.title, priority: 'UNSPECIFIED' as const,
        catalogRef: { kind: 'ROADMAP' as const, id } };
    });
    const composition = await buildCareerSkillComposition(snapshot.dataset, skills);
    const recipe = { commandId: stableOwnerId(ctx.taskId, ctx.nextProposalRevision, 'command'), mode: 'SKILLS' as const,
      title: title ?? `Lá»™ trÃ¬nh ${skills.map((skill) => skill.label).join(' Â· ')}`.slice(0, 200), skills,
      sourceFingerprint: composition.fingerprint };
    const proposal = await this.owner.prepare({ taskId: ctx.taskId, operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision),
      proposalRevision: ctx.nextProposalRevision, expectedControlEpoch: ctx.ownerControlEpoch, recipe }, { traceId: ctx.traceId });
    if (proposal.preview.kind !== 'SKILLS') throw new Error('OWNER_PROPOSAL_INVALID');
    const prepared: RemotePreparedSkills = { operationId: proposal.operationId, proposalRevision: proposal.proposalRevision,
      controlEpoch: proposal.controlEpoch, commandId: proposal.commandId, recipe, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, sourceFingerprint: proposal.sourceFingerprint, documentHash: proposal.documentHash,
      initStateHash: proposal.initStateHash, projection: { title: proposal.preview.title, document: proposal.preview.document },
      publicSources: proposal.preview.publicSources, gaps: proposal.preview.gaps };
    if (prepared.gaps.length || !prepared.publicSources.itemIds.length) throw new Error('OUTSIDE_SCOPE');
    return prepared;
  }

  private async search(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'search_skills' }>): Promise<OperatorObservation> {
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.snapshot(ctx); }
    catch { return observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' }); }
    const publicIds = snapshot.dataset.roadmaps
      .filter(roadmap => roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
      .map(roadmap => roadmap.id);
    let publicMatches = searchCareerCatalog(snapshot.dataset, call.args.query, 200, { roadmapIds: publicIds, includeItems: false });
    if (!publicMatches.length) publicMatches = publicIds.flatMap(id => {
      const roadmap = snapshot.dataset.roadmaps.find(row => row.id === id);
      return roadmap && mentionsWholeTitle(call.args.query, roadmap.title)
        ? searchCareerCatalog(snapshot.dataset, roadmap.title, 1, { roadmapIds: [id], includeItems: false }) : [];
    }).slice(0, 200);
    if (!publicMatches.length) {
      const queryNorm = call.args.query.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
      const matchedRoleRoadmaps = snapshot.dataset.roadmaps.filter(r => {
        if (r.kind !== 'ROLE_BASED') return false;
        const titleNorm = r.title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
        const slugNorm = r.slug.toLowerCase();
        return titleNorm.includes(queryNorm) || slugNorm.includes(queryNorm)
          || (queryNorm.includes('web') && ['frontend', 'backend', 'full-stack'].includes(r.slug));
      });
      if (matchedRoleRoadmaps.length) {
        const associatedSkillIds = new Set<string>();
        for (const role of matchedRoleRoadmaps) {
          for (const link of role.links ?? []) {
            if (link.targetRoadmapId && publicIds.includes(link.targetRoadmapId)) associatedSkillIds.add(link.targetRoadmapId);
          }
          const itemIds = new Set((role.placements ?? []).map(p => p.itemId));
          for (const skillId of publicIds) {
            const skill = snapshot.dataset.roadmaps.find(r => r.id === skillId);
            if (skill && skill.placements.some(p => itemIds.has(p.itemId))) associatedSkillIds.add(skillId);
          }
        }
        if (associatedSkillIds.size > 0) {
          publicMatches = Array.from(associatedSkillIds).map(id => {
            const roadmap = snapshot.dataset.roadmaps.find(r => r.id === id)!;
            const itemCount = new Set(roadmap.placements.map(p => p.itemId)).size;
            return {
              kind: 'ROADMAP' as const,
              id: roadmap.id,
              label: roadmap.title,
              itemCount,
              detail: `Lộ trình kỹ năng · ${itemCount} chủ đề NexEdu`,
            };
          });
        }
      }
    }
    const results = publicMatches;
    const start = (call.args.page - 1) * call.args.limit;
    const page = results.slice(start, start + call.args.limit).flatMap(result => {
      const roadmap = publicSkill(snapshot, result.id);
      if (!roadmap) return [];
      const selected: CareerSkillSelection = { id: safeSelectionId(roadmap.id), label: roadmap.title, priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: roadmap.id } };
      ctx.observedSkillSnapshots ??= {};
      const fingerprint = skillSnapshotFingerprint(snapshot, roadmap);
      if (ctx.observedSkillSnapshots[roadmap.id] && ctx.observedSkillSnapshots[roadmap.id] !== fingerprint) {
        invalidateSkillRead(ctx, snapshot, [roadmap.id]);
      }
      ctx.observedSkills[selected.id] = selected;
      ctx.observedSkillSnapshots[roadmap.id] = fingerprint;
      add(ctx.observedRefs, sourceRef('ROADMAP', roadmap.id));
      return [{ roadmapId: roadmap.id, title: text(roadmap.title, 120), kind: roadmap.kind, status: roadmap.status, summary: text(roadmap.description, 120) }];
    });
    const nextPage = start + page.length < results.length ? call.args.page + 1 : undefined;
    return observation(page.length ? 'data' : 'empty', { results: page }, page.map(row => sourceRef('ROADMAP', row.roadmapId)), {
      ...(page.length ? {} : { reason: 'NO_MATCHING_SKILL' }),
      nextPage, truncated: nextPage !== undefined,
    });
  }

  private async readSkill(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'read_skill' }>): Promise<OperatorObservation> {
    const roadmapId = call.args.roadmapId;
    const selection = Object.values(ctx.observedSkills).find(row => row.catalogRef?.kind === 'ROADMAP' && row.catalogRef.id === roadmapId);
    if (!selection) return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.snapshot(ctx); }
    catch { return observation('unavailable', undefined, [sourceRef('ROADMAP', roadmapId)], { reason: 'UNAVAILABLE' }); }
    const roadmap = publicSkill(snapshot, roadmapId);
    if (!roadmap) {
      invalidateSkillRead(ctx, snapshot, [roadmapId]);
      return observation('unavailable', undefined, [sourceRef('ROADMAP', roadmapId)], { reason: 'UNAVAILABLE' });
    }
    const { roadmap: data, ids, nextPage, truncated } = projectSkill(snapshot, roadmap, call.args.page ?? 1, call.args.limit ?? 8);
    if (!data.itemTotal) return observation('unsupported', { roadmapId, reason: 'No public Items are available for this Skill' }, [sourceRef('ROADMAP', roadmapId)], { reason: 'OUTSIDE_SCOPE' });
    ctx.observedSkillSnapshots ??= {};
    ctx.observedSkillItems ??= {};
    ctx.observedSkillItems[roadmapId] ??= [];
    const fingerprint = skillSnapshotFingerprint(snapshot, roadmap);
    const priorFingerprint = ctx.observedSkillSnapshots[roadmapId];
    if ((!priorFingerprint && ctx.readSkills.includes(roadmapId)) || priorFingerprint && priorFingerprint !== fingerprint) {
      invalidateSkillRead(ctx, snapshot, [roadmapId]);
      return observation('needs-input', { reason: 'Skill content changed; search and select it again before rereading' }, [sourceRef('ROADMAP', roadmapId)], { reason: 'STALE_PROPOSAL' });
    }
    ctx.observedSkillSnapshots[roadmapId] = fingerprint;
    add(ctx.readSkills, roadmapId);
    // Validate the entire native Skill server-side; disclosure of child nodes is optional.
    ctx.observedSkillItems[roadmapId] = unique(roadmap.placements.map(row => row.itemId)
      .filter(id => snapshot.dataset.items.some(item => item.id === id)));
    const revealItems = call.args.page !== undefined || call.args.limit !== undefined;
    if (!revealItems) {
      const { items: _items, itemTotal: _total, ...scope } = data;
      return observation('data', scope, [sourceRef('ROADMAP', roadmapId)]);
    }
    for (const id of ids) { add(ctx.observedItems, id); add(ctx.observedRefs, sourceRef('ITEM', id)); }
    return observation('data', data, [sourceRef('ROADMAP', roadmapId), ...ids.map(id => sourceRef('ITEM', id))], { nextPage, truncated });
  }

  private async readItem(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'read_item' }>): Promise<OperatorObservation> {
    const id = call.args.itemId;
    if (!ctx.observedItems.includes(id) || !ctx.observedRefs.includes(sourceRef('ITEM', id))) return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.snapshot(ctx); }
    catch { return observation('retryable', undefined, [sourceRef('ITEM', id)], { reason: 'UNAVAILABLE' }); }
    const observedRoadmapIds = Object.entries(ctx.observedSkillItems ?? {}).filter(([, ids]) => ids.includes(id)).map(([roadmapId]) => roadmapId);
    const publicRoadmaps = snapshot.dataset.roadmaps.filter(roadmap => roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status)
      && roadmap.placements.some(placement => placement.itemId === id));
    if (!publicRoadmaps.length) {
      invalidateSkillRead(ctx, snapshot, observedRoadmapIds);
      return observation('unavailable', undefined, [sourceRef('ITEM', id)], { reason: 'UNAVAILABLE' });
    }
    const staleRoadmapIds: string[] = [];
    let hasCurrentRead = false;
    for (const roadmapId of observedRoadmapIds) {
      const roadmap = publicSkill(snapshot, roadmapId);
      if (roadmap && roadmap.placements.some(placement => placement.itemId === id)
        && ctx.observedSkillSnapshots?.[roadmapId] === skillSnapshotFingerprint(snapshot, roadmap)) hasCurrentRead = true;
      else staleRoadmapIds.push(roadmapId);
    }
    if (staleRoadmapIds.length) invalidateSkillRead(ctx, snapshot, staleRoadmapIds);
    if (!hasCurrentRead) {
      if (staleRoadmapIds.length) return observation('needs-input', { reason: 'Skill content changed; search and select it again before rereading' }, staleRoadmapIds.map(roadmapId => sourceRef('ROADMAP', roadmapId)), { reason: 'STALE_PROPOSAL' });
      invalidateSkillRead(ctx, snapshot, []);
      return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    }
    const item = snapshot.dataset.items.find(row => row.id === id);
    if (!item) return observation('unavailable', undefined, [sourceRef('ITEM', id)], { reason: 'UNAVAILABLE' });
    const data = projectItem(item);
    for (const sourceId of data.sourceIds) add(ctx.observedRefs, sourceRef('SOURCE', sourceId));
    return observation('data', data, [sourceRef('ITEM', id), ...data.sourceIds.map(sourceId => sourceRef('SOURCE', sourceId))]);
  }

  private async preview(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'preview_skills' }>,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>): Promise<OperatorObservation> {
    const selections = call.args.roadmapIds.map(id => Object.values(ctx.observedSkills).find(row => row.catalogRef?.kind === 'ROADMAP' && row.catalogRef.id === id));
    if (selections.some(selection => !selection)) return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    if (call.args.roadmapIds.some(id => !ctx.readSkills.includes(id))) return observation('needs-input', { reason: 'Read the public Skill scope before preview' }, [], { reason: 'INVALID_INPUT' });
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.snapshot(ctx); }
    catch { return observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' }); }
    const current = call.args.roadmapIds.map(id => publicSkill(snapshot, id));
    const unavailableIds = call.args.roadmapIds.filter((_, index) => !current[index]);
    if (unavailableIds.length) {
      invalidateSkillRead(ctx, snapshot, unavailableIds);
      return observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' });
    }
    ctx.observedSkillSnapshots ??= {};
    ctx.observedSkillItems ??= {};
    const staleIds = call.args.roadmapIds.filter((id, index) => ctx.observedSkillSnapshots![id] !== skillSnapshotFingerprint(snapshot, current[index]!));
    if (staleIds.length) {
      invalidateSkillRead(ctx, snapshot, staleIds);
      return observation('needs-input', { reason: 'Selected Skill content changed; reread the scope before preview' }, [], { reason: 'STALE_PROPOSAL' });
    }
    if (call.args.roadmapIds.some((roadmapId, index) => current[index]!.placements.map(placement => placement.itemId)
      .filter(id => snapshot.dataset.items.some(item => item.id === id))
      .some(id => !ctx.observedSkillItems![roadmapId]?.includes(id)))) {
      return observation('needs-input', { reason: 'Read all pages of the selected Skill scopes before preview' }, [], { reason: 'INVALID_INPUT' });
    }
    let request: OwnerPrepareRequest;
    try {
      if (!Number.isSafeInteger(ctx.ownerControlEpoch) || ctx.ownerControlEpoch < 1
        || !Number.isSafeInteger(ctx.nextProposalRevision) || ctx.nextProposalRevision < 1) throw new Error('OWNER_CONTEXT_UNAVAILABLE');
      const skills = selections as CareerSkillSelection[];
      const composition = await buildCareerSkillComposition(snapshot.dataset, skills);
      const recipe = { commandId: stableOwnerId(ctx.taskId, ctx.nextProposalRevision, 'command'), mode: 'SKILLS' as const,
        title: call.args.title ?? `Lộ trình ${skills.slice(0, 3).map(skill => skill.label).join(' · ')}`.slice(0, 200),
        skills, sourceFingerprint: composition.fingerprint };
      request = ownerPrepareRequestSchema.parse({ taskId: ctx.taskId, operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision),
        proposalRevision: ctx.nextProposalRevision, expectedControlEpoch: ctx.ownerControlEpoch, recipe });
    } catch {
      return observation('unavailable', undefined, call.args.roadmapIds.map(id => sourceRef('ROADMAP', id)), { reason: 'UNAVAILABLE' });
    }
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: call.args });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPrepared(ctx, request, call.args.roadmapIds, proposal);
  }

  private projectPrepared(ctx: OperatorToolContext, request: OwnerPrepareRequest, roadmapIds: string[], proposal: Awaited<ReturnType<RemoteOwnerClient['prepare']>>): OperatorObservation {
    const recipe = request.recipe;
    if (recipe.mode !== 'SKILLS' || proposal.taskId !== request.taskId || proposal.operationId !== request.operationId
      || proposal.proposalRevision !== request.proposalRevision || proposal.controlEpoch !== request.expectedControlEpoch
      || proposal.commandId !== recipe.commandId || proposal.sourceFingerprint !== recipe.sourceFingerprint
      || proposal.recipeHash !== serviceBodyHash(recipe)
      || proposal.preview.kind !== 'SKILLS') throw new Error('UNKNOWN_OUTCOME');
    const prepared: RemotePreparedSkills = { operationId: proposal.operationId, proposalRevision: proposal.proposalRevision,
      controlEpoch: proposal.controlEpoch, commandId: proposal.commandId, recipe, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, sourceFingerprint: proposal.sourceFingerprint, documentHash: proposal.documentHash,
      initStateHash: proposal.initStateHash, projection: { title: proposal.preview.title, document: proposal.preview.document },
      publicSources: proposal.preview.publicSources, gaps: proposal.preview.gaps };
    if (prepared.gaps.length || !prepared.publicSources.itemIds.length) {
      return observation(prepared.gaps.length ? 'needs-input' : 'unsupported', { gaps: prepared.gaps.map(gap => ({ skillId: gap.skillId, status: gap.status })) },
        prepared.publicSources.roadmapIds.map(id => sourceRef('ROADMAP', id)), { reason: prepared.gaps.length ? 'OUTSIDE_SCOPE' : 'UNAVAILABLE' });
    }
    if (prepared.publicSources.itemIds.some(id => !roadmapIds.some(roadmapId => ctx.observedSkillItems?.[roadmapId]?.includes(id)))) return observation('needs-input', { reason: 'Selected Skill content changed; reread the scope before preview' }, [], { reason: 'STALE_PROPOSAL' });
    const candidateId = randomUUID();
    ctx.candidates[candidateId] = prepared;
    const refs = prepared.publicSources.roadmapIds.map(id => sourceRef('ROADMAP', id));
    return observation('data', { title: prepared.projection.title, skillRoadmapIds: prepared.publicSources.roadmapIds,
      itemCount: prepared.publicSources.itemIds.length, gapCount: prepared.gaps.length }, refs, { candidateId });
  }
}
