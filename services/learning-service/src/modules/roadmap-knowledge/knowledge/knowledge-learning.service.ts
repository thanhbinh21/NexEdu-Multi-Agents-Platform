import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { expandKnowledgeGraph, knowledgeTechnologyMatchesTrack } from '@lms/types';
import type {
  CreateKnowledgeLearningPathInput,
  CreateKnowledgeReviewInput,
  KnowledgeLearningPathDto,
  KnowledgeLearningPathExpansion,
  KnowledgeLearningPathItem,
  KnowledgeRelationship,
  KnowledgeReviewAttemptDto,
  KnowledgeReviewQuestionSnapshot,
  UpdateKnowledgeLearningPathInput,
} from '@lms/types';
import { validateKnowledgeLearningPathCreateInput, validateKnowledgeReviewInput } from '@lms/types';
import type { KnowledgeNodeView } from '@lms/types';
import type { KnowledgeGraphSnapshot } from '../clients/course-knowledge-client.js';
import type { Prisma } from '../../../generated/prisma/index.js';
import { getKnowledgeGraphSnapshot } from '../clients/course-knowledge-client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

type Row = Record<string, any>;
type UnitRef = { nodeId: string; title: string; contexts: string[] };
type MissingPrerequisite = { nodeId: string; title: string; requiredByUnitIds: string[] };

export class KnowledgeLearningError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); this.name = 'KnowledgeLearningError'; }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function refs(value: unknown): UnitRef[] {
  if (!Array.isArray(value) || value.length > 200) return [];
  const result: UnitRef[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.nodeId !== 'string' || typeof item.title !== 'string'
      || !Array.isArray(item.contexts) || item.contexts.some((context) => typeof context !== 'string')) return [];
    result.push({ nodeId: item.nodeId, title: item.title, contexts: item.contexts as string[] });
  }
  return result;
}

