import { KNOWLEDGE_NODE_KINDS, KNOWLEDGE_SOURCE_TYPES, type KnowledgeSource, type CanonicalKnowledgeDataset, type KnowledgeNodeDocument, type KnowledgeRelationship } from './knowledge-foundation.js';

const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const unique = (items: string[]) => new Set(items).size === items.length;
const ranks = { ROLE: 0, SKILL: 1, MODULE: 2, UNIT: 3 };

const youtubeHost = (hostname: string) => /^(?:www\.|m\.)?youtube\.com$/.test(hostname);
const videoId = (value: string) => /^[A-Za-z0-9_-]{11}$/.test(value);
const calendarDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function seekableVideo(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (youtubeHost(parsed.hostname) && parsed.pathname === '/watch' && videoId(parsed.searchParams.get('v') ?? ''))
      || (parsed.hostname === 'youtu.be' && videoId(parsed.pathname.slice(1)));
  } catch { return false; }
}

export function validateKnowledgeSource(source: KnowledgeSource): string[] {
  const errors: string[] = [];
  if (![source.id,source.title,source.organization,source.version,source.useBasis].every(nonempty)
    || typeof source.url !== 'string' || !/^https:\/\//.test(source.url) || !calendarDate(source.accessedAt)) errors.push(`invalid source provenance ${source.id}`);
  if ((source.type !== undefined && !KNOWLEDGE_SOURCE_TYPES.includes(source.type))
    || (source.language !== undefined && (typeof source.language !== 'string' || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(source.language)))
    || (source.category !== undefined && !['KNOWLEDGE','FRAMEWORK'].includes(source.category))
    || (source.durationSeconds !== undefined && (source.type !== 'VIDEO' || !Number.isSafeInteger(source.durationSeconds) || source.durationSeconds <= 0))) {
    errors.push(`invalid source metadata ${source.id}`);
  }
  try {
    const url = new URL(source.url);
    if (url.protocol !== 'https:' || url.username || url.password) errors.push(`invalid source URL ${source.id}`);
    if (source.type === 'VIDEO' && (youtubeHost(url.hostname) || url.hostname === 'youtu.be')
      && !(seekableVideo(source.url) || (youtubeHost(url.hostname) && url.pathname === '/playlist'
        && /^[A-Za-z0-9_-]{10,150}$/.test(url.searchParams.get('list') ?? '')))) errors.push(`video needs a direct watch or playlist URL ${source.id}`);
  } catch { errors.push(`invalid source URL ${source.id}`); }
  return errors;
}

/** Editorial shape and graph integrity preflight, never an automatic correctness review. */
export function validateKnowledgeDataset(data: CanonicalKnowledgeDataset): string[] {
  const errors: string[] = [];
  const nodes = new Map<string, KnowledgeNodeDocument>();
  const sourceIds = new Set<string>();
  const sources = new Map(data.sources.map(source => [source.id, source]));
  const titles = new Set<string>();
  if (data.schemaVersion !== 1 || !nonempty(data.id)) errors.push('invalid dataset identity/schemaVersion');
  for (const source of data.sources) {
    if (sourceIds.has(source.id)) errors.push(`duplicate source ${source.id}`);
    sourceIds.add(source.id);
    errors.push(...validateKnowledgeSource(source));
  }
  const refs = (ids: string[], owner: string) => {
    if (!unique(ids)) errors.push(`duplicate source references ${owner}`);
    for (const id of ids) if (!sourceIds.has(id)) errors.push(`missing source ${id} for ${owner}`);
  };
  for (const node of data.nodes) {
    if (nodes.has(node.id)) errors.push(`duplicate node ${node.id}`);
    nodes.set(node.id, node);
    if (!KNOWLEDGE_NODE_KINDS.includes(node.kind) || !/^[a-z0-9][a-z0-9._-]{2,119}$/.test(node.id)
      || ![node.title,node.summary,node.language].every(nonempty)) errors.push(`invalid node identity ${node.id}`);
    const titleKey=`${node.kind}:${node.language}:${node.title.normalize('NFKC').trim().toLowerCase()}`;
    if (titles.has(titleKey)) errors.push(`duplicate title ${node.title}`);
    titles.add(titleKey);
    if (node.sourceIds) refs(node.sourceIds,node.id);
    if (node.kind !== 'UNIT') {
      if (node.content) errors.push(`only Units own content: ${node.id}`);
      if (!node.competency.length || !node.competency.every(nonempty)) errors.push(`missing competency scope ${node.id}`);
      continue;
    }
    const content = node.content;
    if (!content) { errors.push(`missing Unit content ${node.id}`); continue; }
    if (![content.scope,content.granularityRationale,content.reviewQuestionRationale].every(nonempty)
      || !content.inScope.length || !content.outOfScope.length || !content.outcomes.length
      || ![...content.inScope,...content.outOfScope,...content.outcomes].every(nonempty)) errors.push(`incomplete Unit scope ${node.id}`);
    if (!content.coreIdeas.length || !content.reviewQuestions.length || !content.sourceIds.length) errors.push(`incomplete Unit core/review/sources ${node.id}`);
    refs(content.sourceIds,node.id);
    const ideaIds = content.coreIdeas.map(idea=>idea.id);
    const questionIds = content.reviewQuestions.map(question=>question.id);
    if (!unique(ideaIds) || !unique(questionIds)) errors.push(`duplicate content identifiers ${node.id}`);
    const unitSourceIds = [...content.sourceIds, ...content.coreIdeas.flatMap(idea => idea.sourceIds)];
    if (unitSourceIds.some(id => sources.get(id)?.category === 'FRAMEWORK')) errors.push(`framework is not a Unit learning source ${node.id}`);
    const learning = content.learningReferences;
    if (learning !== undefined) {
      if (!Array.isArray(learning) || learning.length > 30) errors.push(`invalid learning reference list ${node.id}`);
      else {
        const used = new Set<string>();
        for (const ref of learning) {
          if (!ref || typeof ref !== 'object' || !nonempty(ref.sourceId) || !nonempty(ref.supports)
            || ref.supports.length > 2000 || !Array.isArray(ref.coreIdeaIds) || !ref.coreIdeaIds.length
            || !unique(ref.coreIdeaIds) || ref.coreIdeaIds.some(id => !ideaIds.includes(id))
            || (ref.section !== undefined && (!nonempty(ref.section) || ref.section.length > 500))) {
            errors.push(`invalid learning reference ${node.id}`); continue;
          }
          const source = sources.get(ref.sourceId);
          if (!source || !source.type || !source.language || source.category === 'FRAMEWORK' || used.has(ref.sourceId)) errors.push(`invalid learning reference source/framework ${node.id}:${ref.sourceId}`);
          used.add(ref.sourceId);
          const timed = ref.startSeconds !== undefined || ref.endSeconds !== undefined;
          if (timed && (source?.type !== 'VIDEO' || !seekableVideo(source.url) || !Number.isSafeInteger(ref.startSeconds) || ref.startSeconds! < 0
            || (ref.endSeconds !== undefined && (!Number.isSafeInteger(ref.endSeconds) || ref.endSeconds <= ref.startSeconds!))
            || (source?.durationSeconds !== undefined && (ref.startSeconds! >= source.durationSeconds || (ref.endSeconds ?? 0) > source.durationSeconds)))) errors.push(`invalid learning reference timing ${node.id}:${ref.sourceId}`);
        }
      }
    }
    const covered = new Set<string>();
    let examples = 0;
    for (const idea of content.coreIdeas) {
      if (![idea.id,idea.title,idea.explanation].every(nonempty) || !idea.sourceIds.length) errors.push(`incomplete core idea ${node.id}:${idea.id}`);
      refs(idea.sourceIds,`${node.id}:${idea.id}`);
      for (const example of idea.examples) {
        examples++;
        if (![example.title,example.explanation].every(nonempty)) errors.push(`incomplete example ${node.id}:${idea.id}`);
      }
    }
    if (!examples) errors.push(`missing worked example ${node.id}`);
    for (const q of content.reviewQuestions) {
      if (![q.id,q.prompt,q.answer,q.explanation].every(nonempty) || !q.coreIdeaIds.length) errors.push(`incomplete answered review question ${node.id}:${q.id}`);
      for (const id of q.coreIdeaIds) {
        if (!ideaIds.includes(id)) errors.push(`missing core idea ${node.id}:${id}`);
        else covered.add(id);
      }
      if (q.options !== undefined || q.correctOption !== undefined) {
        if (!q.options || q.options.length < 2 || !q.options.every(nonempty) || !unique(q.options)
          || !Number.isInteger(q.correctOption) || q.correctOption! < 0 || q.correctOption! >= q.options.length) errors.push(`invalid correctOption/options ${node.id}:${q.id}`);
      }
    }
    for (const id of ideaIds) if (!covered.has(id)) errors.push(`uncovered core idea ${node.id}:${id}`);
  }
  const edgeIds = new Set<string>();
  const signatures = new Set<string>();
  const groups = new Map<string, KnowledgeRelationship[]>();
  for (const edge of data.relationships) {
    if (edgeIds.has(edge.id)) errors.push(`duplicate relationship id ${edge.id}`);
    edgeIds.add(edge.id);
    const signature=`${edge.type}:${edge.sourceId}:${edge.targetId}`;
    if (signatures.has(signature)) errors.push(`duplicate relationship ${signature}`);
    signatures.add(signature);
    const from=nodes.get(edge.sourceId), to=nodes.get(edge.targetId);
    if (!from || !to) { errors.push(`missing endpoint ${edge.id}`); continue; }
    if (from.id===to.id) errors.push(`self-loop ${edge.id}`);
    if (!['Contains','Requires'].includes(edge.type) || !Number.isSafeInteger(edge.order) || edge.order < 0 || !nonempty(edge.context)) errors.push(`invalid relationship ${edge.id}`);
    if (edge.type==='Contains' && ranks[to.kind]!==ranks[from.kind]+1) errors.push(`Contains must connect adjacent tiers ${edge.id}`);
    if (edge.type==='Requires' && (from.kind!=='UNIT' || to.kind!=='UNIT')) errors.push(`Requires must connect Units ${edge.id}`);
    if (edge.type==='Requires' && (edge.optional || edge.alternativeGroup)) errors.push(`Requires optional/alternative metadata invalid ${edge.id}`);
    if (edge.type==='Contains' && edge.prerequisiteGroup) errors.push(`Contains prerequisiteGroup invalid ${edge.id}`);
    if (edge.alternativeGroup) {
      const key=`${edge.sourceId}:${edge.alternativeGroup}`;
      groups.set(key,[...(groups.get(key)||[]),edge]);
    }
  }
  for (const [key,edges] of groups) {
    if (edges.length < 2 || edges.some(e=>e.optional!==edges[0].optional)) errors.push(`invalid Alternative group ${key}`);
  }
  for (const type of ['Contains','Requires'] as const) {
    const children = new Map<string,string[]>();
    for (const e of data.relationships.filter(e=>e.type===type)) children.set(e.sourceId,[...(children.get(e.sourceId)||[]),e.targetId]);
    const visited=new Set<string>(), active=new Set<string>();
    const visit=(id:string):boolean=>{
      if(active.has(id)) return true;
      if(visited.has(id)) return false;
      active.add(id);
      for(const child of children.get(id)||[]) if(visit(child)) return true;
      active.delete(id);visited.add(id);return false;
    };
    for(const id of nodes.keys()) if(visit(id)){errors.push(`${type} cycle detected`);break;}
  }
  return errors;
}
