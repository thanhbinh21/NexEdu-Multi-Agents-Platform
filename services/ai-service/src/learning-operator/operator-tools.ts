import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID, createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { aiHarnessReasonSchema, buildCareerSkillComposition, searchCareerCatalog, operatorDecisionSchema, ownerEditRecipeInputV1Schema,
  ownerEditRecipeV1Schema, ownerItemActionInputV2Schema, ownerItemActionV2Schema, ownerPrepareRequestSchema,
  ownerStructureEditInputV3Schema, ownerStructureEditRecipeV3Schema,
  type OwnerItemActionInputV2, type OwnerItemActionV2, type OwnerItemPruning, type OwnerRoadmapActionOperation,
  type OwnerStructureEditInputV3, type OwnerStructureEditRecipeV3 } from '@lms/types';
import { parseOperatorToolCall } from '../agent-core/tools/capability-definitions.js';
import type { AgentPublicRoadmapSnapshot, AgentRoadmapDetailQueryV1, AgentRoadmapReadDetailRowV1, CareerSkillSelection,
  OperatorObservation, OwnerEditOperationV1, OwnerEditRecipeInputV1, OwnerPrepareRequest, OwnerPreparedProposal, OwnerRecipe, RoadmapCatalogSnapshot } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';

type ToolCall = Extract<ReturnType<typeof operatorDecisionSchema.parse>, { kind: 'tool' }>;
type EditToolCall = Extract<ToolCall, { name: 'prepare_remove_placements' | 'prepare_rename_title' | 'prepare_reorder_placements' }>;
type Owner = Pick<RemoteOwnerClient, 'prepare' | 'getUserRoadmapReadPage'>;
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
  projection: { title: string; document: unknown; itemPruning?: OwnerItemPruning };
  publicSources: { roadmapIds: string[]; itemIds: string[] };
  gaps: { skillId: string; label: string; priority: 'MUST' | 'NICE' | 'UNSPECIFIED'; status: 'FULL_ROADMAP' | 'ITEM_ONLY' | 'UNSUPPORTED' | 'AMBIGUOUS'; itemIds: string[]; reason: string; roadmapId?: string }[];
};

export type PendingOwnerPrepare = { request: OwnerPrepareRequest; requestHash: string; args: Record<string, unknown>; origin?: 'MANUAL' | 'EXPLICIT_RENAME' };

export type RemotePreparedEdit = {
  operationId: string;
  proposalRevision: number;
  controlEpoch: number;
  commandId: string;
  recipe: Extract<OwnerRecipe, { mode: OwnerEditOperationV1 | OwnerItemActionV2['mode'] | OwnerStructureEditRecipeV3['mode'] }>;
  recipeHash: string;
  effectiveHash: string;
  sourceFingerprint: string;
  documentHash: string;
  initStateHash: string;
  preview: Extract<OwnerPreparedProposal['preview'], { kind: 'EDIT_OWNED_ROADMAP' | 'EDIT_COMPOSED_STRUCTURE' }>;
};

type ObservedOwnedPlacement = { placementId: string; itemId: string; itemTitle: string; groupId: string; groupTitle: string; order: number };
type ObservedOwnedRoadmap = { revision: number; complete: true; placements: ObservedOwnedPlacement[]; privatePlacementOmissions: number };
type ObservedEditTarget = { planId: string; expectedRevision: number };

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
  ownerEditOperations?: OwnerRoadmapActionOperation[];
  editTarget?: ObservedEditTarget;
  editIntentGoal?: string;
  observedOwnedRoadmaps?: Record<string, ObservedOwnedRoadmap>;
  editCandidates?: Record<string, RemotePreparedEdit>;
}

