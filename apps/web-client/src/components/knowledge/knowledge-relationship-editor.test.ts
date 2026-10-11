import { describe, expect, it } from 'vitest';
import type { KnowledgeRelationship } from '@lms/types';
import {
  findKnowledgeUnitAncestorPaths,
  getCompatibleRelationshipNodes,
  validateKnowledgeRelationshipDraft,
  type RelationshipEditorNode,
} from './knowledge-relationship-editor';

const nodes: RelationshipEditorNode[] = [
  { id: 'role.engineer', kind: 'ROLE', status: 'PUBLISHED', document: { title: 'Software Engineer' } },
  { id: 'skill.backend', kind: 'SKILL', status: 'PUBLISHED', document: { title: 'Backend' } },
  { id: 'module.backend', kind: 'MODULE', status: 'PUBLISHED', document: { title: 'Backend services' } },
  { id: 'module.archived', kind: 'MODULE', status: 'ARCHIVED', document: { title: 'Archived module' } },
  { id: 'module.web', kind: 'MODULE', status: 'PUBLISHED', document: { title: 'Web platform' } },
  { id: 'unit.typescript', kind: 'UNIT', status: 'PUBLISHED', document: { title: 'TypeScript' } },
  { id: 'unit.node', kind: 'UNIT', status: 'PUBLISHED', document: { title: 'Node.js' } },
];

describe('knowledge relationship editor constraints', () => {
  it('filters Contains endpoints to adjacent tiers and active nodes', () => {
    expect(getCompatibleRelationshipNodes(nodes, 'Contains', 'target', 'module.backend').map(node => node.id))
      .toEqual(['unit.typescript', 'unit.node']);
    expect(getCompatibleRelationshipNodes(nodes, 'Contains', 'source', 'unit.typescript').map(node => node.id))
      .toEqual(['module.backend', 'module.web']);
  });

  it('limits Requires endpoints to distinct active Units', () => {
    expect(getCompatibleRelationshipNodes(nodes, 'Requires', 'target', 'unit.typescript').map(node => node.id))
      .toEqual(['unit.node']);
  });

  it('returns every Module, Skill and Role path when a Unit is reused', () => {
    const relationships: KnowledgeRelationship[] = [
      { id: 'role-skill', sourceId: 'role.engineer', targetId: 'skill.backend', type: 'Contains', optional: false, order: 0, technologies: [], context: '' },
      { id: 'skill-module-backend', sourceId: 'skill.backend', targetId: 'module.backend', type: 'Contains', optional: false, order: 0, technologies: [], context: '' },
      { id: 'skill-module-web', sourceId: 'skill.backend', targetId: 'module.web', type: 'Contains', optional: false, order: 1, technologies: [], context: '' },
      { id: 'module-unit-backend', sourceId: 'module.backend', targetId: 'unit.typescript', type: 'Contains', optional: false, order: 0, technologies: [], context: '' },
      { id: 'module-unit-web', sourceId: 'module.web', targetId: 'unit.typescript', type: 'Contains', optional: false, order: 0, technologies: [], context: '' },
    ];

    expect(findKnowledgeUnitAncestorPaths('unit.typescript', nodes, relationships)).toEqual([
      ['role.engineer', 'skill.backend', 'module.backend'],
      ['role.engineer', 'skill.backend', 'module.web'],
    ]);
  });

  it('rejects relationship metadata that does not match the selected relation kind', () => {
    expect(validateKnowledgeRelationshipDraft({
      sourceId: 'unit.typescript', targetId: 'unit.node', type: 'Requires', optional: true,
      alternativeGroup: 'language-choice', prerequisiteGroup: '',
    }, nodes)).toBe('Requires relations cannot be optional or part of an alternative group.');
    expect(validateKnowledgeRelationshipDraft({
      sourceId: 'module.backend', targetId: 'unit.typescript', type: 'Contains', optional: false,
      alternativeGroup: '', prerequisiteGroup: 'prior-knowledge',
    }, nodes)).toBe('Prerequisite groups are only valid for Requires relations.');
  });
});
