import { createHash } from 'node:crypto';
import { KNOWLEDGE_FOUNDATION_DATASET as dataset } from './dataset.js';
import { validateKnowledgeDataset } from '../../packages/types/src/knowledge-foundation-validation.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

async function main() {
const errors=validateKnowledgeDataset(dataset);
if(errors.length)throw new Error(errors.join('; '));
const datasetHash=createHash('sha256').update(JSON.stringify(dataset)).digest('hex');
const learning=dataset.nodes.flatMap(node=>node.content?.learningReferences??[]);
const learningSources=dataset.sources.filter(source=>learning.some(ref=>ref.sourceId===source.id));
const summary={datasetHash,nodes:dataset.nodes.length,units:dataset.nodes.filter(n=>n.kind==='UNIT').length,questions:dataset.nodes.flatMap(n=>n.content?.reviewQuestions||[]).length,relationships:dataset.relationships.length,sources:dataset.sources.length,
  learningReferences:learning.length,learningSources:learningSources.length,
  learningTypes:Object.fromEntries(['VIDEO','ARTICLE','TUTORIAL','DOCUMENTATION'].map(type=>[type,learningSources.filter(source=>source.type===type).length])),
  learningLanguages:Object.fromEntries(['vi','en'].map(language=>[language,learningSources.filter(source=>source.language===language).length]))};
const args=process.argv.slice(2);
const apply=args.includes('--apply');
const updateDrafts=args.includes('--update-drafts');
const publish=args.includes('--publish');
const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):value;
const same=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
if(!apply&&!publish&&!updateDrafts){console.log(JSON.stringify({...summary,mode:'validation-only'}));}
else{
  loadDevelopmentIdentityEnv();
  await resolveAndVerifyDevelopmentTargets(['auth','course']);
  const gateway='http://localhost:8000';
  async function call(path:string,method:string,body:unknown,token?:string){
    const response=await fetch(`${gateway}${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(180_000)});
    const result=await response.json();
    if(!response.ok||!result.success)throw new Error(`${method} ${path}: ${response.status} ${result.message||'request rejected'}`);
    return result.data;
  }
  const identities=resolveDevelopmentIdentities();
  const reviewer=identities.find(actor=>actor.role==='ADMIN')!;
  const login=async(email:string)=>{
    const data=await call('/auth/login','POST',{email,password:reviewer.password});
    if(typeof data.accessToken!=='string')throw new Error('Login did not return an access token');
    return data.accessToken as string;
  };
  if(apply){
    const token=await login('knowledge-importer@nexedu.test');
    const state=await call('/course/api/admin/knowledge/state','GET',undefined,token);
    const imported=await call('/course/api/admin/knowledge/import','POST',{dataset,expectedGraphRevision:state.revision},token);
    console.log(JSON.stringify({...summary,mode:'draft-import',result:imported}));
  }
  if(updateDrafts){
    const token=await login('knowledge-importer@nexedu.test');
    const state=await call('/course/api/admin/knowledge/state','GET',undefined,token);
    const rows=await call('/course/api/admin/knowledge/nodes','GET',undefined,token);
    const activeRows=rows.filter((row:{status:string})=>row.status!=='ARCHIVED');
    if(activeRows.length!==dataset.nodes.length||dataset.nodes.some(node=>!activeRows.some((row:{id:string,kind:string})=>row.id===node.id&&row.kind===node.kind))
      || !same([...state.relationships].sort((a,b)=>a.id.localeCompare(b.id)),[...dataset.relationships].sort((a,b)=>a.id.localeCompare(b.id)))
      || state.sources.some((source:{id:string})=>!dataset.sources.some(candidate=>candidate.id===source.id)))throw new Error('Draft refresh requires the same canonical node/relationship identity and no unrelated owner sources');
    let revision=state.revision;
    let sourcesChanged=!same([...state.sources].sort((a,b)=>a.id.localeCompare(b.id)),[...dataset.sources].sort((a,b)=>a.id.localeCompare(b.id)));
    let updatedNodes=0;
    for(const document of dataset.nodes){
      if(!sourcesChanged&&same(activeRows.find((row:{id:string})=>row.id===document.id)?.document,document))continue;
      const result=await call(`/course/api/admin/knowledge/nodes/${document.id}/draft`,'PUT',{
        document,expectedGraphRevision:revision,...(sourcesChanged?{sources:dataset.sources}:{}),
      },token);
      revision=result.graphRevision;sourcesChanged=false;updatedNodes++;
    }
    console.log(JSON.stringify({...summary,mode:'explicit-development-draft-update',updatedNodes,graphRevision:revision}));
  }
  if(publish){
    const note=args[args.indexOf('--review-note')+1];
    const reviewedHash=args[args.indexOf('--reviewed-hash')+1];
    if(!args.includes('--review-note')||!note||note.length<20||reviewedHash!==datasetHash)throw new Error('Publication requires an explicit review note and exact --reviewed-hash from content review');
    const selectedReviewer=args.includes('--reviewer-email')?args[args.indexOf('--reviewer-email')+1]:reviewer.email;
    if(![reviewer.email,'knowledge-reviewer@nexedu.test'].includes(selectedReviewer))throw new Error('Reviewer must be a configured development Admin or the separate Knowledge technical reviewer');
    const token=await login(selectedReviewer);
    const state=await call('/course/api/admin/knowledge/state','GET',undefined,token);
    const rows=await call('/course/api/admin/knowledge/nodes','GET',undefined,token);
    const activeRows=rows.filter((row:{status:string})=>row.status!=='ARCHIVED');
    if(activeRows.length!==dataset.nodes.length||dataset.nodes.some(node=>!same(activeRows.find((row:{id:string})=>row.id===node.id)?.document,node))
      || !same([...state.relationships].sort((a,b)=>a.id.localeCompare(b.id)),[...dataset.relationships].sort((a,b)=>a.id.localeCompare(b.id)))
      || !same([...state.sources].sort((a,b)=>a.id.localeCompare(b.id)),[...dataset.sources].sort((a,b)=>a.id.localeCompare(b.id))))throw new Error('Stored graph differs from reviewed dataset; review current owner state before publishing');
    // Explicit owner commands, separate reviewer account. Import never performs these implicitly.
    await call('/course/api/admin/knowledge/review','POST',{expectedGraphRevision:state.revision,decision:'APPROVED',note},token);
    const published=await call('/course/api/admin/knowledge/publish','POST',{expectedGraphRevision:state.revision},token);
    console.log(JSON.stringify({...summary,mode:'explicit-development-publication',result:published}));
  }
}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Knowledge import failed');process.exitCode=1;});
