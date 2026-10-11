import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {DraftTextProviderAdapterV4} from '../services/course-service/src/draft-assistance/text-provider-v4.ts';
const env=parseEnv(fs.readFileSync('.env','utf8'));
const path='scripts/fixtures/m5-v7-provider-qualification.jsonl';
const fd=fs.openSync(path,'wx');
const record=row=>{const value={observedAt:new Date().toISOString(),classification:'TECHNICAL_DEVELOPMENT_EVIDENCE',billingAuthorized:false,...row};fs.writeSync(fd,JSON.stringify(value)+'\n');console.log(JSON.stringify(value));};
try {
 const listings={};
 for(const provider of ['gemini','groq']) {
  const key=env[provider==='gemini'?'GEMINI_API_KEY':'GROQ_API_KEY'];
  try {
   const response=await fetch(provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000':'https://api.groq.com/openai/v1/models',{headers:provider==='gemini'?{'x-goog-api-key':key}:{authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
   const payload=response.ok?await response.json():{};
   listings[provider]=(provider==='gemini'?payload.models:payload.data)?.map(m=>({id:m.name?.replace(/^models\//,'')||m.id,methods:m.supportedGenerationMethods}))||[];
   record({event:'MODEL_LIST',provider,httpStatus:response.status,models:listings[provider],morePages:Boolean(payload.nextPageToken)});
  }catch{record({event:'MODEL_LIST',provider,code:'NETWORK_OR_TIMEOUT'});listings[provider]=[];}
 }
 const cm2=listings.gemini.filter(m=>/gemini-(?:3[.-]?[67]|2[.-]?8)/i.test(m.id));
 record({event:'CM2_MAPPING',credentialVariable:'GEMINI_API_KEY',requestedFamilies:['36','37','28'],listedCandidates:cm2.map(m=>m.id)});
 let geminiUsable=false;
 const candidates=[...cm2.map(m=>['gemini',m.id]),...listings.groq.filter(m=>m.id==='openai/gpt-oss-120b').map(m=>['groq',m.id])];
 async function check(provider,model){
  const start=Date.now();
  try {
   const result=await new DraftTextProviderAdapterV4().generate({dataClassification:'SYNTHETIC',candidates:[{provider,model,apiKey:env[provider==='gemini'?'GEMINI_API_KEY':'GROQ_API_KEY']}],prompt:'Synthetic connection check. Return only {"ok":true}.',schema:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false},responseMode:'JSON_OBJECT',retry503:false,timeoutMs:10000,maxOutputTokens:256});
   let valid=false;try{const value=JSON.parse(result.text);valid=value.ok===true&&Object.keys(value).length===1;}catch{}
   record({event:'SMOKE',provider,model,valid,latencyMs:Date.now()-start,attempts:result.attempts,usage:result.usage});return valid;
  }catch(error){record({event:'SMOKE',provider,model,valid:false,code:error.code||'LOCAL_FAILURE',latencyMs:Date.now()-start,attempts:error.attempts||[]});return false;}
 }
 for(const [provider,model] of candidates){const valid=await check(provider,model);if(provider==='gemini'&&valid)geminiUsable=true;}
 if(!geminiUsable){const pro=listings.gemini.find(m=>/^gemini-1\.5-pro(?:$|-)/.test(m.id)&&m.methods?.includes('generateContent'));if(pro)await check('gemini',pro.id);else record({event:'GEMINI_1_5_PRO',disposition:'NOT_LISTED_NOT_CONFIRMED_SUPPORTED_NO_CALL'});}
}finally{fs.closeSync(fd);}