const MAX_OBSERVATION_BYTES = 32 * 1024;
const MAX_OWNER_READ_PAGES = 8;
const text = (value: unknown, limit: number) => {
  if (typeof value !== 'string') return '';
  let result = '';
  let count = 0;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;
  const units = segmenter ? Array.from(segmenter.segment(value), ({ segment }) => segment) : Array.from(value);
  for (const unit of units) {
    if (/^[\uD800-\uDFFF]$/u.test(unit)) break;
    const unitCount = Array.from(unit).length;
    if (count + unitCount > limit || result.length + unit.length > limit) break;
    result += unit;
    count += unitCount;
  }
  return result;
};
const unique = (values: string[]) => [...new Set(values)];
const sourceRef = (kind: string, id: string) => `${kind}:${id}`;
const add = (values: string[], value: string) => { if (!values.includes(value)) values.push(value); };
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
function isEditToolCall(call: ToolCall): call is EditToolCall {
  return call.name === 'prepare_remove_placements' || call.name === 'prepare_rename_title' || call.name === 'prepare_reorder_placements';
}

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
    ids, itemIds, nextPage: start + limit < itemIds.length ? page + 1 : undefined, truncated: start + limit < itemIds.length,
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
  private readonly readSnapshotStore = new AsyncLocalStorage<{ promise?: Promise<AgentPublicRoadmapSnapshot> }>();

  constructor(private readonly owner: Owner, private readonly sources: PublicSources,
    private readonly publicRoadmapIds?: readonly string[]) {}

  async withReadSnapshotCache<T>(fn: () => Promise<T>): Promise<T> {
    if (this.readSnapshotStore.getStore()) return fn();
    return this.readSnapshotStore.run({}, fn);
  }

  private allowsRoadmap(id: string): boolean {
    return !this.publicRoadmapIds || this.publicRoadmapIds.includes(id);
  }

  private async snapshot(ctx: OperatorToolContext): Promise<AgentPublicRoadmapSnapshot> {
    return this.sources.getPublicRoadmapSnapshot(ctx.taskId, ctx.traceId);
  }

  private readSnapshot(ctx: OperatorToolContext): Promise<AgentPublicRoadmapSnapshot> {
    const store = this.readSnapshotStore.getStore();
    if (!store) return this.snapshot(ctx);
    if (!store.promise) {
      store.promise = this.snapshot(ctx).catch((error) => {
        store.promise = undefined;
        throw error;
      });
    }
    return store.promise;
  }

  async revalidateSelectedSkills(ctx: OperatorToolContext, roadmapIds: readonly string[],
    expectedFingerprints: Record<string, string> = {}): Promise<OperatorObservation> {
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.readSnapshot(ctx); }
    catch { return observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' }); }
    return this.revalidateSelectedSkillsSnapshot(ctx, roadmapIds, expectedFingerprints, snapshot);
  }

  async searchAndRevalidateSelectedSkills(ctx: OperatorToolContext, rawCall: unknown, roadmapIds: readonly string[],
    expectedFingerprints: Record<string, string> = {}) {
    const call = parseOperatorToolCall(rawCall);
    if (!call || call.name !== 'search_skills') {
      const denied = observation('denied', undefined, [], { reason: 'INVALID_INPUT' });
      return { search: denied, revalidation: denied };
    }
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.readSnapshot(ctx); }
    catch {
      const unavailable = observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' });
      return { search: unavailable, revalidation: unavailable };
    }
    return { search: this.searchSnapshot(ctx, call, snapshot),
      revalidation: this.revalidateSelectedSkillsSnapshot(ctx, roadmapIds, expectedFingerprints, snapshot) };
  }

  private revalidateSelectedSkillsSnapshot(ctx: OperatorToolContext, roadmapIds: readonly string[],
    expectedFingerprints: Record<string, string>, snapshot: RoadmapCatalogSnapshot): OperatorObservation {
    const results = [];
    const staleIds: string[] = [];
    for (const roadmapId of [...new Set(roadmapIds)].slice(0, 3)) {
      const roadmap = this.allowsRoadmap(roadmapId) ? publicSkill(snapshot, roadmapId) : undefined;
      if (!roadmap) {
        staleIds.push(roadmapId);
        continue;
      }
      const fingerprint = skillSnapshotFingerprint(snapshot, roadmap);
      if (expectedFingerprints[roadmapId] && expectedFingerprints[roadmapId] !== fingerprint) {
        staleIds.push(roadmapId);
        continue;
      }
      const selected: CareerSkillSelection = { id: safeSelectionId(roadmap.id), label: roadmap.title,
        priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: roadmap.id } };
      ctx.observedSkills[selected.id] = selected;
      ctx.observedSkillSnapshots ??= {};
      ctx.observedSkillSnapshots[roadmapId] = fingerprint;
      const scope = expectedFingerprints[roadmapId] ? projectSkill(snapshot, roadmap, 1, 8) : undefined;
      if (scope) {
        add(ctx.readSkills, roadmapId);
        ctx.observedSkillItems ??= {};
        ctx.observedSkillItems[roadmapId] = scope.itemIds;
      }
      add(ctx.observedRefs, sourceRef('ROADMAP', roadmapId));
      results.push({ roadmapId, title: text(roadmap.title, 120), ...(scope ? { facts: scope.roadmap } : {}) });
    }
    return observation(staleIds.length ? 'needs-input' : results.length ? 'data' : 'empty',
      { results, staleIds }, results.map(row => sourceRef('ROADMAP', row.roadmapId)),
      { ...(staleIds.length ? { reason: 'STALE_PROPOSAL' } : results.length ? {} : { reason: 'NO_MATCHING_SKILL' }) });
  }

  async execute(ctx: OperatorToolContext, rawCall: unknown,
    persistOwnerPrepare?: (pending: PendingOwnerPrepare) => Promise<void>, reserveOwnerRead?: () => Promise<void>): Promise<OperatorObservation> {
    const call = parseOperatorToolCall(rawCall);
    if (!call) return observation('denied', undefined, [], { reason: 'INVALID_INPUT' });
    if (call.name === 'search_skills') return this.search(ctx, call);
    if (call.name === 'read_skill') return this.readSkill(ctx, call);
    if (call.name === 'read_item') return this.readItem(ctx, call);
    if (!persistOwnerPrepare) return observation('denied', undefined, [], { reason: 'INTEGRITY_FAILURE' });
    if (call.name === 'preview_skills') return this.preview(ctx, call, persistOwnerPrepare);
    if (!isEditToolCall(call)) return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    if (!reserveOwnerRead) return observation('denied', undefined, [], { reason: 'INTEGRITY_FAILURE' });
    try {
      const result = await this.prepareEdit(ctx, call, persistOwnerPrepare, reserveOwnerRead);
      return result.observation;
    } catch (error) {
      const code = error instanceof Error ? error.message : 'UNAVAILABLE';
      const parsedReason = aiHarnessReasonSchema.safeParse(code);
      return observation(code === 'OUTSIDE_SCOPE' ? 'denied' : code === 'STALE_PROPOSAL' ? 'needs-input' : 'unavailable',
        undefined, [], { reason: parsedReason.success ? parsedReason.data : 'UNAVAILABLE' });
    }
  }

  async prepareEditRecipe(ctx: OperatorToolContext, recipeInput: OwnerEditRecipeInputV1 | OwnerItemActionInputV2 | OwnerStructureEditInputV3,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>, reserveOwnerRead?: () => Promise<void>): Promise<RemotePreparedEdit> {
    if ('schemaVersion' in recipeInput && recipeInput.schemaVersion === 3) {
      return this.prepareStructureEditRecipe(ctx, recipeInput, persistOwnerPrepare, reserveOwnerRead);
    }
    if ('schemaVersion' in recipeInput) {
      return this.prepareItemActionRecipe(ctx, recipeInput, persistOwnerPrepare, reserveOwnerRead);
    }
    const recipe = ownerEditRecipeInputV1Schema.safeParse(recipeInput);
    if (!recipe.success) throw new Error('INVALID_INPUT');
    if (!ctx.ownerEditOperations?.includes(recipe.data.mode)) throw new Error('OUTSIDE_SCOPE');
    const name = recipe.data.mode === 'REMOVE_PLACEMENTS' ? 'prepare_remove_placements'
      : recipe.data.mode === 'RENAME_TITLE' ? 'prepare_rename_title' : 'prepare_reorder_placements';
    const { mode: _mode, ...args } = recipe.data;
    const parsed = operatorDecisionSchema.safeParse({ kind: 'tool', name, args });
    if (!parsed.success || parsed.data.kind !== 'tool' || !isEditToolCall(parsed.data)) throw new Error('INVALID_INPUT');
    const request = ownerPrepareRequestSchema.parse({ taskId: ctx.taskId,
      operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision), proposalRevision: ctx.nextProposalRevision,
      expectedControlEpoch: ctx.ownerControlEpoch,
      recipe: { commandId: stableOwnerCommandId(ctx.taskId, ctx.nextProposalRevision), ...recipe.data } });
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: parsed.data });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPreparedEdit(ctx, request, proposal);
  }

  private async prepareItemActionRecipe(ctx: OperatorToolContext, rawRecipe: OwnerItemActionInputV2,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>, reserveOwnerRead?: () => Promise<void>): Promise<RemotePreparedEdit> {
    const parsed = ownerItemActionInputV2Schema.safeParse(rawRecipe);
    if (!parsed.success) throw new Error('INVALID_INPUT');
    const recipe = parsed.data;
    if (!ctx.ownerEditOperations?.includes(recipe.mode)) throw new Error('OUTSIDE_SCOPE');
    if (!reserveOwnerRead) throw new Error('INTEGRITY_FAILURE');
    await this.assertCurrentItemActionTarget(ctx, recipe, reserveOwnerRead);

    const request = ownerPrepareRequestSchema.parse({ taskId: ctx.taskId,
      operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision), proposalRevision: ctx.nextProposalRevision,
      expectedControlEpoch: ctx.ownerControlEpoch,
      recipe: { commandId: stableOwnerCommandId(ctx.taskId, ctx.nextProposalRevision), ...recipe } });
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: { kind: 'V2_RECIPE', recipe } });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPreparedEdit(ctx, request, proposal);
  }

  private async prepareStructureEditRecipe(ctx: OperatorToolContext, rawRecipe: OwnerStructureEditInputV3,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>, reserveOwnerRead?: () => Promise<void>): Promise<RemotePreparedEdit> {
    const parsed = ownerStructureEditInputV3Schema.safeParse(rawRecipe);
    if (!parsed.success) throw new Error('INVALID_INPUT');
    const recipe = parsed.data;
    if (!ctx.ownerEditOperations?.includes('EDIT_COMPOSED_STRUCTURE')) throw new Error('OUTSIDE_SCOPE');
    if (!reserveOwnerRead) throw new Error('INTEGRITY_FAILURE');
    await this.assertCurrentStructureEditTarget(ctx, recipe, reserveOwnerRead);
    const request = ownerPrepareRequestSchema.parse({
      taskId: ctx.taskId,
      operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision),
      proposalRevision: ctx.nextProposalRevision,
      expectedControlEpoch: ctx.ownerControlEpoch,
      recipe: { commandId: stableOwnerCommandId(ctx.taskId, ctx.nextProposalRevision), ...recipe },
    });
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: { kind: 'V3_RECIPE', recipe } });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPreparedEdit(ctx, request, proposal);
  }

  private async assertCurrentStructureEditTarget(ctx: OperatorToolContext, recipe: OwnerStructureEditInputV3,
    reserveOwnerRead: () => Promise<void>): Promise<void> {
    if (!ctx.editTarget || ctx.editTarget.planId !== recipe.planId || ctx.editTarget.expectedRevision !== recipe.expectedRevision) {
      throw new Error('OUTSIDE_SCOPE');
    }
    await this.readOwnedRoadmap(ctx, recipe.planId, recipe.expectedRevision, reserveOwnerRead);
    const observed = ctx.observedOwnedRoadmaps?.[recipe.planId];
    if (!observed?.complete || observed.revision !== recipe.expectedRevision
      || !ctx.observedRefs.includes(sourceRef('MY_ROADMAP', recipe.planId))
      || !ctx.ownerEditOperations?.includes('EDIT_COMPOSED_STRUCTURE')
      || !Number.isSafeInteger(observed.privatePlacementOmissions) || observed.privatePlacementOmissions > 0) {
      throw new Error('OUTSIDE_SCOPE');
    }
  }

  async readOwnedEditTarget(ctx: OperatorToolContext, target: ObservedEditTarget,
    reserveOwnerRead: () => Promise<void>): Promise<OperatorObservation> {
    if (!ctx.ownerEditOperations?.length) throw new Error('OUTSIDE_SCOPE');
    ctx.editTarget = target;
    const observed = await this.readOwnedRoadmap(ctx, target.planId, target.expectedRevision, reserveOwnerRead);
    const placements: ObservedOwnedPlacement[] = [];
    for (const row of observed.placements.slice(0, 40)) {
      const projected = { placementId: row.placementId, itemId: row.itemId, itemTitle: text(row.itemTitle, 120),
        groupId: row.groupId, groupTitle: text(row.groupTitle, 120), order: row.order };
      const next = [...placements, projected];
      const candidate = { kind: 'OWNED_ROADMAP_EDIT_TARGET', planId: target.planId, revision: observed.revision,
        complete: false, omissions: observed.privatePlacementOmissions + observed.placements.length - next.length, placements: next };
      if (bytes(candidate) > MAX_OBSERVATION_BYTES - 1024) break;
      placements.push(projected);
    }
    const complete = placements.length === observed.placements.length && observed.privatePlacementOmissions === 0;
    return observation('data', { kind: 'OWNED_ROADMAP_EDIT_TARGET', planId: target.planId, revision: observed.revision,
      complete, omissions: observed.privatePlacementOmissions + observed.placements.length - placements.length, placements },
    [sourceRef('MY_ROADMAP', target.planId)], { truncated: !complete });
  }

  async reconcilePendingEdit(ctx: OperatorToolContext, rawPending: unknown,
    directRecipeInput?: OwnerEditRecipeInputV1 | OwnerItemActionInputV2 | OwnerStructureEditInputV3, reserveOwnerRead?: () => Promise<void>): Promise<RemotePreparedEdit> {
    const pending = rawPending as Partial<PendingOwnerPrepare> | null;
    const parsed = ownerPrepareRequestSchema.safeParse(pending?.request);
    if (!parsed.success) throw new Error('UNKNOWN_OUTCOME');
    const request = parsed.data;
    if (request.recipe.mode === 'EDIT_COMPOSED_STRUCTURE') {
      const v3Recipe = ownerStructureEditRecipeV3Schema.safeParse(request.recipe);
      const directRecipe = ownerStructureEditInputV3Schema.safeParse(directRecipeInput);
      if (!v3Recipe.success || !directRecipe.success || !pending?.args || pending.args.kind !== 'V3_RECIPE'
        || pending.requestHash !== serviceBodyHash(request)
        || serviceBodyHash(pending.args) !== serviceBodyHash({ kind: 'V3_RECIPE', recipe: directRecipe.data })
        || request.taskId !== ctx.taskId || request.operationId !== stableOwnerOperationId(ctx.taskId, request.proposalRevision)
        || v3Recipe.data.commandId !== stableOwnerCommandId(ctx.taskId, request.proposalRevision)
        || request.proposalRevision !== ctx.nextProposalRevision || request.expectedControlEpoch !== ctx.ownerControlEpoch
        || serviceBodyHash({ commandId: v3Recipe.data.commandId, ...directRecipe.data }) !== serviceBodyHash(v3Recipe.data)
        || !ctx.ownerEditOperations?.includes('EDIT_COMPOSED_STRUCTURE') || !reserveOwnerRead) throw new Error('UNKNOWN_OUTCOME');
      delete ctx.observedOwnedRoadmaps?.[v3Recipe.data.planId];
      ctx.observedRefs = ctx.observedRefs.filter(ref => ref !== sourceRef('MY_ROADMAP', v3Recipe.data.planId));
      await this.assertCurrentStructureEditTarget(ctx, directRecipe.data, reserveOwnerRead);
      const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
      return this.projectPreparedEdit(ctx, request, proposal);
    }
    const directItemAction = ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'].includes(request.recipe.mode);
    if (directItemAction) {
      const v2Recipe = ownerItemActionV2Schema.safeParse(request.recipe);
      const directRecipe = ownerItemActionInputV2Schema.safeParse(directRecipeInput);
      if (!v2Recipe.success || !directRecipe.success || !pending?.args || pending.args.kind !== 'V2_RECIPE'
        || pending.requestHash !== serviceBodyHash(request)
        || serviceBodyHash(pending.args) !== serviceBodyHash({ kind: 'V2_RECIPE', recipe: directRecipe.data })
        || request.taskId !== ctx.taskId || request.operationId !== stableOwnerOperationId(ctx.taskId, request.proposalRevision)
        || v2Recipe.data.commandId !== stableOwnerCommandId(ctx.taskId, request.proposalRevision)
        || request.proposalRevision !== ctx.nextProposalRevision || request.expectedControlEpoch !== ctx.ownerControlEpoch
        || serviceBodyHash({ commandId: v2Recipe.data.commandId, ...directRecipe.data }) !== serviceBodyHash(v2Recipe.data)
        || !ctx.ownerEditOperations?.includes(v2Recipe.data.mode) || !reserveOwnerRead) throw new Error('UNKNOWN_OUTCOME');
      delete ctx.observedOwnedRoadmaps?.[v2Recipe.data.planId];
      ctx.observedRefs = ctx.observedRefs.filter(ref => ref !== sourceRef('MY_ROADMAP', v2Recipe.data.planId));
      await this.assertCurrentItemActionTarget(ctx, directRecipe.data, reserveOwnerRead);
      const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
      return this.projectPreparedEdit(ctx, request, proposal);
    }
    const call = operatorDecisionSchema.safeParse(pending?.args);
    if (request.recipe.mode === 'SKILLS' || request.recipe.mode === 'COMPOSED_ROADMAP' || request.recipe.mode === 'ADD_SKILL'
      || request.recipe.mode === 'ARCHIVE' || !call.success || call.data.kind !== 'tool' || !isEditToolCall(call.data)
      || pending?.requestHash !== serviceBodyHash(request)) throw new Error('UNKNOWN_OUTCOME');
    const v1Request = { ...request, recipe: ownerEditRecipeV1Schema.parse(request.recipe) };
    if (v1Request.taskId !== ctx.taskId || v1Request.operationId !== stableOwnerOperationId(ctx.taskId, v1Request.proposalRevision)
      || v1Request.recipe.commandId !== stableOwnerCommandId(ctx.taskId, v1Request.proposalRevision)
      || v1Request.proposalRevision !== ctx.nextProposalRevision || v1Request.expectedControlEpoch !== ctx.ownerControlEpoch
      || !ctx.ownerEditOperations?.includes(v1Request.recipe.mode)) throw new Error('UNKNOWN_OUTCOME');
    const recipe = v1Request.recipe;
    const args = call.data.args as Record<string, unknown>;
    if (args.planId !== recipe.planId || args.expectedRevision !== recipe.expectedRevision
      || recipe.mode === 'REMOVE_PLACEMENTS' && (call.data.name !== 'prepare_remove_placements'
        || serviceBodyHash(args.placementIds) !== serviceBodyHash(recipe.placementIds))
      || recipe.mode === 'RENAME_TITLE' && (call.data.name !== 'prepare_rename_title' || args.title !== recipe.title)
      || recipe.mode === 'REORDER_PLACEMENTS' && (call.data.name !== 'prepare_reorder_placements'
        || args.groupId !== recipe.groupId || serviceBodyHash(args.placementIdsInOrder) !== serviceBodyHash(recipe.placementIdsInOrder))) {
      throw new Error('UNKNOWN_OUTCOME');
    }
    if (directRecipeInput !== undefined) {
      const directRecipe = ownerEditRecipeInputV1Schema.safeParse(directRecipeInput);
      if (!directRecipe.success || !ctx.ownerEditOperations?.includes(directRecipe.data.mode)) throw new Error('UNKNOWN_OUTCOME');
      const expectedRecipe = ownerEditRecipeV1Schema.parse({ commandId: stableOwnerCommandId(ctx.taskId, ctx.nextProposalRevision), ...directRecipe.data });
      if (serviceBodyHash(expectedRecipe) !== serviceBodyHash(recipe)) throw new Error('UNKNOWN_OUTCOME');
    } else this.assertObservedEditRecipe(ctx, recipe);
    const proposal = await this.owner.prepare(v1Request, { traceId: ctx.traceId });
    return this.projectPreparedEdit(ctx, v1Request, proposal);
  }

  private async assertCurrentItemActionTarget(ctx: OperatorToolContext, recipe: OwnerItemActionInputV2,
    reserveOwnerRead: () => Promise<void>): Promise<void> {
    if (!ctx.editTarget || ctx.editTarget.planId !== recipe.planId || ctx.editTarget.expectedRevision !== recipe.expectedRevision) {
      throw new Error('OUTSIDE_SCOPE');
    }
    await this.readOwnedRoadmap(ctx, recipe.planId, recipe.expectedRevision, reserveOwnerRead);
    const observed = ctx.observedOwnedRoadmaps?.[recipe.planId];
    if (!observed?.complete || observed.revision !== recipe.expectedRevision
      || !ctx.observedRefs.includes(sourceRef('MY_ROADMAP', recipe.planId))
      || !ctx.ownerEditOperations?.includes(recipe.mode)) throw new Error('OUTSIDE_SCOPE');

    if (recipe.mode !== 'ITEM_ADD' && (!Number.isSafeInteger(observed.privatePlacementOmissions) || observed.privatePlacementOmissions > 0)) {
      throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode === 'ITEM_REMOVE' && recipe.placementIds.some(id => !observed.placements.some(row => row.placementId === id))) {
      throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode === 'ITEM_UPDATE' && !observed.placements.some(row => row.placementId === recipe.placementId)) {
      throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode === 'ITEM_REORDER') {
      const groupPlacements = observed.placements.filter(row => row.groupId === recipe.groupId);
      const knownIds = new Set(groupPlacements.map(row => row.placementId));
      if (!groupPlacements.length || recipe.placementIdsInOrder.length !== groupPlacements.length
        || recipe.placementIdsInOrder.some(id => !knownIds.has(id))) throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode === 'ITEM_ADD') await this.assertCurrentItemActionSource(ctx, recipe);
  }

  private async assertCurrentItemActionSource(ctx: OperatorToolContext, recipe: Extract<OwnerItemActionInputV2, { mode: 'ITEM_ADD' }>) {
    if (!this.allowsRoadmap(recipe.sourceRoadmapId)) throw new Error('OUTSIDE_SCOPE');
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.readSnapshot(ctx); }
    catch { throw new Error('UNAVAILABLE'); }
    const source = snapshot.dataset.roadmaps.find(roadmap => roadmap.id === recipe.sourceRoadmapId
      && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
    const sourcePlacement = source?.placements.find(placement => placement.id === recipe.sourcePlacementId
      && placement.itemId === recipe.itemId && !placement.branchId && !placement.choiceMembership);
    if (!source || !sourcePlacement || !snapshot.dataset.items.some(item => item.id === recipe.itemId)) {
      throw new Error('STALE_PROPOSAL');
    }
    add(ctx.observedRefs, sourceRef('ROADMAP', recipe.sourceRoadmapId));
    add(ctx.observedRefs, sourceRef('ITEM', recipe.itemId));
  }

  private async prepareEdit(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'prepare_remove_placements' | 'prepare_rename_title' | 'prepare_reorder_placements' }>,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>, reserveOwnerRead: () => Promise<void>) {
    const mode: OwnerEditOperationV1 = call.name === 'prepare_remove_placements' ? 'REMOVE_PLACEMENTS'
      : call.name === 'prepare_rename_title' ? 'RENAME_TITLE' : 'REORDER_PLACEMENTS';
    if (!ctx.ownerEditOperations?.includes(mode) || ctx.editTarget
      && (ctx.editTarget.planId !== call.args.planId || ctx.editTarget.expectedRevision !== call.args.expectedRevision)) throw new Error('OUTSIDE_SCOPE');
    const observed = await this.readOwnedRoadmap(ctx, call.args.planId, call.args.expectedRevision, reserveOwnerRead);
    const recipe = { commandId: stableOwnerCommandId(ctx.taskId, ctx.nextProposalRevision), mode, ...call.args } as OwnerRecipe;
    this.assertObservedEditRecipe(ctx, recipe as Extract<OwnerRecipe, { mode: OwnerEditOperationV1 }>);
    const request = ownerPrepareRequestSchema.parse({ taskId: ctx.taskId, operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision),
      proposalRevision: ctx.nextProposalRevision, expectedControlEpoch: ctx.ownerControlEpoch, recipe });
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: call });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    const prepared = this.projectPreparedEdit(ctx, request, proposal);
    const candidateId = randomUUID();
    ctx.editCandidates ??= {};
    ctx.editCandidates[candidateId] = prepared;
    const refs = [sourceRef('MY_ROADMAP', call.args.planId)];
    if (prepared.preview.kind !== 'EDIT_OWNED_ROADMAP') throw new Error('UNKNOWN_OUTCOME');
    return { prepared, observation: observation('data', { kind: 'EDIT_OWNED_ROADMAP', operation: mode,
      title: prepared.preview.title, revision: observed.revision, noOp: prepared.preview.operation.kind === 'REMOVE_PLACEMENTS'
        ? false : prepared.preview.operation.noOp }, refs, { candidateId }) };
  }

  private async readOwnedRoadmap(ctx: OperatorToolContext, planId: string, expectedRevision: number,
    reserveOwnerRead: () => Promise<void>): Promise<ObservedOwnedRoadmap> {
    const cached = ctx.observedOwnedRoadmaps?.[planId];
    if (cached?.complete && cached.revision === expectedRevision && Number.isSafeInteger(cached.privatePlacementOmissions)) return cached;
    const placements: ObservedOwnedPlacement[] = [];
    let cursor: string | undefined;
    let fingerprint: number | string | undefined;
    let privatePlacementOmissions = 0;
    for (let pageNumber = 0; pageNumber < MAX_OWNER_READ_PAGES; pageNumber += 1) {
      await reserveOwnerRead();
      let page: Awaited<ReturnType<RemoteOwnerClient['getUserRoadmapReadPage']>>;
      try {
        const query: AgentRoadmapDetailQueryV1 = { version: 1, limit: 20, ...(cursor ? { cursor } : {}) };
        page = await this.owner.getUserRoadmapReadPage(ctx.actorId, planId, { traceId: ctx.traceId }, query);
      } catch { throw new Error('UNAVAILABLE'); }
      if (page.status !== 'OK' && page.status !== 'NO_MATCH') {
        throw new Error(page.status === 'STALE' ? 'STALE_PROPOSAL' : page.status === 'DENIED' ? 'OUTSIDE_SCOPE' : 'UNAVAILABLE');
      }
      const rootObserved = page.provenance.owner === 'LEARNING' && page.provenance.exportDisposition === 'OWNER_SCOPED_READ'
        && page.provenance.entityRefs.some(ref => ref.kind === 'MY_ROADMAP' && ref.id === planId);
      if (!rootObserved || page.provenance.roadmapRevision !== expectedRevision
        || fingerprint !== undefined && fingerprint !== page.provenance.revisionOrFingerprint) throw new Error('STALE_PROPOSAL');
      fingerprint = page.provenance.revisionOrFingerprint;
      if (page.status === 'OK') {
        placements.push(...page.data.map(row => ({ placementId: row.placementId, itemId: row.itemRef.id,
          itemTitle: row.itemTitle, groupId: row.group.id, groupTitle: row.group.title, order: row.order })));
        privatePlacementOmissions = Math.max(privatePlacementOmissions, page.omissions.reduce((count, omission) =>
          omission.reason === 'PRIVATE_FIELDS' ? Math.max(count, omission.count ?? 1) : count, 0));
      }
      if (page.complete) break;
      if (!page.nextCursor || pageNumber === MAX_OWNER_READ_PAGES - 1) throw new Error('QUOTA_EXCEEDED');
      cursor = page.nextCursor;
    }
    if (fingerprint === undefined) throw new Error('STALE_PROPOSAL');
    const result: ObservedOwnedRoadmap = { revision: expectedRevision, complete: true, placements, privatePlacementOmissions };
    ctx.observedOwnedRoadmaps ??= {};
    ctx.observedOwnedRoadmaps[planId] = result;
    add(ctx.observedRefs, sourceRef('MY_ROADMAP', planId));
    return result;
  }

  private assertObservedEditRecipe(ctx: OperatorToolContext, recipe: Extract<OwnerRecipe, { mode: OwnerEditOperationV1 }>) {
    const observed = ctx.observedOwnedRoadmaps?.[recipe.planId];
    if (!ctx.ownerEditOperations?.includes(recipe.mode) || !observed?.complete || observed.revision !== recipe.expectedRevision
      || !ctx.observedRefs.includes(sourceRef('MY_ROADMAP', recipe.planId))
      || ctx.editTarget && (ctx.editTarget.planId !== recipe.planId || ctx.editTarget.expectedRevision !== recipe.expectedRevision)) {
      throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode !== 'RENAME_TITLE' && (!Number.isSafeInteger(observed.privatePlacementOmissions) || observed.privatePlacementOmissions > 0)) {
      throw new Error('OUTSIDE_SCOPE');
    }
    const placements = observed.placements;
    if (recipe.mode === 'REMOVE_PLACEMENTS' && recipe.placementIds.some(id => !placements.some(row => row.placementId === id))) {
      throw new Error('OUTSIDE_SCOPE');
    }
    if (recipe.mode === 'REORDER_PLACEMENTS') {
      const groupPlacements = placements.filter(row => row.groupId === recipe.groupId);
      const knownIds = new Set(groupPlacements.map(row => row.placementId));
      if (!groupPlacements.length || recipe.placementIdsInOrder.length !== groupPlacements.length
        || recipe.placementIdsInOrder.some(id => !knownIds.has(id))) throw new Error('INVALID_INPUT');
    }
  }

  private projectPreparedEdit(ctx: OperatorToolContext, request: OwnerPrepareRequest,
    proposal: Awaited<ReturnType<RemoteOwnerClient['prepare']>>): RemotePreparedEdit {
    const recipe = request.recipe;
    if (recipe.mode === 'EDIT_COMPOSED_STRUCTURE') {
      if (proposal.taskId !== request.taskId || proposal.operationId !== request.operationId
        || proposal.proposalRevision !== request.proposalRevision || proposal.controlEpoch !== request.expectedControlEpoch
        || proposal.commandId !== recipe.commandId || proposal.recipeHash !== serviceBodyHash(recipe)
        || proposal.preview.kind !== 'EDIT_COMPOSED_STRUCTURE' || proposal.preview.planId !== recipe.planId
        || proposal.preview.sourceRevision !== recipe.expectedRevision
        || proposal.preview.sourceDocumentHash !== recipe.sourceDocumentHash
        || !ctx.ownerEditOperations?.includes('EDIT_COMPOSED_STRUCTURE')) throw new Error('UNKNOWN_OUTCOME');
      return {
        operationId: proposal.operationId, proposalRevision: proposal.proposalRevision, controlEpoch: proposal.controlEpoch,
        commandId: proposal.commandId, recipe: recipe as Extract<OwnerRecipe, { mode: OwnerStructureEditRecipeV3['mode'] }>,
        recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash, sourceFingerprint: proposal.sourceFingerprint,
        documentHash: proposal.documentHash, initStateHash: proposal.initStateHash, preview: proposal.preview,
      };
    }
    if (recipe.mode === 'SKILLS' || recipe.mode === 'COMPOSED_ROADMAP' || recipe.mode === 'ADD_SKILL' || recipe.mode === 'ARCHIVE'
      || proposal.taskId !== request.taskId || proposal.operationId !== request.operationId
      || proposal.proposalRevision !== request.proposalRevision || proposal.controlEpoch !== request.expectedControlEpoch
      || proposal.commandId !== recipe.commandId || proposal.recipeHash !== serviceBodyHash(recipe)
      || proposal.preview.kind !== 'EDIT_OWNED_ROADMAP' || proposal.preview.planId !== recipe.planId
      || proposal.preview.revision !== recipe.expectedRevision || proposal.preview.operation.kind !== recipe.mode
      || !ctx.ownerEditOperations?.includes(recipe.mode)) throw new Error('UNKNOWN_OUTCOME');
    return { operationId: proposal.operationId, proposalRevision: proposal.proposalRevision, controlEpoch: proposal.controlEpoch,
      commandId: proposal.commandId, recipe: recipe as Extract<OwnerRecipe, { mode: OwnerEditOperationV1 | OwnerItemActionV2['mode'] }>,
      recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash, sourceFingerprint: proposal.sourceFingerprint,
      documentHash: proposal.documentHash, initStateHash: proposal.initStateHash, preview: proposal.preview };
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
      || call.args.roadmapIds.some((id, index) => id !== roadmapIds[index] || !this.allowsRoadmap(id))
      || serviceBodyHash([...new Set(call.args.excludedCanonicalItemIds ?? [])].sort())
        !== serviceBodyHash(request.recipe.excludedCanonicalItemIds ?? [])
      || call.args.title !== undefined && call.args.title !== request.recipe.title) throw new Error('UNKNOWN_OUTCOME');

    if (pending.origin === 'MANUAL' || pending.origin === 'EXPLICIT_RENAME') {
      const snapshot = await this.snapshot(ctx);
      if (call.args.roadmapIds.some(id => !publicSkill(snapshot, id))
        || (await buildCareerSkillComposition(snapshot.dataset, request.recipe.skills)).fingerprint !== request.recipe.sourceFingerprint) {
        throw new Error('STALE_PROPOSAL');
      }
    }
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPrepared(ctx, request, call.args.roadmapIds, proposal);
  }

  async prepareSkills(ctx: OperatorToolContext, roadmapIds: string[], title: string | undefined,
    persistOwnerPrepare: (pending: PendingOwnerPrepare) => Promise<void>,
    expectedFingerprints?: Record<string, string>, excludedCanonicalItemIds?: string[]): Promise<OperatorObservation> {
    if (!Array.isArray(roadmapIds) || roadmapIds.length < 1 || roadmapIds.length > 3
      || new Set(roadmapIds).size !== roadmapIds.length) throw new Error('INVALID_INPUT');
    if (!roadmapIds.every(id => this.allowsRoadmap(id))) throw new Error('OUTSIDE_SCOPE');
    const snapshot = await this.snapshot(ctx);
    if (expectedFingerprints && roadmapIds.some(id => {
      const roadmap = publicSkill(snapshot, id);
      return !roadmap || expectedFingerprints[id] !== skillSnapshotFingerprint(snapshot, roadmap);
    })) return observation('needs-input', undefined, [], { reason: 'STALE_PROPOSAL' });
    const observedItems = ctx.observedSkillItems ??= {};
    const observedSnapshots = ctx.observedSkillSnapshots ??= {};
    const skills = roadmapIds.map((id) => {
      const roadmap = publicSkill(snapshot, id);
      if (!roadmap) throw new Error('OUTSIDE_SCOPE');
      observedSnapshots[id] = skillSnapshotFingerprint(snapshot, roadmap);
      observedItems[id] = unique(roadmap.placements.map(row => row.itemId)
        .filter(itemId => snapshot.dataset.items.some(item => item.id === itemId)));
      return { id: safeSelectionId(id), label: roadmap.title, priority: 'UNSPECIFIED' as const,
        catalogRef: { kind: 'ROADMAP' as const, id } };
    });
    const composition = await buildCareerSkillComposition(snapshot.dataset, skills);
    const recipe = { commandId: stableOwnerId(ctx.taskId, ctx.nextProposalRevision, 'command'), mode: 'SKILLS' as const,
      title: title ?? text(`Lộ trình ${skills.map((skill) => skill.label).join(' · ')}`, 200), skills,
      sourceFingerprint: composition.fingerprint, ...(excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds } : {}) };
    const request = ownerPrepareRequestSchema.parse({ taskId: ctx.taskId,
      operationId: stableOwnerOperationId(ctx.taskId, ctx.nextProposalRevision),
      proposalRevision: ctx.nextProposalRevision, expectedControlEpoch: ctx.ownerControlEpoch, recipe });
    const args = { roadmapIds, ...(title === undefined ? {} : { title }),
      ...(excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds } : {}) };
    await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args,
      origin: expectedFingerprints ? 'EXPLICIT_RENAME' : 'MANUAL' });
    const proposal = await this.owner.prepare(request, { traceId: ctx.traceId });
    return this.projectPrepared(ctx, request, roadmapIds, proposal);
  }

  private async search(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'search_skills' }>): Promise<OperatorObservation> {
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.readSnapshot(ctx); }
    catch { return observation('unavailable', undefined, [], { reason: 'UNAVAILABLE' }); }
    return this.searchSnapshot(ctx, call, snapshot);
  }

  private searchSnapshot(ctx: OperatorToolContext, call: Extract<ToolCall, { name: 'search_skills' }>,
    snapshot: RoadmapCatalogSnapshot): OperatorObservation {
    const publicIds = snapshot.dataset.roadmaps
      .filter(roadmap => this.allowsRoadmap(roadmap.id) && roadmap.kind === 'SKILL_BASED'
        && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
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
      if (!roadmap || !this.allowsRoadmap(roadmap.id)) return [];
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
    if (!selection || !this.allowsRoadmap(roadmapId)) return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    let snapshot: RoadmapCatalogSnapshot;
    try { snapshot = await this.readSnapshot(ctx); }
    catch { return observation('unavailable', undefined, [sourceRef('ROADMAP', roadmapId)], { reason: 'UNAVAILABLE' }); }
    const roadmap = publicSkill(snapshot, roadmapId);
    if (!roadmap) {
      invalidateSkillRead(ctx, snapshot, [roadmapId]);
      return observation('unavailable', undefined, [sourceRef('ROADMAP', roadmapId)], { reason: 'UNAVAILABLE' });
    }
    const { roadmap: data, ids, itemIds, nextPage, truncated } = projectSkill(snapshot, roadmap, call.args.page ?? 1, call.args.limit ?? 8);
    if (!data.itemTotal) return observation('unsupported', { roadmapId, reason: 'No public Items are available for this Skill' }, [sourceRef('ROADMAP', roadmapId)], { reason: 'OUTSIDE_SCOPE' });
    ctx.observedSkillSnapshots ??= {};
    ctx.observedSkillItems ??= {};
    const fingerprint = skillSnapshotFingerprint(snapshot, roadmap);
    const priorFingerprint = ctx.observedSkillSnapshots[roadmapId];
    if ((!priorFingerprint && ctx.readSkills.includes(roadmapId)) || priorFingerprint && priorFingerprint !== fingerprint) {
      invalidateSkillRead(ctx, snapshot, [roadmapId]);
      return observation('needs-input', { reason: 'Skill content changed; search and select it again before rereading' }, [sourceRef('ROADMAP', roadmapId)], { reason: 'STALE_PROPOSAL' });
    }
    ctx.observedSkillSnapshots[roadmapId] = fingerprint;
    add(ctx.readSkills, roadmapId);
    // Validate the entire native Skill server-side; disclosure of child nodes is optional.
    ctx.observedSkillItems[roadmapId] = itemIds;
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
    try { snapshot = await this.readSnapshot(ctx); }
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
      if (roadmap && this.allowsRoadmap(roadmapId) && roadmap.placements.some(placement => placement.itemId === id)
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
    if (selections.some(selection => !selection) || !call.args.roadmapIds.every(id => this.allowsRoadmap(id))) {
      return observation('denied', undefined, [], { reason: 'OUTSIDE_SCOPE' });
    }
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
      const excludedCanonicalItemIds = [...new Set(call.args.excludedCanonicalItemIds ?? [])].sort();
      const recipe = { commandId: stableOwnerId(ctx.taskId, ctx.nextProposalRevision, 'command'), mode: 'SKILLS' as const,
        title: call.args.title ?? text(`Lộ trình ${skills.slice(0, 3).map(skill => skill.label).join(' · ')}`, 200),
        skills, sourceFingerprint: composition.fingerprint,
        ...(excludedCanonicalItemIds.length ? { excludedCanonicalItemIds } : {}) };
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
    const itemPruning = proposal.preview.itemPruning;
    const removed = itemPruning?.removedItems.map(item => item.itemId).sort() ?? [];
    if (serviceBodyHash(removed) !== serviceBodyHash(recipe.excludedCanonicalItemIds ?? [])
      || removed.some(id => proposal.preview.kind === 'SKILLS' && proposal.preview.publicSources.itemIds.includes(id))) {
      throw new Error('UNKNOWN_OUTCOME');
    }
    const prepared: RemotePreparedSkills = { operationId: proposal.operationId, proposalRevision: proposal.proposalRevision,
      controlEpoch: proposal.controlEpoch, commandId: proposal.commandId, recipe, recipeHash: proposal.recipeHash,
      effectiveHash: proposal.effectiveHash, sourceFingerprint: proposal.sourceFingerprint, documentHash: proposal.documentHash,
      initStateHash: proposal.initStateHash, projection: { title: proposal.preview.title, document: proposal.preview.document,
        ...(itemPruning ? { itemPruning } : {}) },
      publicSources: proposal.preview.publicSources, gaps: proposal.preview.gaps };
    if (prepared.gaps.length || !prepared.publicSources.itemIds.length) {
      return observation(prepared.gaps.length ? 'needs-input' : 'unsupported', { gaps: prepared.gaps.map(gap => ({ skillId: gap.skillId, status: gap.status })) },
        prepared.publicSources.roadmapIds.map(id => sourceRef('ROADMAP', id)), { reason: prepared.gaps.length ? 'OUTSIDE_SCOPE' : 'UNAVAILABLE' });
    }
    if (prepared.projection.title !== recipe.title
      || serviceBodyHash([...prepared.publicSources.roadmapIds].sort()) !== serviceBodyHash([...roadmapIds].sort())
      || prepared.publicSources.itemIds.some(id => !roadmapIds.some(roadmapId => ctx.observedSkillItems?.[roadmapId]?.includes(id)))) {
      return observation('needs-input', { reason: 'Selected Skill content changed; reread the scope before preview' }, [], { reason: 'STALE_PROPOSAL' });
    }
    const candidateId = randomUUID();
    ctx.candidates[candidateId] = prepared;
    const refs = prepared.publicSources.roadmapIds.map(id => sourceRef('ROADMAP', id));
    return observation('data', { title: prepared.projection.title, skillRoadmapIds: roadmapIds,
      itemCount: prepared.publicSources.itemIds.length, gapCount: prepared.gaps.length,
      ...(itemPruning ? { itemPruning } : {}) }, refs, { candidateId });
  }
}