function stringRecord(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

function prerequisiteMatchesTrack(edge: KnowledgeRelationship, graph: KnowledgeGraphSnapshot, technology: string | null): boolean {
  if (!technology) return false;
  const node = graphNode(graph, edge.targetId);
  const tags = edge.technologies?.length ? edge.technologies : node?.technologies ?? [];
  return knowledgeTechnologyMatchesTrack(technology, tags);
}

function graphNode(graph: KnowledgeGraphSnapshot, id: string): KnowledgeNodeView | undefined {
  return graph.nodes.find((node) => node.id === id);
}

function currentGraphNode(graph: KnowledgeGraphSnapshot, id: string): KnowledgeNodeView {
  const node = graphNode(graph, id);
  if (!node) throw new KnowledgeLearningError(404, 'Knowledge node is not in the current published graph');
  return node;
}

function snapshotNode(graph: KnowledgeGraphSnapshot, id: string): KnowledgeNodeView {
  const node = graphNode(graph, id);
  if (!node) throw new KnowledgeLearningError(409, 'Pinned knowledge snapshot is unavailable; keep the saved path and reload');
  return node;
}

function missingPrerequisites(graph: KnowledgeGraphSnapshot, selectedIds: string[], missingIds: string[]): MissingPrerequisite[] {
  const selected = new Set(selectedIds);
  return missingIds.flatMap((nodeId) => {
    const prerequisite = graphNode(graph, nodeId);
    if (!prerequisite) return [];
    const requiredByUnitIds = [...new Set(graph.relationships
      .filter((edge) => edge.type === 'Requires' && edge.targetId === nodeId && selected.has(edge.sourceId))
      .map((edge) => edge.sourceId))];
    return [{ nodeId, title: prerequisite.title, requiredByUnitIds }];
  });
}

function calculateMissingPrerequisiteIds(graph: KnowledgeGraphSnapshot, unitIds: string[], technology: string | null): string[] {
  const selected = new Set(unitIds);
  const missing = new Set<string>();
  for (const unitId of unitIds) {
    const required = graph.relationships.filter((edge) => edge.type === 'Requires' && edge.sourceId === unitId);
    for (const edge of required.filter((item) => !item.prerequisiteGroup)) {
      if (!selected.has(edge.targetId)) missing.add(edge.targetId);
    }
    const groups = new Map<string, typeof required>();
    for (const edge of required.filter((item) => item.prerequisiteGroup)) {
      const group = edge.prerequisiteGroup!;
      groups.set(group, [...(groups.get(group) ?? []), edge]);
    }
    for (const edges of groups.values()) {
      if (edges.some((edge) => selected.has(edge.targetId))) continue;
      const candidate = edges.find((edge) => prerequisiteMatchesTrack(edge, graph, technology)) ?? edges[0];
      if (candidate) missing.add(candidate.targetId);
    }
  }
  return [...missing];
}

function makeItems(graph: KnowledgeGraphSnapshot, ids: string[], contexts: Record<string, string[]> = {}): UnitRef[] {
  return ids.map((nodeId) => {
    const unit = currentGraphNode(graph, nodeId);
    if (unit.kind !== 'UNIT') throw new KnowledgeLearningError(400, `Path item ${nodeId} is not a Knowledge Unit`);
    return { nodeId, title: unit.title, contexts: [...new Set(contexts[nodeId] ?? ['Manually selected'])] };
  });
}

function graphExpansion(
  graph: KnowledgeGraphSnapshot,
  entryNodeId: string,
  technology: string | null,
  includeOptional: boolean,
  selectedChoices: Record<string, string>,
): KnowledgeLearningPathExpansion {
  const entry = currentGraphNode(graph, entryNodeId);
  let expansion: ReturnType<typeof expandKnowledgeGraph>;
  try {
    expansion = expandKnowledgeGraph(graph.nodes, graph.relationships, entry.id, {
      ...(technology ? { technology } : {}), includeOptional, choices: selectedChoices,
    });
  } catch (error) {
    throw new KnowledgeLearningError(400, error instanceof Error ? error.message : 'Knowledge expansion selection is invalid');
  }
  const units = makeItems(graph, expansion.unitIds, expansion.contexts).map((item, index) => ({
    ...item, graphRevision: graph.graphRevision, order: index,
  }));
  const choiceViews = expansion.choices.map((choice) => ({
    parentId: choice.parentId,
    group: choice.group,
    required: choice.required,
    options: choice.options.flatMap((id) => {
      const node = graphNode(graph, id);
      return node ? [{ nodeId: node.id, title: node.title, technologies: node.technologies }] : [];
    }),
    selectedNodeId: choice.selected,
  }));
  return {
    entryNodeId,
    graphRevision: graph.graphRevision,
    technology,
    includeOptional,
    selectedChoices: Object.fromEntries(choiceViews.flatMap((choice) => choice.selectedNodeId ? [[`${choice.parentId}:${choice.group}`, choice.selectedNodeId]] : [])),
    units,
    missingPrerequisites: missingPrerequisites(graph, expansion.unitIds, expansion.missingPrerequisites),
    choices: choiceViews,
  };
}

function assertRequiredChoicesResolved(expansion: KnowledgeLearningPathExpansion): void {
  if (expansion.choices.some((choice) => choice.required && !choice.selectedNodeId)) {
    throw new KnowledgeLearningError(400, 'Choose a technology option for each required alternative before saving the path');
  }
}

function reviewQuestion(graph: KnowledgeGraphSnapshot, unitNodeId: string, graphRevision: number, questionId: string): KnowledgeReviewQuestionSnapshot {
  const unit = snapshotNode(graph, unitNodeId);
  if (unit.kind !== 'UNIT' || !unit.content) throw new KnowledgeLearningError(404, 'Published Unit content is unavailable');
  const question = unit.content.reviewQuestions.find((candidate) => candidate.id === questionId);
  if (!question) throw new KnowledgeLearningError(404, 'Review question is not in the pinned Unit content');
  return {
    questionId: question.id,
    unitNodeId,
    graphRevision,
    prompt: question.prompt,
    answer: question.answer,
    explanation: question.explanation,
    ...(question.options ? { options: question.options } : {}),
    ...(question.correctOption === undefined ? {} : { correctOption: question.correctOption }),
    coreIdeaIds: question.coreIdeaIds,
  };
}

function attemptDto(row: Row, replayed?: boolean): KnowledgeReviewAttemptDto & { replayed?: boolean } {
  return {
    id: row.id,
    pathId: row.pathId ?? null,
    pathRevision: row.pathRevision ?? null,
    graphRevision: row.graphRevision,
    unitNodeId: row.unitNodeId,
    questionId: row.questionId,
    question: row.questionSnapshot as KnowledgeReviewQuestionSnapshot,
    selectedOption: row.selectedOption ?? null,
    reflection: row.reflection ?? null,
    correct: row.correct ?? null,
    kind: 'SELF_CHECK',
    authority: 'SELF_REPORTED',
    affectsMastery: false,
    attemptedAt: row.attemptedAt instanceof Date ? row.attemptedAt.toISOString() : String(row.attemptedAt),
    ...(replayed === undefined ? {} : { replayed }),
  };
}

function parsePathRow(value: unknown): Row {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.ownerId !== 'string'
    || typeof value.title !== 'string' || !Number.isSafeInteger(value.graphRevision)
    || !Number.isSafeInteger(value.revision) || !['ACTIVE', 'ARCHIVED'].includes(String(value.status))) {
    throw new KnowledgeLearningError(409, 'Saved Knowledge Path is unavailable; history is retained');
  }
  if (refs(value.unitRefs).length === 0) throw new KnowledgeLearningError(409, 'Saved Knowledge Path contains no available Unit references');
  return value;
}

