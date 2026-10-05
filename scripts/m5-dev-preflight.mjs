#!/usr/bin/env node
// New DEV preflight only. Never mutates historical benchmark artifacts.
import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { buildRecoveryPrompt } from './m5-recovery.mjs';
import { buildProviderResponseSchema } from './m5-benchmark.mjs';

const args=process.argv.slice(2), provider=args.includes('--gemini')?'gemini':'groq';
if(!args.includes('--authorized-dev-preflight'))throw Error('AUTHORIZATION_FLAG_REQUIRED');
const diagnostic=args.includes('--diagnose');
const env=parseEnv(fs.readFileSync('.env','utf8'));
const secrets=[env.GEMINI_API_KEY,env.GROQ_API_KEY].filter(Boolean);
const key=env[provider==='gemini'?'GEMINI_API_KEY':'GROQ_API_KEY']?.trim();
const file='scripts/fixtures/m5-dev-observations.jsonl';
function record(row){const safe={observedAt:new Date().toISOString(),stage:'M5_S0_DEV_PREFLIGHT',dataClass:'SYNTHETIC',billingAuthorized:false,...row};fs.appendFileSync(file,JSON.stringify(safe)+'\n');console.log(JSON.stringify(safe));}
function safeError(error){
  const message=String(error?.message||'');
  const known=['invalid_json_schema','json_validate_failed','invalid_request_error','invalid_api_key','rate_limit_exceeded','model_not_found','permission_denied'];
  const code=known.includes(error?.code)?error.code:'UNKNOWN';
  const issueTerms=['minLength','maxLength','minItems','maxItems','additionalProperties','reasoning_effort','include_reasoning','schema','max_completion_tokens'];
  return {code,type:known.includes(error?.type)?error.type:'UNKNOWN',issueTerms:issueTerms.filter(term=>message.includes(term)),hints:{unsupported:/not supported|unsupported|not permitted|not allowed/i.test(message),schema:/schema/i.test(message),truncated:/truncat|token limit|max.*tokens/i.test(message),failedGeneration:/failed to generate|generation failed|failed_generation/i.test(message)},containsCredential:secrets.some(secret=>message.includes(secret))};
}
async function run(){
  record({provider,credential:key?'PRESENT':'MISSING'});if(!key){process.exitCode=1;return;}
  const headers={'content-type':'application/json',...(provider==='gemini'?{'x-goog-api-key':key}:{authorization:`Bearer ${key}`})};
  const base=provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta':'https://api.groq.com/openai/v1';
  const metadata=await fetch(base+(provider==='gemini'?'/models?pageSize=1000':'/models'),{headers,signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!metadata.ok){record({provider,kind:'models',httpStatus:metadata.status});process.exitCode=1;return;}
  const data=await metadata.json(),models=provider==='gemini'?data.models:data.data;
  const wanted=provider==='gemini'?['models/gemini-3.8-flash','models/gemini-3.6-flash']:['openai/gpt-oss-120b'];
  const available=wanted.filter(id=>models?.some(model=>(provider==='gemini'?model.name:model.id)===id));
  record({provider,kind:'models',httpStatus:metadata.status,modelCount:models?.length,available,complete:!data.nextPageToken});
  const model=available[0];if(!model){process.exitCode=1;return;}
  let schema={type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false};
  let prompt='Synthetic connection test. Return JSON {"ok":true} only.';
  if(diagnostic){const c=JSON.parse(fs.readFileSync('scripts/fixtures/m5-recovery-corpus-v2.json','utf8'));const task=c.tasks[0];const sources=task.sourceIds.map(id=>c.sources.find(s=>s.id===id));schema=buildProviderResponseSchema(sources);prompt=buildRecoveryPrompt(task,sources);}
  const endpoint=provider==='gemini'?`${base}/${model}:generateContent`:`${base}/chat/completions`;
  const body=provider==='gemini'?{contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:2000,responseFormat:{text:{mimeType:'APPLICATION_JSON',schema}},thinkingConfig:{thinkingLevel:'LOW'}}}:{model,messages:[{role:'user',content:prompt}],max_completion_tokens:2000,reasoning_effort:'low',include_reasoning:false,response_format:{type:'json_schema',json_schema:{name:'m5_dev_probe',strict:true,schema}}};
  const started=performance.now();const response=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000),redirect:'error'});
  const payload=await response.json();const text=provider==='gemini'?payload.candidates?.[0]?.content?.parts?.filter(part=>!part.thought).map(part=>part.text||'').join(''):payload.choices?.[0]?.message?.content;
  let jsonValid=false,ok=false;try{const parsed=JSON.parse(text);jsonValid=true;ok=parsed.ok===true&&Object.keys(parsed).length===1;}catch{}
  record({provider,model,kind:diagnostic?'CONTRACT_DIAGNOSTIC_NOT_BENCHMARK':'BASIC_GENERATION',httpStatus:response.status,latencyMs:Math.round(performance.now()-started),jsonValid,smokeValid:diagnostic?null:ok,...(!response.ok?{diagnosis:safeError(payload.error)}:{}),usage:Object.fromEntries(Object.entries((provider==='gemini'?payload.usageMetadata:payload.usage)||{}).filter(([name,value])=>/^(promptTokenCount|candidatesTokenCount|totalTokenCount|thoughtsTokenCount|prompt_tokens|completion_tokens|total_tokens)$/.test(name)&&Number.isFinite(value)))});
  if(!response.ok||!jsonValid)process.exitCode=1;
}
await run().catch(error=>{record({provider,status:error?.name==='TimeoutError'?'TIMEOUT':'NETWORK_OR_PARSE_ERROR'});process.exitCode=1;});
