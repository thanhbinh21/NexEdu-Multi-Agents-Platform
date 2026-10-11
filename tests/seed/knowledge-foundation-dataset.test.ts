import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_FOUNDATION_DATASET } from '../../scripts/knowledge-foundation/dataset.js';

describe('canonical knowledge foundation dataset', () => {
  it('provides a substantial but bounded four-level catalog across IT domains and technology tracks', () => {
    const { nodes } = KNOWLEDGE_FOUNDATION_DATASET;
    const units = nodes.filter((node) => node.kind === 'UNIT');
    const ids = nodes.map((node) => node.id);

    expect(KNOWLEDGE_FOUNDATION_DATASET.schemaVersion).toBe(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(nodes.filter((node) => node.kind === 'ROLE').length).toBeGreaterThanOrEqual(8);
    expect(nodes.filter((node) => node.kind === 'SKILL').length).toBeGreaterThanOrEqual(8);
    expect(nodes.filter((node) => node.kind === 'MODULE').length).toBeGreaterThanOrEqual(10);
    expect(units.length).toBeGreaterThanOrEqual(15);
    expect(units.length).toBeLessThanOrEqual(25);
    for (const domain of ['backend', 'frontend', 'fullstack', 'ai', 'ml', 'devops', 'cloud', 'data', 'qa']) {
      expect(nodes.some((node) => node.domains.includes(domain)), `missing domain ${domain}`).toBe(true);
    }
    for (const technology of ['Java', 'Go', 'Python', 'TypeScript', 'Node.js', 'C#', '.NET']) {
      expect(nodes.some((node) => node.technologies.includes(technology)), `missing technology ${technology}`).toBe(true);
    }
  });

  it('gives every Unit an independently learnable package, grounded content, and answered review set', () => {
    const { nodes, sources } = KNOWLEDGE_FOUNDATION_DATASET;
    const sourceIds = new Set(sources.map((source) => source.id));
    const units = nodes.filter((node) => node.kind === 'UNIT');

    for (const unit of units) {
      const content = unit.content;
      expect(content, `${unit.id} needs canonical Unit content`).toBeDefined();
      expect(content!.scope.length).toBeGreaterThan(60);
      expect(content!.inScope.length).toBeGreaterThanOrEqual(3);
      expect(content!.outOfScope.length).toBeGreaterThanOrEqual(2);
      expect(content!.outcomes.length).toBeGreaterThanOrEqual(3);
      expect(content!.coreIdeas.length).toBeGreaterThanOrEqual(3);
      expect(content!.reviewQuestions.length).toBeGreaterThanOrEqual(4);
      expect(content!.granularityRationale.trim().length).toBeGreaterThan(0);
      expect(content!.reviewQuestionRationale.trim().length).toBeGreaterThan(0);
      expect(content!.sourceIds.length).toBeGreaterThanOrEqual(1);
      expect(content!.sourceIds.every((id) => sourceIds.has(id))).toBe(true);
      const ideaIds = new Set(content!.coreIdeas.map((idea) => idea.id));
      expect(ideaIds.size).toBe(content!.coreIdeas.length);
      for (const idea of content!.coreIdeas) {
        expect(idea.explanation.trim().length).toBeGreaterThan(0);
        expect(idea.examples.length).toBeGreaterThanOrEqual(1);
        expect(idea.sourceIds.length).toBeGreaterThanOrEqual(1);
        expect(idea.sourceIds.every((id) => sourceIds.has(id))).toBe(true);
      }
      for (const question of content!.reviewQuestions) {
        expect(question.prompt.trim().length).toBeGreaterThan(0);
        expect(question.answer.trim().length).toBeGreaterThan(3);
        expect(question.explanation.trim().length).toBeGreaterThan(0);
        expect(question.coreIdeaIds.length).toBeGreaterThan(0);
        expect(question.coreIdeaIds.every((id) => ideaIds.has(id))).toBe(true);
        if (question.options || question.correctOption !== undefined) {
          expect(question.options?.length).toBeGreaterThanOrEqual(3);
          expect(question.correctOption).toBeGreaterThanOrEqual(0);
          expect(question.correctOption).toBeLessThan(question.options!.length);
          expect(question.answer).toContain(question.options![question.correctOption!]);
        }
      }
    }
  });

  it('curates directly usable learning references for all 22 Units without framework reading', () => {
    const { nodes, sources } = KNOWLEDGE_FOUNDATION_DATASET;
    const units = nodes.filter(node => node.kind === 'UNIT');
    expect(units).toHaveLength(22);
    for (const unit of units) {
      const references = unit.content!.learningReferences;
      expect(references?.length, unit.id).toBeGreaterThan(0);
      for (const ref of references!) {
        const source = sources.find(source => source.id === ref.sourceId)!;
        expect(source.category).toBe('KNOWLEDGE');
        expect(source.type).toMatch(/^(VIDEO|ARTICLE|TUTORIAL|DOCUMENTATION)$/);
        expect(source.language).toMatch(/^(vi|en)$/);
        expect(ref.supports.length).toBeGreaterThan(30);
        expect(ref.coreIdeaIds.every(id => unit.content!.coreIdeas.some(idea => idea.id === id))).toBe(true);
        expect(source.url).not.toMatch(/use-esco|onetcenter|csed\.acm|\/docs\.html$|\/user_guide\.html$/);
      }
      expect([...unit.content!.sourceIds, ...unit.content!.coreIdeas.flatMap(idea => idea.sourceIds)]
        .every(id => sources.find(source => source.id === id)?.category !== 'FRAMEWORK')).toBe(true);
    }
  });

  it('keeps canonical source evidence and reuse in one registry without microconcept Nodes', () => {
    const { nodes, relationships, sources } = KNOWLEDGE_FOUNDATION_DATASET;
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const sourceIds = new Set(sources.map((source) => source.id));
    const roleIds = new Set(nodes.filter((node) => node.kind === 'ROLE').map((node) => node.id));
    const skillIds = new Set(nodes.filter((node) => node.kind === 'SKILL').map((node) => node.id));
    const moduleIds = new Set(nodes.filter((node) => node.kind === 'MODULE').map((node) => node.id));
    const unitIds = new Set(nodes.filter((node) => node.kind === 'UNIT').map((node) => node.id));

    expect(sources.length).toBeGreaterThanOrEqual(12);
    expect(new Set(sources.map((source) => source.id)).size).toBe(sources.length);
    for (const source of sources) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.accessedAt).toMatch(/^2026-\d\d-\d\d$/);
      expect(source.version.length).toBeGreaterThan(1);
      expect(source.useBasis.length).toBeGreaterThan(35);
    }
    for (const node of nodes) {
      expect(node.language).toBe('en');
      if (node.kind !== 'UNIT') expect(node.content).toBeUndefined();
      expect(node.title).not.toMatch(/^(loop|join|equals|hashcode|endpoint|hook|function|command|prompt technique)\b/i);
    }
    expect(relationships.length).toBeGreaterThan(nodes.length);
    const relationKeys = new Set<string>();
    for (const relation of relationships) {
      const source = byId.get(relation.sourceId);
      const target = byId.get(relation.targetId);
      expect(source, `dangling source ${relation.sourceId}`).toBeDefined();
      expect(target, `dangling target ${relation.targetId}`).toBeDefined();
      expect(relation.sourceId).not.toBe(relation.targetId);
      const key = `${relation.sourceId}:${relation.type}:${relation.targetId}`;
      expect(relationKeys.has(key), `duplicate relation ${key}`).toBe(false);
      relationKeys.add(key);
      if (relation.type === 'Contains') {
        expect(
          (roleIds.has(relation.sourceId) && skillIds.has(relation.targetId))
          || (skillIds.has(relation.sourceId) && moduleIds.has(relation.targetId))
          || (moduleIds.has(relation.sourceId) && unitIds.has(relation.targetId)),
          `invalid containment ${key}`,
        ).toBe(true);
      } else {
        expect(source?.kind).toBe('UNIT');
        expect(target?.kind).toBe('UNIT');
      }
    }
    const unitParents = relationships.filter((relation) => relation.type === 'Contains' && unitIds.has(relation.targetId));
    expect(unitParents.some((relation) => relation.targetId === 'unit.sql')).toBe(true);
    expect(new Set(unitParents.map((relation) => relation.targetId)).size).toBeLessThan(unitParents.length);
    expect(nodes.filter((node) => node.kind === 'UNIT').every((node) => node.id.startsWith('unit.'))).toBe(true);
  });
});
