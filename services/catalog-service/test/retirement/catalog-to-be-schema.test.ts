import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(fileURLToPath(new URL('../../prisma/schema.prisma', import.meta.url)), 'utf8');
const proposal = schema.match(/model CreatorItemResourceProposal\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';

describe('Catalog TO-BE schema', () => {
  it('stores Creator Item mapping proposals without graph-era target fields', () => {
    expect(proposal).toContain('targetItemId     String');
    expect(proposal).toContain('@@unique([targetItemId, sourceKey])');
    expect(proposal).toContain('@@index([creatorId, courseVersionId, status])');
    expect(proposal).toContain('@@map("creator_item_resource_proposals")');
    expect(proposal).not.toMatch(/targetNodeId|targetKind|KnowledgeNode/);
  });

  it('does not include retired Catalog data models in the clean target schema', () => {
    expect(schema).not.toMatch(/^model (GoalLearningPack|LearningUnit|KnowledgeNode|KnowledgeResourceMapping|TechnologyOpportunity|LearningPath|SkillDomain)\s/m);
  });
});
