import type { KnowledgeNodeKind, KnowledgeRelationship } from '@lms/types';

export interface RelationshipEditorNode {
  id: string;
  kind: KnowledgeNodeKind;
  status: string;
  document: { title: string };
}

export type RelationshipEditorType = KnowledgeRelationship['type'];
export type RelationshipEditorEndpoint = 'source' | 'target';

const TIER: Record<KnowledgeNodeKind, number> = { ROLE: 0, SKILL: 1, MODULE: 2, UNIT: 3 };

export function getCompatibleRelationshipNodes(
  nodes: RelationshipEditorNode[],
  type: RelationshipEditorType,
  endpoint: RelationshipEditorEndpoint,
  oppositeNodeId?: string,
): RelationshipEditorNode[] {
  const active = nodes.filter(node => node.status !== 'ARCHIVED');
  if (type === 'Requires') {
    const opposite = active.find(node => node.id === oppositeNodeId);
    return active.filter(node => node.kind === 'UNIT' && node.id !== opposite?.id && (!opposite || opposite.kind === 'UNIT'));
  }

  const opposite = active.find(node => node.id === oppositeNodeId);
  if (oppositeNodeId && !opposite) return [];
  if (opposite) {
    const expectedTier = TIER[opposite.kind] + (endpoint === 'target' ? 1 : -1);
    return active.filter(node => TIER[node.kind] === expectedTier && node.id !== opposite.id);
  }
  return active.filter(node => endpoint === 'source' ? node.kind !== 'UNIT' : node.kind !== 'ROLE');
}

export function validateKnowledgeRelationshipDraft(
  draft: {
    sourceId: string;
    targetId: string;
    type: RelationshipEditorType;
    optional: boolean;
    alternativeGroup: string;
    prerequisiteGroup: string;
  },
  nodes: RelationshipEditorNode[],
): string | null {
  const active = new Map(nodes.filter(node => node.status !== 'ARCHIVED').map(node => [node.id, node]));
  const source = active.get(draft.sourceId);
  const target = active.get(draft.targetId);
  if (!source || !target) return 'Select two active Knowledge Nodes.';
  if (draft.type === 'Contains' && TIER[target.kind] !== TIER[source.kind] + 1) {
    return 'Contains must connect adjacent Knowledge tiers.';
  }
  if (draft.type === 'Requires' && (source.kind !== 'UNIT' || target.kind !== 'UNIT' || source.id === target.id)) {
    return 'Requires must connect two distinct Knowledge Units.';
  }
  if (draft.type === 'Requires' && (draft.optional || draft.alternativeGroup.trim())) {
    return 'Requires relations cannot be optional or part of an alternative group.';
  }
  if (draft.type === 'Contains' && draft.prerequisiteGroup.trim()) {
    return 'Prerequisite groups are only valid for Requires relations.';
  }
  return null;
}

export function findKnowledgeUnitAncestorPaths(
  unitId: string,
  nodes: RelationshipEditorNode[],
  relationships: KnowledgeRelationship[],
): string[][] {
  const active = new Map(nodes.filter(node => node.status !== 'ARCHIVED').map(node => [node.id, node]));
  if (active.get(unitId)?.kind !== 'UNIT') return [];
  const parents = new Map<string, string[]>();
  for (const edge of relationships) {
    if (edge.type !== 'Contains' || !active.has(edge.sourceId) || !active.has(edge.targetId)) continue;
    parents.set(edge.targetId, [...(parents.get(edge.targetId) ?? []), edge.sourceId]);
  }

  function collect(id: string, seen: Set<string>): string[][] {
    const parentIds = (parents.get(id) ?? []).filter(parentId => !seen.has(parentId));
    if (!parentIds.length) return [[]];
    return parentIds.flatMap(parentId => collect(parentId, new Set([...seen, parentId])).map(path => [...path, parentId]));
  }

  return collect(unitId, new Set([unitId]))
    .map(path => path.filter(id => ['ROLE', 'SKILL', 'MODULE'].includes(active.get(id)?.kind ?? '')))
    .filter(path => path.length > 0)
    .sort((left, right) => left.join('\0').localeCompare(right.join('\0')));
}