function normalizedUpdate(value: unknown): UpdateKnowledgeLearningPathInput {
  if (!isRecord(value) || Object.keys(value).some((key) => ![
    'expectedRevision', 'expectedGraphRevision', 'title', 'technology', 'includeOptional', 'selectedChoices', 'rebuildFromEntry', 'orderedUnitIds', 'resumeUnitNodeId',
  ].includes(key))) throw new KnowledgeLearningError(400, 'Knowledge Path update is malformed');
  if (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 1) throw new KnowledgeLearningError(400, 'expectedRevision must be positive');
  if (value.expectedGraphRevision !== undefined && (!Number.isSafeInteger(value.expectedGraphRevision) || Number(value.expectedGraphRevision) < 1)) throw new KnowledgeLearningError(400, 'expectedGraphRevision must be positive');
  if (value.title !== undefined && (typeof value.title !== 'string' || !value.title.trim() || value.title.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(value.title))) throw new KnowledgeLearningError(400, 'title is invalid');
  if (value.technology !== undefined && value.technology !== null && (typeof value.technology !== 'string' || value.technology.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(value.technology))) throw new KnowledgeLearningError(400, 'technology is invalid');
  if (value.includeOptional !== undefined && typeof value.includeOptional !== 'boolean') throw new KnowledgeLearningError(400, 'includeOptional must be boolean');
  if (value.rebuildFromEntry !== undefined && typeof value.rebuildFromEntry !== 'boolean') throw new KnowledgeLearningError(400, 'rebuildFromEntry must be boolean');
  if (value.selectedChoices !== undefined && (!isRecord(value.selectedChoices) || Object.values(value.selectedChoices).some((choice) => typeof choice !== 'string'))) throw new KnowledgeLearningError(400, 'selectedChoices is invalid');
  if (value.orderedUnitIds !== undefined && (!Array.isArray(value.orderedUnitIds) || value.orderedUnitIds.length < 1 || value.orderedUnitIds.length > 200
    || value.orderedUnitIds.some((id) => typeof id !== 'string') || new Set(value.orderedUnitIds).size !== value.orderedUnitIds.length)) throw new KnowledgeLearningError(400, 'orderedUnitIds is invalid');
  if (value.resumeUnitNodeId !== undefined && value.resumeUnitNodeId !== null && typeof value.resumeUnitNodeId !== 'string') throw new KnowledgeLearningError(400, 'resumeUnitNodeId is invalid');
  if (value.orderedUnitIds !== undefined && value.rebuildFromEntry) throw new KnowledgeLearningError(400, 'Choose explicit Unit replacement or entry expansion, not both');
  if (value.selectedChoices !== undefined && !value.rebuildFromEntry) throw new KnowledgeLearningError(400, 'Rebuild from the entry to apply alternative choices');
  return value as unknown as UpdateKnowledgeLearningPathInput;
}

function validateReview(value: unknown, path = false): CreateKnowledgeReviewInput & { expectedPathRevision?: number; unitNodeId?: string } {
  const base = isRecord(value) && path ? {
    idempotencyKey: value.idempotencyKey, graphRevision: value.graphRevision, questionId: value.questionId,
    ...(value.selectedOption === undefined ? {} : { selectedOption: value.selectedOption }),
    ...(value.reflection === undefined ? {} : { reflection: value.reflection }),
  } : value;
  const parsed = validateKnowledgeReviewInput(base);
  if (!parsed.success) throw new KnowledgeLearningError(400, parsed.message);
  if (path) {
    if (!isRecord(value) || !Number.isSafeInteger(value.expectedPathRevision) || Number(value.expectedPathRevision) < 1
      || typeof value.unitNodeId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value.unitNodeId)) {
      throw new KnowledgeLearningError(400, 'Path review context is invalid');
    }
    return { ...parsed.data, expectedPathRevision: Number(value.expectedPathRevision), unitNodeId: value.unitNodeId };
  }
  return parsed.data;
}

@Injectable()
export class KnowledgeLearningService {
  constructor(private readonly prisma: PrismaService) {}

