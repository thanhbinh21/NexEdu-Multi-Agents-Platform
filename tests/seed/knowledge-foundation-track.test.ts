import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_FOUNDATION_DATASET as data } from '../../scripts/knowledge-foundation/dataset.js';
import { expandKnowledgeGraph } from '../../packages/types/src/knowledge-foundation-expansion.js';

describe('canonical multi-role and technology walkthrough', () => {
  it.each(['Java','Go','Python','TypeScript','C#'])('supports Backend %s without mandatory unrelated runtimes',technology=>{
    const path=expandKnowledgeGraph(data.nodes,data.relationships,'role.backend-developer',{technology});
    expect(path.unitIds).toContain('unit.sql');
    expect(new Set(path.unitIds).size).toBe(path.unitIds.length);
    const language=data.nodes.find(node=>node.kind==='UNIT' && node.technologies.includes(technology) && node.title.includes('Fundamentals'));
    expect(path.unitIds).toContain(language!.id);
    if(technology!=='TypeScript')expect(path.unitIds).not.toContain('unit.nodejs-backend-fundamentals');
  });
  it('uses one SQL identity across Backend and Data entry points',()=>{
    for(const role of ['role.backend-developer','role.data-engineer'])expect(expandKnowledgeGraph(data.nodes,data.relationships,role,{technology:'Python'}).unitIds).toContain('unit.sql');
    expect(data.nodes.filter(n=>n.id==='unit.sql')).toHaveLength(1);
  });
});
