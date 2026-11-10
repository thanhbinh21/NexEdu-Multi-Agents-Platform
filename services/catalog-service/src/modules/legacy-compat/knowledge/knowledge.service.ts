import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  KNOWLEDGE_NODE_KINDS,
  validateKnowledgeDataset,
  validateKnowledgeSource,
  type CanonicalKnowledgeDataset,
  type KnowledgeNodeDocument,
  type KnowledgeNodeKind,
  type KnowledgeNodeView,
  type KnowledgeRelationship,
  type KnowledgeSource,
} from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

type JsonRecord = Record<string, unknown>;
type GraphState = {
  id: string;
  revision: number;
  publishedRevision: number | null;
  reviewedRevision: number | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  editedBy: unknown;
  sources: unknown;
};
type GraphNode = { id: string; kind: string; document: unknown; status: string; revision: number; createdBy: string; updatedBy: string };
type GraphRelation = {
  id: string; sourceId: string; targetId: string; type: string; optional: boolean; alternativeGroup: string | null;
  prerequisiteGroup: string | null; order: number; context: string; technologies: unknown;
};
type NodePublication = { id: string; nodeId: string; revision: number; graphRevision: number; snapshot: unknown; contentHash: string; publishedAt: Date };

const KIND_RANK: Record<KnowledgeNodeKind, number> = { ROLE: 0, SKILL: 1, MODULE: 2, UNIT: 3 };
const NODE_ID = /^[a-z0-9][a-z0-9._-]{2,119}$/;