  async expand(rawInput: unknown): Promise<KnowledgeLearningPathExpansion> {
    if (!isRecord(rawInput) || Object.keys(rawInput).some((key) => !['graphRevision', 'entryNodeId', 'technology', 'includeOptional', 'selectedChoices', 'orderedUnitIds'].includes(key))) {
      throw new KnowledgeLearningError(400, 'Knowledge expansion request is malformed');
    }
    if (rawInput.graphRevision !== undefined && (!Number.isSafeInteger(rawInput.graphRevision) || Number(rawInput.graphRevision) < 1)) throw new KnowledgeLearningError(400, 'graphRevision must be a positive integer');
    const requestedGraphRevision = rawInput.graphRevision === undefined ? undefined : Number(rawInput.graphRevision);
    const graph = await getKnowledgeGraphSnapshot(requestedGraphRevision);
    if (requestedGraphRevision !== undefined && requestedGraphRevision !== graph.graphRevision) throw new KnowledgeLearningError(409, 'Pinned knowledge graph is unavailable; reload before expanding');
    if (rawInput.entryNodeId !== undefined && typeof rawInput.entryNodeId !== 'string') throw new KnowledgeLearningError(400, 'entryNodeId is invalid');
    if (rawInput.technology !== undefined && rawInput.technology !== null && (typeof rawInput.technology !== 'string' || rawInput.technology.trim().length > 120)) throw new KnowledgeLearningError(400, 'technology is invalid');
    if (rawInput.includeOptional !== undefined && typeof rawInput.includeOptional !== 'boolean') throw new KnowledgeLearningError(400, 'includeOptional must be boolean');
    const choices = rawInput.selectedChoices === undefined ? {} : stringRecord(rawInput.selectedChoices);
    if (rawInput.selectedChoices !== undefined && (!isRecord(rawInput.selectedChoices) || Object.keys(choices).length > 100
      || Object.keys(choices).length !== Object.keys(rawInput.selectedChoices).length
      || Object.keys(choices).some((key) => !key || key.length > 240 || choices[key]!.length > 160))) throw new KnowledgeLearningError(400, 'selectedChoices is invalid');
    const technology = typeof rawInput.technology === 'string' && rawInput.technology.trim() ? rawInput.technology.trim() : null;
    const includeOptional = rawInput.includeOptional === true;
    if (rawInput.entryNodeId !== undefined && rawInput.orderedUnitIds !== undefined) throw new KnowledgeLearningError(400, 'Choose a graph entry or explicit Unit list');
    if (rawInput.entryNodeId !== undefined) return graphExpansion(graph, rawInput.entryNodeId as string, technology, includeOptional, choices);
    if (!Array.isArray(rawInput.orderedUnitIds) || rawInput.orderedUnitIds.length < 1 || rawInput.orderedUnitIds.length > 200
      || rawInput.orderedUnitIds.some((id) => typeof id !== 'string') || new Set(rawInput.orderedUnitIds).size !== rawInput.orderedUnitIds.length) {
      throw new KnowledgeLearningError(400, 'Choose an entry node or a non-empty ordered Unit list');
    }
    const units = makeItems(graph, rawInput.orderedUnitIds as string[]).map((item, order) => ({ ...item, graphRevision: graph.graphRevision, order }));
    return { entryNodeId: null, graphRevision: graph.graphRevision, technology, includeOptional, selectedChoices: {}, units,
      missingPrerequisites: this.calculateMissingPrerequisites(graph, units.map((item) => item.nodeId), technology), choices: [] };
  }

