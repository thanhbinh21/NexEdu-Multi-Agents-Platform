import { fetchWithTimeout } from '../../../infrastructure/clients/http.js';
import { ServiceUnavailableException } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { validateKnowledgeDataset } from '@lms/types';
import type { CanonicalKnowledgeDataset, KnowledgeNodeView, KnowledgeRelationship } from '@lms/types';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
const TIMEOUT_MS = 8_000;

export interface KnowledgeGraphSnapshot {
  graphRevision: number;
  nodes: KnowledgeNodeView[];
  relationships: KnowledgeRelationship[];
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnitContent(value: unknown): value is Record<string, unknown> {
  if (!record(value) || !['inScope', 'outOfScope', 'outcomes', 'coreIdeas', 'reviewQuestions', 'sourceIds'].every((key) => Array.isArray(value[key]))) return false;
  return (value.coreIdeas as unknown[]).every((idea) => record(idea)
    && Array.isArray(idea.examples) && Array.isArray(idea.sourceIds)
    && idea.examples.every((example) => record(example)))
    && (value.reviewQuestions as unknown[]).every((question) => record(question)
      && Array.isArray(question.coreIdeaIds)
      && (question.options === undefined || Array.isArray(question.options)));
}

function isSnapshot(value: unknown): value is KnowledgeGraphSnapshot {
  if (!record(value) || !Number.isSafeInteger(value.graphRevision) || Number(value.graphRevision) < 0
    || !Array.isArray(value.nodes) || !Array.isArray(value.relationships)) return false;
  const source = (item: unknown) => record(item) && ['id', 'title', 'organization', 'url', 'version', 'accessedAt', 'useBasis']
    .every((key) => typeof item[key] === 'string');
  const nodeShape = value.nodes.every((node) => record(node)
    && typeof node.id === 'string' && ['ROLE', 'SKILL', 'MODULE', 'UNIT'].includes(String(node.kind))
    && typeof node.title === 'string' && typeof node.summary === 'string' && typeof node.language === 'string'
    && ['domains', 'technologies', 'competency', 'relationships', 'sources'].every((key) => Array.isArray(node[key]))
    && ['domains', 'technologies', 'competency'].every((key) => (node[key] as unknown[]).every((item) => typeof item === 'string'))
    && (node.relationships as unknown[]).every((edge) => record(edge))
    && (node.sources as unknown[]).every(source)
    && (node.kind === 'UNIT' ? isUnitContent(node.content)
      : node.content === undefined));
  const relationshipShape = value.relationships.every((edge) => record(edge)
    && typeof edge.id === 'string' && typeof edge.sourceId === 'string' && typeof edge.targetId === 'string'
    && ['Contains', 'Requires'].includes(String(edge.type)) && typeof edge.optional === 'boolean'
    && Number.isSafeInteger(edge.order) && typeof edge.context === 'string'
    && (edge.technologies === undefined || Array.isArray(edge.technologies)));
  if (!nodeShape || !relationshipShape) return false;

  const nodes = value.nodes as KnowledgeNodeView[];
  const sources = [...new Map(nodes.flatMap((node) => node.sources).map((item) => [item.id, item])).values()];
  const dataset = {
    schemaVersion: 1,
    id: 'runtime-knowledge-snapshot',
    nodes: nodes.map(({ id, kind, title, summary, domains, technologies, language, competency, content }) => ({
      id, kind, title, summary, domains, technologies, language, competency,
      ...(content === undefined ? {} : { content }),
    })),
    relationships: value.relationships,
    sources,
  } as CanonicalKnowledgeDataset;
  try {
    return validateKnowledgeDataset(dataset).length === 0;
  } catch {
    return false;
  }
}

export async function getKnowledgeGraphSnapshot(graphRevision?: number): Promise<KnowledgeGraphSnapshot> {
  const url = new URL(`${COURSE_SERVICE_URL}/internal/knowledge/snapshot`);
  if (graphRevision !== undefined) url.searchParams.set('graphRevision', String(graphRevision));
  try {
    const response = await fetchWithTimeout(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: internalHeaders('learning-service'),
    });
    if (!response.ok) throw new Error('Knowledge owner unavailable');
    const envelope: unknown = await response.json();
    if (!record(envelope) || envelope.success !== true || envelope.code !== response.status || !isSnapshot(envelope.data)) {
      throw new Error('Invalid knowledge snapshot');
    }
    if (graphRevision !== undefined && envelope.data.graphRevision !== graphRevision) throw new Error('Knowledge snapshot revision mismatch');
    return envelope.data;
  } catch {
    throw new ServiceUnavailableException('Knowledge foundation unavailable; retry without changing the learning path');
  }
}
