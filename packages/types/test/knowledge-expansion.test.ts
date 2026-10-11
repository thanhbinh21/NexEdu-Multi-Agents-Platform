import { describe, expect, it } from 'vitest';
import { expandKnowledgeGraph } from '../src/knowledge-foundation-expansion.js';
import type { KnowledgeNodeDocument, KnowledgeRelationship } from '../src/knowledge-foundation.js';
const nodes = ['role','skill','module','module2','java','python','sql','docker','node'].map((id):KnowledgeNodeDocument=>({ id,kind:id==='role'?'ROLE':id==='skill'?'SKILL':id.startsWith('module')?'MODULE':'UNIT',title:id,summary:id,language:'en',domains:[],technologies:[],competency:[] }));
const e=(sourceId:string,targetId:string,other:Partial<KnowledgeRelationship>={}):KnowledgeRelationship=>({id:`${sourceId}-${targetId}`,sourceId,targetId,type:'Contains',optional:false,order:0,context:`Used for ${sourceId}`,...other});
const edges=[e('role','skill'),e('skill','module'),e('skill','module2'),e('module','java',{alternativeGroup:'language',technologies:['Java']}),e('module','python',{alternativeGroup:'language',technologies:['Python']}),e('module','sql'),e('module2','sql'),e('module2','docker',{optional:true}),e('module','node',{optional:true,technologies:['Node.js']}),e('node','python',{type:'Requires'})];
describe('four-tier traversal and flexible track selection',()=>{
  it('selects one track and deduplicates shared Units while retaining contexts',()=>{
    const result=expandKnowledgeGraph(nodes,edges,'role',{technology:'Python'});
    expect(result.unitIds).toEqual(['python','sql']);
    expect(result.contexts.sql).toEqual(['Used for module','Used for module2']);
    expect(result.choices[0].selected).toBe('python');
  });
  it('includes optional packages deliberately and warns about real prerequisites',()=>{
    const result=expandKnowledgeGraph(nodes,edges,'module',{technology:'Node.js',includeOptional:true});
    expect(result.unitIds).toContain('node');
    expect(result.missingPrerequisites).toContain('python');
  });
  it('starts at a Unit without a Role and does not infer evidence',()=>{
    expect(expandKnowledgeGraph(nodes,edges,'node').unitIds).toEqual(['node']);
    expect(expandKnowledgeGraph(nodes,edges,'node').missingPrerequisites).toEqual(['python']);
  });
  it('honors explicit valid choices and rejects invalid selections',()=>{
    expect(expandKnowledgeGraph(nodes,edges,'role',{choices:{'module:language':'python'}}).unitIds).toContain('python');
    expect(()=>expandKnowledgeGraph(nodes,edges,'role',{choices:{'module:language':'sql'}})).toThrow('Invalid alternative');
    expect(()=>expandKnowledgeGraph(nodes,edges,'missing')).toThrow('Unknown knowledge');
  });
  it('interprets Requires groups as OR and ungrouped edges as AND',()=>{
    const requirements=[e('node','java',{type:'Requires',prerequisiteGroup:'language'}),e('node','python',{type:'Requires',prerequisiteGroup:'language'}),e('node','sql',{type:'Requires'})];
    const result=expandKnowledgeGraph(nodes,[...edges.filter(e=>e.type==='Contains'),...requirements],'role',{technology:'Java',includeOptional:true,choices:{'module:language':'java'}});
    expect(result.missingPrerequisites).toEqual([]);
  });
});