  async createPath(userId: string, rawInput: unknown): Promise<KnowledgeLearningPathDto> {
    const parsed = validateKnowledgeLearningPathCreateInput(rawInput);
    if (!parsed.success) throw new KnowledgeLearningError(400, parsed.message);
    const input = parsed.data;
    const payloadHash = hash(input);
    const previous = await this.prisma.knowledgeLearningPath.findUnique({ where: { ownerId_createKey: { ownerId: userId, createKey: input.idempotencyKey } } }) as Row | null;
    if (previous) return this.replayPath(previous, userId, payloadHash);
    const graph = await getKnowledgeGraphSnapshot();
    if (input.graphRevision !== undefined && input.graphRevision !== graph.graphRevision) throw new KnowledgeLearningError(409, 'Knowledge graph changed; reload before creating a path');
    let expanded: KnowledgeLearningPathExpansion;
    if (input.entryNodeId) {
      expanded = graphExpansion(graph, input.entryNodeId, input.technology ?? null, input.includeOptional ?? false, input.selectedChoices ?? {});
    } else {
      const ids = input.orderedUnitIds!;
      const items = makeItems(graph, ids).map((item, order) => ({ ...item, graphRevision: graph.graphRevision, order }));
      expanded = { entryNodeId: null, graphRevision: graph.graphRevision, technology: input.technology ?? null,
        includeOptional: input.includeOptional ?? false, selectedChoices: {}, units: items,
        missingPrerequisites: this.calculateMissingPrerequisites(graph, ids, input.technology ?? null), choices: [] };
    }
    if (expanded.units.length === 0) throw new KnowledgeLearningError(400, 'The selected Knowledge entry does not contain any Units');
    if (input.entryNodeId) assertRequiredChoicesResolved(expanded);
    const data = {
      ownerId: userId, createKey: input.idempotencyKey, createPayloadHash: payloadHash, title: input.title,
      entryNodeId: expanded.entryNodeId, technology: expanded.technology, includeOptional: expanded.includeOptional,
      selectedChoices: expanded.selectedChoices as Prisma.InputJsonValue, graphRevision: expanded.graphRevision, revision: 1,
      status: 'ACTIVE', unitRefs: expanded.units.map(({ nodeId, title, contexts }) => ({ nodeId, title, contexts })) as Prisma.InputJsonValue,
      missingPrerequisites: expanded.missingPrerequisites as Prisma.InputJsonValue, resumeUnitNodeId: null,
    };
    try {
      const created = await this.prisma.knowledgeLearningPath.create({ data }) as Row;
      return this.toPathDto(created, graph, true);
    } catch (error) {
      if (isRecord(error) && error.code === 'P2002') {
        const raced = await this.prisma.knowledgeLearningPath.findUnique({ where: { ownerId_createKey: { ownerId: userId, createKey: input.idempotencyKey } } }) as Row | null;
        if (raced) return this.replayPath(raced, userId, payloadHash);
      }
      throw error;
    }
  }

