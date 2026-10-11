import type { KnowledgeExpansion, KnowledgeExpansionOptions, KnowledgeNodeDocument, KnowledgeRelationship } from './knowledge-foundation.js';

const normalizeTechnology=(value:string)=>value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const technologyAliases:Record<string,string[]>={
  'node.js':['node.js','nodejs','typescript','javascript'],nodejs:['node.js','nodejs','typescript','javascript'],
  '.net':['.net','dotnet','c#','asp.net','asp.net core'],dotnet:['.net','dotnet','c#','asp.net','asp.net core'],
  'c#':['c#','.net','dotnet','asp.net','asp.net core'],
  'asp.net core':['asp.net core','asp.net','.net','dotnet','c#'],
};
/** Matches composite tracks such as Java/Spring Boot to canonical technology tags. */
export function knowledgeTechnologyMatchesTrack(trackInput:string|null|undefined,tags:string[]):boolean {
  if(!trackInput?.trim())return true;
  const parts=trackInput.split('/').flatMap(value=>value.split(/[+,&]/)).map(normalizeTechnology).filter(Boolean);
  const normalizedTags=tags.map(normalizeTechnology);
  return parts.some(part=>(technologyAliases[part]||[part]).some(alias=>normalizedTags.includes(alias)));
}

export function expandKnowledgeGraph(nodes: KnowledgeNodeDocument[], relationships: KnowledgeRelationship[], entryId: string, options: KnowledgeExpansionOptions = {}): KnowledgeExpansion {
  const byId=new Map(nodes.map(node=>[node.id,node]));
  const entry=byId.get(entryId);
  if(!entry) throw new Error('Unknown knowledge entry');
  const result:KnowledgeExpansion={entryId,unitIds:[],missingPrerequisites:[],choices:[],contexts:{}};
  const normalize=(value:string)=>normalizeTechnology(value);
  const technologyMatches=(tags:string[])=>knowledgeTechnologyMatchesTrack(options.technology,tags);
  const visited=new Set<string>(), selectedUnits=new Set<string>();
  const membership=relationships.filter(edge=>edge.type==='Contains' && byId.has(edge.sourceId) && byId.has(edge.targetId));
  const addContext=(id:string,context:string)=>{if(!result.contexts[id])result.contexts[id]=[];if(context && !result.contexts[id].includes(context))result.contexts[id].push(context);};
  const walk=(id:string,context:string)=>{
    const node=byId.get(id)!;
    if(node.kind==='UNIT'){
      addContext(id,context);
      if(!selectedUnits.has(id)){selectedUnits.add(id);result.unitIds.push(id);}
      return;
    }
    // Traverse reused parents for distinct contexts, but protect malformed cyclic input.
    if(visited.has(id))return;
    visited.add(id);
    const children=membership.filter(edge=>edge.sourceId===id).sort((a,b)=>a.order-b.order||a.targetId.localeCompare(b.targetId));
    const groups=new Map<string,KnowledgeRelationship[]>();
    for(const edge of children) if(edge.alternativeGroup) groups.set(edge.alternativeGroup,[...(groups.get(edge.alternativeGroup)||[]),edge]);
    const handledGroups=new Set<string>();
    for(const edge of children){
      if(!edge.alternativeGroup){
        if(edge.technologies?.length && !technologyMatches(edge.technologies))continue;
        if(edge.optional && !options.includeOptional)continue;
        walk(edge.targetId,edge.context);
        continue;
      }
      const group=edge.alternativeGroup;
      if(handledGroups.has(group))continue;
      handledGroups.add(group);
      const edges=groups.get(group)!;
      const key=`${id}:${group}`;
      const explicit=options.choices?.[key];
      if(explicit && !edges.some(edge=>edge.targetId===explicit))throw new Error(`Invalid alternative selection ${key}`);
      const matching=edges.filter(edge=>technologyMatches(edge.technologies||byId.get(edge.targetId)!.technologies));
      // Unknown track leaves choice unselected so users can inspect and choose explicitly.
      const selected=explicit ? edges.find(edge=>edge.targetId===explicit) : (edges[0].optional && !options.includeOptional ? undefined : options.technology ? matching[0] : edges.find(edge=>edge.technologies?.some(t=>entry.technologies.map(normalize).includes(normalize(t))))||edges[0]);
      result.choices.push({parentId:id,group,required:!edges[0]!.optional,options:edges.map(edge=>edge.targetId),selected:selected?.targetId||null});
      if(selected)walk(selected.targetId,selected.context);
    }
    visited.delete(id);
  };
  walk(entryId,'Directly selected');
  // Emit Units in instructional membership order; prerequisites remain explicit notices.
  const visitedChoices=new Set(result.choices.map(c=>`${c.parentId}:${c.group}`));
  for(const key of Object.keys(options.choices||{})) if(!visitedChoices.has(key))throw new Error(`Invalid alternative context ${key}`);
  const missing=new Set<string>();
  for(const id of result.unitIds){
    const requirements=relationships.filter(edge=>edge.type==='Requires' && edge.sourceId===id);
    const groups=new Map<string,KnowledgeRelationship[]>();
    for(const edge of requirements){
      if(edge.prerequisiteGroup){groups.set(edge.prerequisiteGroup,[...(groups.get(edge.prerequisiteGroup)||[]),edge]);continue;}
      if(!selectedUnits.has(edge.targetId))missing.add(edge.targetId);
    }
    for(const edges of groups.values()){
      if(edges.some(edge=>selectedUnits.has(edge.targetId)))continue;
      const candidate=edges.find(edge=>technologyMatches(edge.technologies||byId.get(edge.targetId)?.technologies||[]))||edges[0];
      missing.add(candidate.targetId);
    }
  }
  result.missingPrerequisites=[...missing];
  return result;
}