export class KnowledgeError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) {
    super(message);
    this.name = 'KnowledgeError';
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function sameHash(left: unknown, right: unknown): boolean {
  return hash(left) === hash(right);
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(stableJsonStringify(value)).digest('hex');
}

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableJsonStringify).join(',')}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).filter(key => object[key] !== undefined).sort()
    .map(key => `${JSON.stringify(key)}:${stableJsonStringify(object[key])}`).join(',')}}`;
}

function normalizeDocument(value: unknown, expectedId?: string, expectedKind?: string): KnowledgeNodeDocument {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.kind !== 'string'
    || !KNOWLEDGE_NODE_KINDS.includes(value.kind as KnowledgeNodeKind)
    || typeof value.title !== 'string' || typeof value.summary !== 'string') {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Knowledge document needs a valid id, kind, title and summary');
  }
  if (expectedId && value.id !== expectedId) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Document id must match the registry id');
  if (expectedKind && value.kind !== expectedKind) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Document kind must match the registry kind');
  if (!Array.isArray(value.domains) || !Array.isArray(value.technologies) || !Array.isArray(value.competency)
    || typeof value.language !== 'string') {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Knowledge document domains, technologies, competency and language are required');
  }
  if (value.title.length > 180 || value.summary.length > 4000 || value.language.length > 40
    || value.domains.length > 40 || value.technologies.length > 80 || value.competency.length > 100
    || ![...value.domains, ...value.technologies, ...value.competency].every(item => typeof item === 'string' && item.trim().length > 0 && item.length <= 500)
    || (value.sourceIds !== undefined && (!Array.isArray(value.sourceIds) || !value.sourceIds.every(item => typeof item === 'string')))) {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Knowledge document exceeds supported limits or contains invalid values');
  }
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > 1_500_000) {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Knowledge document exceeds the supported size');
  }
  if (value.kind !== 'UNIT' && value.content !== undefined) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Only Unit nodes may contain canonical learning content');
  if (value.content !== undefined && (!isRecord(value.content) || Buffer.byteLength(JSON.stringify(value.content), 'utf8') > 1_000_000)) {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit content must be a bounded object');
  }
  if (value.content !== undefined) assertUnitDraftShape(value.content);
  return value as unknown as KnowledgeNodeDocument;
}

function normalizeRelationship(value: unknown): KnowledgeRelationship {
  if (!isRecord(value) || typeof value.id !== 'string' || !NODE_ID.test(value.id)
    || typeof value.sourceId !== 'string' || typeof value.targetId !== 'string'
    || (value.type !== 'Contains' && value.type !== 'Requires')
    || typeof value.optional !== 'boolean' || !Number.isSafeInteger(value.order) || Number(value.order) < 0
    || typeof value.context !== 'string' || !value.context.trim()) {
    throw new KnowledgeError('INVALID_RELATIONSHIP', 400, 'Knowledge relationship is malformed');
  }
  if (value.id.length > 160 || value.sourceId.length > 120 || value.targetId.length > 120 || value.context.length > 2000
    || (value.alternativeGroup !== undefined && (typeof value.alternativeGroup !== 'string' || value.alternativeGroup.length > 120))
    || (value.prerequisiteGroup !== undefined && (typeof value.prerequisiteGroup !== 'string' || value.prerequisiteGroup.length > 120))
    || (value.technologies !== undefined && (!Array.isArray(value.technologies) || value.technologies.length > 80 || !value.technologies.every(item => typeof item === 'string' && item.length > 0 && item.length <= 100)))) {
    throw new KnowledgeError('INVALID_RELATIONSHIP', 400, 'Knowledge relationship exceeds supported limits');
  }
  return value as unknown as KnowledgeRelationship;
}

function viewFromSnapshot(value: unknown): KnowledgeNodeView | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.kind !== 'string' || typeof value.title !== 'string') return null;
  return value as unknown as KnowledgeNodeView;
}

function validateRelationshipGraph(nodes: GraphNode[], relationships: KnowledgeRelationship[]): string[] {
  const errors: string[] = [];
  const byId = new Map(nodes.map(node => [node.id, node]));
  const signatures = new Set<string>();
  for (const edge of relationships) {
    const signature = `${edge.type}:${edge.sourceId}:${edge.targetId}`;
    if (signatures.has(signature)) errors.push(`duplicate relationship ${signature}`);
    signatures.add(signature);
    const source = byId.get(edge.sourceId);
    const target = byId.get(edge.targetId);
    if (!source || !target) { errors.push(`missing endpoint ${edge.id}`); continue; }
    if (edge.sourceId === edge.targetId) errors.push(`self-loop ${edge.id}`);
    if (edge.type === 'Contains' && KIND_RANK[target.kind as KnowledgeNodeKind] !== KIND_RANK[source.kind as KnowledgeNodeKind] + 1) errors.push(`Contains must connect adjacent tiers ${edge.id}`);
    if (edge.type === 'Requires' && (source.kind !== 'UNIT' || target.kind !== 'UNIT')) errors.push(`Requires must connect Units ${edge.id}`);
    if (edge.type === 'Requires' && (edge.optional || edge.alternativeGroup)) errors.push(`Requires optional/alternative metadata invalid ${edge.id}`);
    if (edge.type === 'Contains' && edge.prerequisiteGroup) errors.push(`Contains prerequisiteGroup invalid ${edge.id}`);
  }
  for (const relationType of ['Contains', 'Requires'] as const) {
    const children = new Map<string, string[]>();
    for (const edge of relationships.filter(item => item.type === relationType)) children.set(edge.sourceId, [...(children.get(edge.sourceId) ?? []), edge.targetId]);
    const visited = new Set<string>();
    const active = new Set<string>();
    const visit = (id: string): boolean => {
      if (active.has(id)) return true;
      if (visited.has(id)) return false;
      active.add(id);
      for (const child of children.get(id) ?? []) if (visit(child)) return true;
      active.delete(id);
      visited.add(id);
      return false;
    };
    for (const id of byId.keys()) if (visit(id)) { errors.push(`${relationType} cycle detected`); break; }
  }
  return errors;
}

@Injectable()
export class KnowledgeService {
  constructor(private readonly prisma: PrismaService) {}

  async getAdminState() {
    return this.prisma.$transaction(async tx => {
      const state = await this.state(tx);
      const rows: GraphRelation[] = await tx.knowledgeRelationship.findMany({ orderBy: [{ sourceId: 'asc' }, { order: 'asc' }, { id: 'asc' }] });
      return {
        revision: state.revision,
        publishedRevision: state.publishedRevision,
        reviewedRevision: state.reviewedRevision,
        reviewedBy: state.reviewedBy,
        reviewNote: state.reviewNote,
        sources: Array.isArray(state.sources) ? state.sources : [],
        relationships: rows.map(toRelationship),
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  async listAdmin(status?: string, kind?: string) {
    const nodes = await this.prisma.knowledgeNode.findMany({
      where: { ...(status ? { status } : {}), ...(kind ? { kind } : {}) },
      orderBy: [{ kind: 'asc' }, { id: 'asc' }],
    });
    const publications = await this.latestPublications(nodes.map(node => node.id), this.prisma);
    return nodes.map(node => ({ ...node, published: publications.get(node.id) ?? null }));
  }

  async importDataset(input: unknown, actorId: string, expectedGraphRevision?: number) {
    const dataset = this.parseDataset(input);
    return this.write(expectedGraphRevision, async tx => {
      const existingNodes: GraphNode[] = await tx.knowledgeNode.findMany({ orderBy: { id: 'asc' } });
      const existingRelations: GraphRelation[] = await tx.knowledgeRelationship.findMany({ orderBy: { id: 'asc' } });
      const existingSources = stringSources((await this.state(tx)).sources);
      const nodesById = new Map(existingNodes.map(node => [node.id, node]));
      const relationsById = new Map(existingRelations.map(edge => [edge.id, edge]));
      let createdNodes = 0;
      let createdRelationships = 0;
      let changed = false;
      for (const source of dataset.sources) {
        const oldSource = existingSources.find(item => item.id === source.id);
        if (oldSource && !sameHash(oldSource, source)) throw new KnowledgeError('SOURCE_CONFLICT', 409, `Source ${source.id} already exists with different provenance`);
        if (!oldSource) { existingSources.push(source); changed = true; }
      }
      for (const document of dataset.nodes) {
        const current = nodesById.get(document.id);
        if (current) {
          if (current.kind !== document.kind || !sameHash(current.document, document)) throw new KnowledgeError('NODE_CONFLICT', 409, `Node ${document.id} already exists with different content`);
          continue;
        }
        await tx.knowledgeNode.create({ data: { id: document.id, kind: document.kind, document: document as any, status: 'DRAFT', revision: 1, createdBy: actorId, updatedBy: actorId } });
        createdNodes++;
        changed = true;
      }
      for (const edge of dataset.relationships) {
        const current = relationsById.get(edge.id);
        if (current) {
          if (!sameHash(toRelationship(current), edge)) throw new KnowledgeError('RELATIONSHIP_CONFLICT', 409, `Relationship ${edge.id} already exists with different content`);
          continue;
        }
        const collision = existingRelations.find(item => item.sourceId === edge.sourceId && item.targetId === edge.targetId && item.type === edge.type);
        if (collision) throw new KnowledgeError('RELATIONSHIP_CONFLICT', 409, `Relationship ${edge.sourceId} -> ${edge.targetId} already exists`);
        await tx.knowledgeRelationship.create({ data: relationData(edge, actorId) });
        createdRelationships++;
        changed = true;
      }
      if (changed) {
        const projectedNodes = [
          ...existingNodes.filter(node => node.status !== 'ARCHIVED').map(node => normalizeDocument(node.document, node.id, node.kind)),
          ...dataset.nodes.filter(node => !nodesById.has(node.id)),
        ];
        const projectedRelationships = [
          ...existingRelations.map(toRelationship),
          ...dataset.relationships.filter(edge => !relationsById.has(edge.id)),
        ];
        const errors = safelyValidateDataset({ schemaVersion: 1, id: 'canonical', nodes: projectedNodes, relationships: projectedRelationships, sources: existingSources });
        if (errors.length) throw new KnowledgeError('INVALID_GRAPH', 400, errors.join('; '));
      }
      if (!changed) return { createdNodes, createdRelationships, revision: (await this.state(tx)).revision, idempotent: true };
      const state = await this.bump(tx, actorId, existingSources);
      return { createdNodes, createdRelationships, revision: state.revision, idempotent: false };
    });
  }

  async createDraft(input: unknown, actorId: string, expectedGraphRevision: number) {
    if (!isRecord(input) || typeof input.id !== 'string' || !NODE_ID.test(input.id)
      || typeof input.kind !== 'string' || !KNOWLEDGE_NODE_KINDS.includes(input.kind as KnowledgeNodeKind)) {
      throw new KnowledgeError('INVALID_NODE', 400, 'Knowledge node id or kind is invalid');
    }
    const document = normalizeDocument(input.document, input.id, input.kind);
    const sources = readSources(input.sources);
    return this.write(expectedGraphRevision, async tx => {
      if (await tx.knowledgeNode.findUnique({ where: { id: input.id } })) throw new KnowledgeError('NODE_CONFLICT', 409, 'Knowledge node already exists');
      await this.assertTitleUnique(tx, document);
      const state = await this.state(tx);
      const merged = mergeSources(stringSources(state.sources), sources);
      await tx.knowledgeNode.create({ data: { id: input.id, kind: input.kind, document: document as any, status: 'DRAFT', revision: 1, createdBy: actorId, updatedBy: actorId } });
      const next = await this.bump(tx, actorId, merged);
      return { id: input.id, revision: 1, graphRevision: next.revision };
    });
  }

  async updateDraft(id: string, documentInput: unknown, actorId: string, expectedGraphRevision: number, sourcesInput?: unknown) {
    const document = normalizeDocument(documentInput, id);
    const sources = readSources(sourcesInput);
    return this.write(expectedGraphRevision, async tx => {
      const current: GraphNode | null = await tx.knowledgeNode.findUnique({ where: { id } });
      if (!current || current.status === 'ARCHIVED') throw new KnowledgeError('NOT_FOUND', 404, 'Knowledge node not found');
      if (current.kind !== document.kind) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Knowledge node kind cannot change');
      await this.assertTitleUnique(tx, document, id);
      const state = await this.state(tx);
      const merged = mergeSources(stringSources(state.sources), sources, true);
      const changed = await tx.knowledgeNode.updateMany({
        where: { id, revision: current.revision, status: { not: 'ARCHIVED' } },
        data: { document: document as any, revision: current.revision + 1, status: 'DRAFT', updatedBy: actorId },
      });
      if (changed.count !== 1) throw new KnowledgeError('REVISION_CONFLICT', 409, 'Knowledge node changed; reload the draft');
      const next = await this.bump(tx, actorId, merged);
      return { id, revision: current.revision + 1, graphRevision: next.revision };
    });
  }

  async putRelationship(input: unknown, actorId: string, expectedGraphRevision: number, relationshipId?: string) {
    const edge = normalizeRelationship(input);
    if (relationshipId && edge.id !== relationshipId) throw new KnowledgeError('INVALID_RELATIONSHIP', 400, 'Relationship id cannot change');
    return this.write(expectedGraphRevision, async tx => {
      const nodes: GraphNode[] = await tx.knowledgeNode.findMany({ where: { status: { not: 'ARCHIVED' } } });
      const currentEdges: GraphRelation[] = await tx.knowledgeRelationship.findMany();
      const source = nodes.find(node => node.id === edge.sourceId);
      const target = nodes.find(node => node.id === edge.targetId);
      if (!source || !target) throw new KnowledgeError('DANGLING_RELATIONSHIP', 400, 'Relationship endpoints must exist and be active');
      const structural = validateRelationshipGraph(nodes, [...currentEdges.filter(item => item.id !== edge.id).map(toRelationship), edge]);
      if (structural.length) throw new KnowledgeError('INVALID_GRAPH', 400, structural.join('; '));
      const existing = await tx.knowledgeRelationship.findUnique({ where: { id: edge.id } });
      const now = new Date();
      if (existing && !relationshipId) throw new KnowledgeError('RELATIONSHIP_CONFLICT', 409, 'Relationship id already exists');
      if (existing) {
        await tx.knowledgeRelationship.update({ where: { id: edge.id }, data: relationData(edge, actorId) });
      } else {
        await tx.knowledgeRelationship.create({ data: { ...relationData(edge, actorId), updatedAt: now } });
      }
      const changedSources = new Set([edge.sourceId, ...(existing && existing.sourceId !== edge.sourceId ? [existing.sourceId] : [])]);
      for (const sourceId of changedSources) {
        const changedSource: GraphNode | null = await tx.knowledgeNode.findUnique({ where: { id: sourceId } });
        if (changedSource) await tx.knowledgeNode.update({ where: { id: sourceId }, data: { revision: changedSource.revision + 1, status: 'DRAFT', updatedBy: actorId } });
      }
      const next = await this.bump(tx, actorId);
      return { relationshipId: edge.id, graphRevision: next.revision };
    });
  }

  async deleteRelationship(id: string, actorId: string, expectedGraphRevision: number) {
    return this.write(expectedGraphRevision, async tx => {
      const edge: GraphRelation | null = await tx.knowledgeRelationship.findUnique({ where: { id } });
      if (!edge) throw new KnowledgeError('NOT_FOUND', 404, 'Knowledge relationship not found');
      const source = await tx.knowledgeNode.findUnique({ where: { id: edge.sourceId } });
      await tx.knowledgeRelationship.delete({ where: { id } });
      if (source) await tx.knowledgeNode.update({ where: { id: edge.sourceId }, data: { revision: source.revision + 1, status: 'DRAFT', updatedBy: actorId } });
      const next = await this.bump(tx, actorId);
      return { relationshipId: id, graphRevision: next.revision };
    });
  }

  async reviewGraph(input: { expectedGraphRevision: number; decision: 'APPROVED' | 'REJECTED'; note: string }, reviewerId: string) {
    if (!input || !Number.isSafeInteger(input.expectedGraphRevision) || !['APPROVED', 'REJECTED'].includes(input.decision)
      || typeof input.note !== 'string' || input.note.trim().length < 10 || input.note.trim().length > 2000) {
      throw new KnowledgeError('INVALID_REVIEW', 400, 'Review decision, graph revision or note is invalid');
    }
    return this.write(input.expectedGraphRevision, async tx => {
      const state = await this.state(tx);
      const nodes: GraphNode[] = await tx.knowledgeNode.findMany({ where: { status: { not: 'ARCHIVED' } } });
      const relationships: GraphRelation[] = await tx.knowledgeRelationship.findMany();
      if (input.decision === 'APPROVED' && stringArray(state.editedBy).includes(reviewerId)) {
        throw new KnowledgeError('SELF_REVIEW', 403, 'An editor cannot approve their own knowledge graph changes');
      }
      const errors = safelyValidateDataset({
        schemaVersion: 1,
        id: 'canonical',
        nodes: nodes.map(node => normalizeDocument(node.document, node.id, node.kind)),
        relationships: relationships.map(toRelationship),
        sources: stringSources(state.sources),
      });
      if (input.decision === 'APPROVED' && errors.length > 0) throw new KnowledgeError('INVALID_GRAPH', 400, errors.join('; '));
      const next = await tx.knowledgeGraphState.update({
        where: { id: 'canonical' },
        data: {
          reviewedRevision: input.decision === 'APPROVED' ? state.revision : null,
          reviewedBy: reviewerId,
          reviewNote: input.note.trim(),
        },
      });
      return { revision: next.revision, reviewedRevision: next.reviewedRevision, reviewedBy: reviewerId, reviewNote: input.note.trim(), validationErrors: errors };
    });
  }

  async publishGraph(expectedGraphRevision: number, publisherId: string) {
    return this.write(expectedGraphRevision, async tx => {
      const state = await this.state(tx);
      if (state.reviewedRevision !== state.revision || !state.reviewedBy) throw new KnowledgeError('REVIEW_REQUIRED', 409, 'Approve the exact current graph revision before publishing');
      const nodes: GraphNode[] = await tx.knowledgeNode.findMany({ where: { status: { not: 'ARCHIVED' } } });
      const relationships: GraphRelation[] = await tx.knowledgeRelationship.findMany();
      const sources = stringSources(state.sources);
      const errors = safelyValidateDataset({ schemaVersion: 1, id: 'canonical', nodes: nodes.map(node => normalizeDocument(node.document, node.id, node.kind)), relationships: relationships.map(toRelationship), sources });
      if (errors.length) throw new KnowledgeError('INVALID_GRAPH', 400, errors.join('; '));
      const existing = await this.latestPublications(nodes.map(node => node.id), tx);
      let publishedNodes = 0;
      for (const node of nodes) {
        if (existing.get(node.id)?.graphRevision === state.revision) continue;
        const outgoing = relationships.filter(edge => edge.sourceId === node.id).map(toRelationship);
        const snapshot = makeSnapshot(node, outgoing, sources, state);
        await tx.knowledgeNodePublication.create({ data: {
          id: crypto.randomUUID(), nodeId: node.id, revision: node.revision, graphRevision: state.revision,
          snapshot: snapshot as any, contentHash: hash(snapshot), publishedAt: new Date(),
        } });
        await tx.knowledgeNode.update({ where: { id: node.id }, data: { status: 'PUBLISHED', updatedBy: publisherId } });
        publishedNodes++;
      }
      await tx.knowledgeGraphState.update({ where: { id: 'canonical' }, data: { publishedRevision: state.revision, editedBy: [] } });
      return { publishedNodes, graphRevision: state.revision, publishedRevision: state.revision };
    });
  }

  async archiveNode(id: string, reason: string, actorId: string, expectedGraphRevision: number) {
    if (typeof reason !== 'string' || reason.trim().length < 10 || reason.trim().length > 2000) throw new KnowledgeError('INVALID_ARCHIVE', 400, 'Archive reason must contain 10 to 2000 characters');
    return this.write(expectedGraphRevision, async tx => {
      const node: GraphNode | null = await tx.knowledgeNode.findUnique({ where: { id } });
      if (!node || node.status === 'ARCHIVED') throw new KnowledgeError('NOT_FOUND', 404, 'Knowledge node not found');
      const affected: GraphRelation[] = await tx.knowledgeRelationship.findMany({ where: { OR: [{ sourceId: id }, { targetId: id }] } });
      await tx.knowledgeRelationship.deleteMany({ where: { OR: [{ sourceId: id }, { targetId: id }] } });
      for (const sourceId of new Set(affected.map(edge => edge.sourceId).filter(sourceId => sourceId !== id))) {
        const source: GraphNode | null = await tx.knowledgeNode.findUnique({ where: { id: sourceId } });
        if (source) await tx.knowledgeNode.update({ where: { id: sourceId }, data: { revision: source.revision + 1, status: 'DRAFT', updatedBy: actorId } });
      }
      await tx.knowledgeNode.update({ where: { id }, data: { status: 'ARCHIVED', revision: node.revision + 1, updatedBy: actorId, lifecycleNote: reason.trim() } });
      const next = await this.bump(tx, actorId);
      return { id, status: 'ARCHIVED', reason: reason.trim(), graphRevision: next.revision };
    });
  }

  async listPublic(filters: { kind?: string; parentId?: string; technology?: string; language?: string } = {}) {
    const state = await this.state(this.prisma);
    if (state.publishedRevision === null) return { nodes: [], relationships: [], graphRevision: 0 };
    const rows: NodePublication[] = await this.prisma.knowledgeNodePublication.findMany({ where: { graphRevision: state.publishedRevision }, orderBy: [{ nodeId: 'asc' }] });
    const publications = new Map(rows.map(row => [row.nodeId, row]));
    const activeNodes: GraphNode[] = await this.prisma.knowledgeNode.findMany({ where: { status: { not: 'ARCHIVED' } } });
    const activeRegistryIds = new Set(activeNodes.map(node => node.id));
    for (const id of publications.keys()) if (!activeRegistryIds.has(id)) publications.delete(id);
    const activeIds = new Set(publications.keys());
    let relationships = [...publications.values()].flatMap(publication => {
      const view = viewFromSnapshot(publication.snapshot);
      return view?.relationships ?? [];
    }).filter(edge => activeIds.has(edge.sourceId) && activeIds.has(edge.targetId))
      .filter(edge => !filters.technology || !(edge.technologies?.length) || edge.technologies.some(item => item.toLowerCase() === filters.technology!.toLowerCase()));
    if (filters.parentId) relationships = relationships.filter(edge => edge.sourceId === filters.parentId);
    const selectedIds = filters.parentId ? new Set(relationships.map(edge => edge.targetId)) : null;
    const views = [...publications.values()].map(publication => viewFromSnapshot(publication.snapshot)).filter((view): view is KnowledgeNodeView => Boolean(view))
      .filter(view => !filters.kind || view.kind === filters.kind)
      .filter(view => !filters.language || view.language === filters.language)
      .filter(view => !filters.technology || view.technologies.length === 0 || view.technologies.some(item => item.toLowerCase() === filters.technology!.toLowerCase()))
      .filter(view => !selectedIds || selectedIds.has(view.id));
    return { nodes: views, relationships, graphRevision: state.publishedRevision };
  }

  async getPublicNode(id: string): Promise<KnowledgeNodeView | null> {
    const state = await this.state(this.prisma);
    if (state.publishedRevision === null) return null;
    const node = await this.prisma.knowledgeNode.findUnique({ where: { id } });
    if (!node || node.status === 'ARCHIVED') return null;
    const publication: NodePublication | null = await this.prisma.knowledgeNodePublication.findFirst({ where: { nodeId: id, graphRevision: state.publishedRevision } });
    return publication ? viewFromSnapshot(publication.snapshot) : null;
  }

  async getInternalSnapshot(nodeIds?: string[], revision?: number) {
    if (revision !== undefined) {
      const publications: NodePublication[] = await this.prisma.knowledgeNodePublication.findMany({ where: { ...(nodeIds?.length ? { nodeId: { in: nodeIds } } : {}), graphRevision: revision }, orderBy: [{ nodeId: 'asc' }] });
      const nodes = publications.map(publication => viewFromSnapshot(publication.snapshot)).filter((view): view is KnowledgeNodeView => Boolean(view));
      const relationships = nodes.flatMap(view => view.relationships).filter(edge => nodes.some(node => node.id === edge.targetId));
      return { nodes, relationships, graphRevision: revision };
    }
    const snapshot = await this.listPublic();
    if (!nodeIds?.length) return snapshot;
    const selected = new Set(nodeIds);
    const nodes = snapshot.nodes.filter(node => selected.has(node.id));
    const visible = new Set(nodes.map(node => node.id));
    return { ...snapshot, nodes, relationships: snapshot.relationships.filter(edge => visible.has(edge.sourceId) && visible.has(edge.targetId)) };
  }

  async getInternalNode(id: string, revision?: number): Promise<KnowledgeNodeView | null> {
    const node = await this.prisma.knowledgeNode.findUnique({ where: { id } });
    if (revision === undefined) return node?.status === 'ARCHIVED' ? null : this.getPublicNode(id);
    const publication: NodePublication | null = await this.prisma.knowledgeNodePublication.findFirst({ where: { nodeId: id, graphRevision: revision } });
    return publication ? viewFromSnapshot(publication.snapshot) : null;
  }

  private parseDataset(value: unknown): CanonicalKnowledgeDataset {
    if (!isRecord(value)) throw new KnowledgeError('INVALID_DATASET', 400, 'Dataset must be an object');
    const dataset = value as unknown as CanonicalKnowledgeDataset;
    if (!Array.isArray(dataset.nodes) || !Array.isArray(dataset.relationships) || !Array.isArray(dataset.sources)) throw new KnowledgeError('INVALID_DATASET', 400, 'Dataset nodes, relationships and sources must be arrays');
    const errors = safelyValidateDataset(dataset);
    if (errors.length) throw new KnowledgeError('INVALID_DATASET', 400, errors.join('; '));
    return dataset;
  }

  private async write<T>(expectedGraphRevision: number | undefined, operation: (tx: any) => Promise<T>): Promise<T> {
    if (expectedGraphRevision !== undefined && (!Number.isSafeInteger(expectedGraphRevision) || expectedGraphRevision < 0)) throw new KnowledgeError('INVALID_REVISION', 400, 'expectedGraphRevision must be a non-negative integer');
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext('nexedu-knowledge-graph'))");
        const state = await this.state(tx);
        if (expectedGraphRevision !== undefined && state.revision !== expectedGraphRevision) throw new KnowledgeError('REVISION_CONFLICT', 409, 'Knowledge graph changed; reload before saving');
        return operation(tx);
    }, { isolationLevel: 'Serializable', maxWait: 15_000, timeout: 120_000 });
    } catch (error) {
      if (isRecord(error) && error.code === 'P2034') throw new KnowledgeError('REVISION_CONFLICT', 409, 'Knowledge graph changed concurrently; reload before saving');
      throw error;
    }
  }

  private async assertTitleUnique(client: any, document: KnowledgeNodeDocument, exceptId?: string) {
    const nodes: GraphNode[] = await client.knowledgeNode.findMany({ where: { status: { not: 'ARCHIVED' } } });
    const key = `${document.kind}:${document.language}:${document.title.normalize('NFKC').trim().toLocaleLowerCase()}`;
    for (const node of nodes) {
      if (node.id === exceptId) continue;
      const current = node.document;
      if (!isRecord(current)) continue;
      const existingKey = `${node.kind}:${String(current.language ?? '')}:${String(current.title ?? '').normalize('NFKC').trim().toLocaleLowerCase()}`;
      if (key === existingKey) throw new KnowledgeError('DUPLICATE_TITLE', 409, `A ${document.kind} node already uses this title for ${document.language}`);
    }
  }

  private async state(client: any): Promise<GraphState> {
    return client.knowledgeGraphState.upsert({
      where: { id: 'canonical' },
      create: { id: 'canonical', revision: 0, editedBy: [], sources: [] },
      update: {},
    });
  }

  private async bump(client: any, actorId: string, sources?: KnowledgeSource[]): Promise<GraphState> {
    const state = await this.state(client);
    const editedBy = [...new Set([...stringArray(state.editedBy), actorId])];
    return client.knowledgeGraphState.update({
      where: { id: 'canonical' },
      data: { revision: state.revision + 1, reviewedRevision: null, reviewedBy: null, reviewNote: null, editedBy, ...(sources ? { sources: sources as any } : {}) },
    });
  }

  private async latestPublications(ids: string[], client: any): Promise<Map<string, NodePublication>> {
    if (!ids.length) return new Map();
    const rows: NodePublication[] = await client.knowledgeNodePublication.findMany({ where: { nodeId: { in: ids } }, orderBy: [{ nodeId: 'asc' }, { graphRevision: 'desc' }] });
    const latest = new Map<string, NodePublication>();
    for (const row of rows) if (!latest.has(row.nodeId)) latest.set(row.nodeId, row);
    return latest;
  }
}

function readSources(value: unknown): KnowledgeSource[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new KnowledgeError('INVALID_SOURCE', 400, 'sources must be an array');
  for (const source of value) {
    if (!isRecord(source) || !['id', 'title', 'organization', 'url', 'version', 'accessedAt', 'useBasis'].every(key => typeof source[key] === 'string' && String(source[key]).trim())
      || validateKnowledgeSource(source as unknown as KnowledgeSource).length) {
      throw new KnowledgeError('INVALID_SOURCE', 400, 'Source provenance is incomplete');
    }
    if (Object.values(source).some(item => typeof item === 'string' && (item.length > 2000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(item)))) {
      throw new KnowledgeError('INVALID_SOURCE', 400, 'Source provenance exceeds supported limits');
    }
  }
  return value as KnowledgeSource[];
}

function assertUnitDraftShape(value: JsonRecord) {
  const arrayFields = ['inScope', 'outOfScope', 'outcomes', 'coreIdeas', 'reviewQuestions', 'sourceIds'];
  const stringFields = ['scope', 'granularityRationale', 'reviewQuestionRationale'];
  if (value.learningReferences !== undefined && (!Array.isArray(value.learningReferences) || value.learningReferences.length > 30
    || value.learningReferences.some(ref => !isRecord(ref) || typeof ref.sourceId !== 'string' || typeof ref.supports !== 'string'
      || !Array.isArray(ref.coreIdeaIds) || !ref.coreIdeaIds.every(id => typeof id === 'string')
      || (ref.section !== undefined && typeof ref.section !== 'string')
      || ['startSeconds','endSeconds'].some(key => ref[key] !== undefined && (!Number.isSafeInteger(ref[key]) || Number(ref[key]) < 0))))) {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit learning references have an invalid field shape');
  }
  if (!arrayFields.every(key => Array.isArray(value[key])) || !stringFields.every(key => typeof value[key] === 'string')) {
    throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit content has an invalid field shape');
  }
  if (![...arrayFields.filter(key => key !== 'coreIdeas' && key !== 'reviewQuestions').flatMap(key => value[key] as unknown[]), ...stringFields.map(key => value[key])]
    .every(item => typeof item === 'string')) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit scope and source values must be strings');
  for (const rawIdea of value.coreIdeas as unknown[]) {
    if (!isRecord(rawIdea) || !['id', 'title', 'explanation'].every(key => typeof rawIdea[key] === 'string')
      || !Array.isArray(rawIdea.examples) || !Array.isArray(rawIdea.sourceIds)
      || !rawIdea.sourceIds.every(item => typeof item === 'string')) throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit core idea has an invalid field shape');
    for (const example of rawIdea.examples) {
      if (!isRecord(example) || typeof example.title !== 'string' || typeof example.explanation !== 'string'
        || ['code', 'language', 'expectedResult'].some(key => example[key] !== undefined && typeof example[key] !== 'string')) {
        throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit example has an invalid field shape');
      }
    }
  }
  for (const rawQuestion of value.reviewQuestions as unknown[]) {
    if (!isRecord(rawQuestion) || !['id', 'prompt', 'answer', 'explanation'].every(key => typeof rawQuestion[key] === 'string')
      || !Array.isArray(rawQuestion.coreIdeaIds) || !rawQuestion.coreIdeaIds.every(item => typeof item === 'string')
      || (rawQuestion.options !== undefined && (!Array.isArray(rawQuestion.options) || !rawQuestion.options.every(item => typeof item === 'string')))
      || (rawQuestion.correctOption !== undefined && !Number.isSafeInteger(rawQuestion.correctOption))) {
      throw new KnowledgeError('INVALID_DOCUMENT', 400, 'Unit review question has an invalid field shape');
    }
  }
}

function stringSources(value: unknown): KnowledgeSource[] {
  return Array.isArray(value) ? value.filter(isRecord) as unknown as KnowledgeSource[] : [];
}

function mergeSources(existing: KnowledgeSource[], additions: KnowledgeSource[], allowReplace = false): KnowledgeSource[] {
  const merged = new Map(existing.map(source => [source.id, source]));
  for (const source of additions) {
    const current = merged.get(source.id);
    if (current && !sameHash(current, source) && !allowReplace) throw new KnowledgeError('SOURCE_CONFLICT', 409, `Source ${source.id} already exists with different provenance`);
    merged.set(source.id, source);
  }
  return [...merged.values()].sort((left, right) => left.id.localeCompare(right.id));
}

function relationData(edge: KnowledgeRelationship, actorId: string) {
  return {
    id: edge.id, sourceId: edge.sourceId, targetId: edge.targetId, type: edge.type, optional: edge.optional,
    alternativeGroup: edge.alternativeGroup ?? null, prerequisiteGroup: edge.prerequisiteGroup ?? null,
    order: edge.order, context: edge.context, technologies: edge.technologies ?? [], createdBy: actorId, updatedAt: new Date(),
  };
}

function toRelationship(edge: GraphRelation): KnowledgeRelationship {
  return {
    id: edge.id, sourceId: edge.sourceId, targetId: edge.targetId, type: edge.type as KnowledgeRelationship['type'],
    optional: edge.optional, ...(edge.alternativeGroup ? { alternativeGroup: edge.alternativeGroup } : {}),
    ...(edge.prerequisiteGroup ? { prerequisiteGroup: edge.prerequisiteGroup } : {}), order: edge.order, context: edge.context,
    ...(Array.isArray(edge.technologies) && edge.technologies.length ? { technologies: edge.technologies as string[] } : {}),
  };
}

function makeSnapshot(node: GraphNode, outgoing: KnowledgeRelationship[], sources: KnowledgeSource[], state: GraphState): KnowledgeNodeView {
  const document = normalizeDocument(node.document, node.id, node.kind);
  const sourceIds = new Set([...(document.sourceIds ?? []), ...(document.content?.sourceIds ?? []), ...(document.content?.coreIdeas.flatMap(idea => idea.sourceIds) ?? []), ...(document.content?.learningReferences?.map(ref => ref.sourceId) ?? [])]);
  return {
    ...document,
    status: 'PUBLISHED',
    revision: node.revision,
    graphRevision: state.revision,
    reviewedBy: state.reviewedBy,
    reviewNote: state.reviewNote,
    sources: sources.filter(source => sourceIds.has(source.id)),
    relationships: outgoing,
  };
}

function safelyValidateDataset(dataset: CanonicalKnowledgeDataset): string[] {
  try {
    if (dataset.nodes.length > 5000 || dataset.relationships.length > 20000 || dataset.sources.length > 10000) return ['dataset exceeds supported node, relationship or source count'];
    for (const node of dataset.nodes) normalizeDocument(node, node.id, node.kind);
    for (const edge of dataset.relationships) normalizeRelationship(edge);
    readSources(dataset.sources);
    return validateKnowledgeDataset(dataset);
  } catch (error) {
    return [error instanceof KnowledgeError ? error.message : 'dataset contains malformed nested content'];
  }
}