  async listPaths(userId: string, status?: string): Promise<KnowledgeLearningPathDto[]> {
    if (status !== undefined && status !== 'ACTIVE' && status !== 'ARCHIVED') throw new KnowledgeLearningError(400, 'Path status filter is invalid');
    const rows = await this.prisma.knowledgeLearningPath.findMany({ where: { ownerId: userId, ...(status ? { status } : {}) }, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], take: 100 }) as Row[];
    return rows.map((row) => this.toPathDto(row));
  }

  async getPath(userId: string, id: string): Promise<KnowledgeLearningPathDto> {
    const row = await this.findOwnedPath(userId, id);
    const graph = await getKnowledgeGraphSnapshot(row.graphRevision);
    return this.toPathDto(row, graph, true);
  }

  async updatePath(userId: string, id: string, rawInput: unknown): Promise<KnowledgeLearningPathDto> {
    const input = normalizedUpdate(rawInput);
    const current = await this.findOwnedPath(userId, id);
    if (current.status !== 'ACTIVE') throw new KnowledgeLearningError(409, 'Resume the archived path before editing');
    if (current.revision !== input.expectedRevision) throw new KnowledgeLearningError(409, 'Path revision changed; reload before saving');
    let graph: KnowledgeGraphSnapshot | undefined;
    let unitRefs = refs(current.unitRefs);
    let missing = Array.isArray(current.missingPrerequisites) ? current.missingPrerequisites as MissingPrerequisite[] : [];
    let graphRevision = current.graphRevision;
    let selectedChoices = stringRecord(current.selectedChoices);
    const technology = input.technology === undefined ? current.technology : input.technology;
    const includeOptional = input.includeOptional === undefined ? current.includeOptional : input.includeOptional;
    const trackSelectionChanged = technology !== (current.technology ?? null) || includeOptional !== Boolean(current.includeOptional);
    if (current.entryNodeId && trackSelectionChanged && !input.rebuildFromEntry) {
      throw new KnowledgeLearningError(400, 'Preview and explicitly rebuild the path before applying technology or optional selection changes');
    }
    if (input.orderedUnitIds !== undefined || input.rebuildFromEntry) {
      const proposedIds = input.orderedUnitIds;
      // Ordinary path edits stay on the pinned graph, including adding Units from that revision.
      // Only explicit entry rebuild adopts the current published graph.
      graph = input.rebuildFromEntry ? await getKnowledgeGraphSnapshot() : await getKnowledgeGraphSnapshot(current.graphRevision);
      if (input.rebuildFromEntry) {
        if (input.expectedGraphRevision !== undefined && graph.graphRevision !== input.expectedGraphRevision) {
          throw new KnowledgeLearningError(409, 'Knowledge graph changed after preview; reload the preview before applying');
        }
        if (typeof current.entryNodeId !== 'string') throw new KnowledgeLearningError(400, 'A roleless custom path has no entry node to expand');
        const technologyChanged = input.technology !== undefined && input.technology !== current.technology;
        const choices = input.selectedChoices ?? (technologyChanged ? {} : selectedChoices);
        const expansion = graphExpansion(graph, current.entryNodeId, technology ?? null, includeOptional, choices);
        assertRequiredChoicesResolved(expansion);
        unitRefs = expansion.units.map(({ nodeId, title, contexts }) => ({ nodeId, title, contexts }));
        missing = expansion.missingPrerequisites;
        selectedChoices = expansion.selectedChoices;
        graphRevision = graph.graphRevision;
      } else {
        unitRefs = makeItems(graph, input.orderedUnitIds!);
        missing = this.calculateMissingPrerequisites(graph, input.orderedUnitIds!, technology ?? null);
        graphRevision = graph.graphRevision;
      }
    } else if (trackSelectionChanged) {
      graph = await getKnowledgeGraphSnapshot(current.graphRevision);
      missing = this.calculateMissingPrerequisites(graph, unitRefs.map((item) => item.nodeId), technology ?? null);
    }
    const previousResume = current.resumeUnitNodeId ?? null;
    const resumeUnitNodeId = input.resumeUnitNodeId === undefined
      ? (unitRefs.some((item) => item.nodeId === previousResume) ? previousResume : null)
      : input.resumeUnitNodeId;
    if (resumeUnitNodeId !== null && !unitRefs.some((item) => item.nodeId === resumeUnitNodeId)) throw new KnowledgeLearningError(400, 'resumeUnitNodeId must refer to a Unit in this path');
    const revision = input.expectedRevision + 1;
    if (!Number.isSafeInteger(revision)) throw new KnowledgeLearningError(409, 'Path revision limit reached');
    const result = await this.prisma.knowledgeLearningPath.updateMany({
      where: { id, ownerId: userId, status: 'ACTIVE', revision: input.expectedRevision },
      data: {
        ...(input.title === undefined ? {} : { title: input.title.trim() }),
        technology, includeOptional,
        selectedChoices: selectedChoices as Prisma.InputJsonValue,
        graphRevision, unitRefs: unitRefs as Prisma.InputJsonValue, missingPrerequisites: missing as Prisma.InputJsonValue,
        resumeUnitNodeId, revision,
      },
    });
    if (result.count !== 1) throw new KnowledgeLearningError(409, 'Path revision changed; reload before saving');
    const updated = await this.findOwnedPath(userId, id);
    graph ??= await getKnowledgeGraphSnapshot(updated.graphRevision);
    return this.toPathDto(updated, graph, true);
  }

  async archivePath(userId: string, id: string, expectedRevision: number): Promise<KnowledgeLearningPathDto> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new KnowledgeLearningError(400, 'expectedRevision must be positive');
    const current = await this.findOwnedPath(userId, id);
    if (current.status === 'ARCHIVED') return this.toPathDto(current);
    const update = await this.prisma.knowledgeLearningPath.updateMany({ where: { id, ownerId: userId, status: 'ACTIVE', revision: expectedRevision }, data: { status: 'ARCHIVED', revision: { increment: 1 } } });
    if (update.count !== 1) throw new KnowledgeLearningError(409, 'Path revision changed; reload before archiving');
    return this.toPathDto(await this.findOwnedPath(userId, id));
  }

  async getPathQuestions(userId: string, pathId: string, unitNodeId: string): Promise<KnowledgeReviewQuestionSnapshot[]> {
    const path = await this.findOwnedPath(userId, pathId);
    const item = refs(path.unitRefs).find((candidate) => candidate.nodeId === unitNodeId);
    if (!item) throw new KnowledgeLearningError(404, 'Unit is not in this learning path');
    return this.questions(unitNodeId, path.graphRevision);
  }

  async getUnitQuestions(unitNodeId: string): Promise<KnowledgeReviewQuestionSnapshot[]> {
    const graph = await getKnowledgeGraphSnapshot();
    return this.questionsFromGraph(graph, unitNodeId);
  }

  async recordPathReview(userId: string, pathId: string, rawInput: unknown): Promise<KnowledgeReviewAttemptDto & { replayed: boolean }> {
    const input = validateReview(rawInput, true);
    const path = await this.findOwnedPath(userId, pathId);
    const payloadHash = hash({ pathId, pathRevision: input.expectedPathRevision, graphRevision: input.graphRevision, unitNodeId: input.unitNodeId, questionId: input.questionId, selectedOption: input.selectedOption, reflection: input.reflection });
    const prior = await this.prisma.knowledgeReviewAttempt.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } } }) as Row | null;
    if (prior) return this.replayAttempt(prior, payloadHash);
    if (path.status !== 'ACTIVE' || path.revision !== input.expectedPathRevision || path.graphRevision !== input.graphRevision) throw new KnowledgeLearningError(409, 'Path or pinned graph changed; reload before reviewing');
    if (!refs(path.unitRefs).some((item) => item.nodeId === input.unitNodeId)) throw new KnowledgeLearningError(409, 'Unit is no longer in this path');
    const graph = await getKnowledgeGraphSnapshot(path.graphRevision);
    const question = reviewQuestion(graph, input.unitNodeId!, path.graphRevision, input.questionId);
    return this.createAttempt(userId, path.id, path.revision, question, input, payloadHash);
  }

  async recordUnitReview(userId: string, unitNodeId: string, rawInput: unknown): Promise<KnowledgeReviewAttemptDto & { replayed: boolean }> {
    const input = validateReview(rawInput);
    const payloadHash = hash({ unitNodeId, graphRevision: input.graphRevision, questionId: input.questionId, selectedOption: input.selectedOption, reflection: input.reflection });
    const prior = await this.prisma.knowledgeReviewAttempt.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } } }) as Row | null;
    if (prior) return this.replayAttempt(prior, payloadHash);
    const graph = await getKnowledgeGraphSnapshot();
    if (graph.graphRevision !== input.graphRevision) throw new KnowledgeLearningError(409, 'Knowledge graph changed; reload before reviewing');
    const node = currentGraphNode(graph, unitNodeId);
    if (node.kind !== 'UNIT') throw new KnowledgeLearningError(404, 'Knowledge Unit not found');
    const question = reviewQuestion(graph, unitNodeId, graph.graphRevision, input.questionId);
    return this.createAttempt(userId, null, null, question, input, payloadHash);
  }

  async listPathReviews(userId: string, pathId: string, unitNodeId?: string): Promise<KnowledgeReviewAttemptDto[]> {
    const path = await this.findOwnedPath(userId, pathId);
    const pathUnitIds = refs(path.unitRefs).map((item) => item.nodeId);
    if (unitNodeId && !pathUnitIds.includes(unitNodeId)) throw new KnowledgeLearningError(404, 'Unit is not in this learning path');
    const selectedUnitFilter = unitNodeId ? { unitNodeId } : { unitNodeId: { in: pathUnitIds } };
    const rows = await this.prisma.knowledgeReviewAttempt.findMany({ where: {
      userId,
      OR: [
        { pathId, ...(unitNodeId ? { unitNodeId } : {}) },
        { graphRevision: path.graphRevision, ...selectedUnitFilter },
      ],
    }, orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }], take: 100 }) as Row[];
    return rows.map((row) => attemptDto(row));
  }

  async listUnitReviews(userId: string, unitNodeId: string): Promise<KnowledgeReviewAttemptDto[]> {
    const rows = await this.prisma.knowledgeReviewAttempt.findMany({ where: { userId, unitNodeId }, orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }], take: 100 }) as Row[];
    return rows.map((row) => attemptDto(row));
  }

  private async questions(unitNodeId: string, graphRevision: number): Promise<KnowledgeReviewQuestionSnapshot[]> {
    const graph = await getKnowledgeGraphSnapshot(graphRevision);
    return this.questionsFromGraph(graph, unitNodeId);
  }

  private questionsFromGraph(graph: KnowledgeGraphSnapshot, unitNodeId: string): KnowledgeReviewQuestionSnapshot[] {
    const unit = currentGraphNode(graph, unitNodeId);
    if (unit.kind !== 'UNIT' || !unit.content) throw new KnowledgeLearningError(404, 'Knowledge Unit not found');
    return unit.content.reviewQuestions.map((question) => reviewQuestion(graph, unitNodeId, graph.graphRevision, question.id));
  }

  private calculateMissingPrerequisites(graph: KnowledgeGraphSnapshot, unitIds: string[], technology: string | null): MissingPrerequisite[] {
    return missingPrerequisites(graph, unitIds, calculateMissingPrerequisiteIds(graph, unitIds, technology));
  }

  private async createAttempt(
    userId: string,
    pathId: string | null,
    pathRevision: number | null,
    question: KnowledgeReviewQuestionSnapshot,
    input: CreateKnowledgeReviewInput,
    payloadHash: string,
  ): Promise<KnowledgeReviewAttemptDto & { replayed: boolean }> {
    if (input.selectedOption !== undefined && (!question.options || question.correctOption === undefined)) throw new KnowledgeLearningError(400, 'This question does not accept an objectively graded option');
    if (question.options && input.selectedOption !== undefined && input.selectedOption >= question.options.length) throw new KnowledgeLearningError(400, 'selectedOption is outside the available choices');
    const correct = question.correctOption !== undefined && input.selectedOption !== undefined
      ? question.correctOption === input.selectedOption
      : null;
    const data = {
      userId, pathId, pathRevision, graphRevision: question.graphRevision, unitNodeId: question.unitNodeId,
      questionId: question.questionId, questionSnapshot: question as unknown as Prisma.InputJsonValue,
      selectedOption: input.selectedOption ?? null, reflection: input.reflection ?? null, correct,
      idempotencyKey: input.idempotencyKey, payloadHash,
    };
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (pathId !== null) {
          await tx.$queryRaw<Array<{ id: string }>>`
            SELECT id
            FROM knowledge_learning_paths
            WHERE id = ${pathId} AND owner_id = ${userId}
            FOR UPDATE
          `;
          const current = await tx.knowledgeLearningPath.findFirst({ where: { id: pathId, ownerId: userId, status: 'ACTIVE' } }) as Row | null;
          if (!current || current.revision !== pathRevision || current.graphRevision !== question.graphRevision
            || !refs(current.unitRefs).some((item) => item.nodeId === question.unitNodeId)) {
            throw new KnowledgeLearningError(409, 'Path changed while recording review; reload before retrying');
          }
        }
        return tx.knowledgeReviewAttempt.create({ data });
      }) as Row;
      return { ...attemptDto(row), replayed: false };
    } catch (error) {
      if (isRecord(error) && error.code === 'P2002') {
        const prior = await this.prisma.knowledgeReviewAttempt.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } } }) as Row | null;
        if (prior) return this.replayAttempt(prior, payloadHash);
      }
      throw error;
    }
  }

  private replayAttempt(row: Row, payloadHash: string): KnowledgeReviewAttemptDto & { replayed: boolean } {
    if (row.payloadHash !== payloadHash) throw new KnowledgeLearningError(409, 'Idempotency key conflicts with another review answer');
    return { ...attemptDto(row), replayed: true };
  }

  private async replayPath(row: Row, userId: string, payloadHash: string): Promise<KnowledgeLearningPathDto> {
    if (row.ownerId !== userId || row.createPayloadHash !== payloadHash) throw new KnowledgeLearningError(409, 'Idempotency key conflicts with another learning path');
    const graph = await getKnowledgeGraphSnapshot(row.graphRevision);
    return this.toPathDto(row, graph, true);
  }

  private async findOwnedPath(userId: string, id: string): Promise<Row> {
    const row = await this.prisma.knowledgeLearningPath.findFirst({ where: { id, ownerId: userId } }) as Row | null;
    if (!row) throw new KnowledgeLearningError(404, 'Knowledge learning path not found');
    return parsePathRow(row);
  }

  private toPathDto(row: Row, graph?: KnowledgeGraphSnapshot, hydrate = false): KnowledgeLearningPathDto {
    const unitRefs = refs(row.unitRefs);
    const missing = Array.isArray(row.missingPrerequisites) ? row.missingPrerequisites as MissingPrerequisite[] : [];
    const items = unitRefs.map((item, order) => {
      const result: KnowledgeLearningPathItem = { nodeId: item.nodeId, graphRevision: row.graphRevision, order, title: item.title, contexts: item.contexts };
      if (hydrate && graph) {
        const node = snapshotNode(graph, item.nodeId);
        if (node.kind !== 'UNIT' || !node.content) throw new KnowledgeLearningError(409, 'Pinned Unit content is unavailable; history is retained');
        result.title = node.title;
        result.content = node.content;
        result.sources = node.sources;
      }
      return result;
    });
    return {
      id: row.id, ownerId: row.ownerId, title: row.title, entryNodeId: row.entryNodeId ?? null,
      technology: row.technology ?? null, includeOptional: Boolean(row.includeOptional), selectedChoices: stringRecord(row.selectedChoices),
      graphRevision: row.graphRevision, revision: row.revision, status: row.status,
      resumeUnitNodeId: row.resumeUnitNodeId ?? null, items,
      ...(hydrate && graph ? {
        availableUnits: graph.nodes.filter((node) => node.kind === 'UNIT').map((node) => ({ id: node.id, title: node.title, graphRevision: row.graphRevision })),
        availableModules: graph.nodes.filter((node) => node.kind === 'MODULE').map((node) => ({ id: node.id, title: node.title, graphRevision: row.graphRevision })),
      } : {}),
      missingPrerequisites: missing,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    };
  }
}
