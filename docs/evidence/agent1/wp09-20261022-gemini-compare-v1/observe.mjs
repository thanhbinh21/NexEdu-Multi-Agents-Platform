import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const output=process.env.WP09_SMOKE_EVIDENCE;
if(!output)throw Error('Comparison evidence directory missing');
const nativeFetch=globalThis.fetch.bind(globalThis);let calls=0;
const hash=s=>createHash('sha256').update(s).digest('hex');
const append=row=>fs.appendFileSync(path.join(output,'provider-transport.jsonl'),JSON.stringify(row)+'\n');
globalThis.fetch=async(input,init)=>{
  const url=input instanceof Request?input.url:String(input);
  if(!/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.1-flash-lite:(countTokens|generateContent)$/.test(url))return nativeFetch(input,init);
  const phase=url.endsWith(':countTokens')?'countTokens':'generateContent';
  const call=++calls,started=Date.now(),body=JSON.parse(init.body);
  const payload=phase==='countTokens'?body.generateContentRequest:body;
  const modelInput=JSON.parse(payload.contents[0].parts[0].text);
  const base={call,phase,at:new Date().toISOString(),requestBytes:Buffer.byteLength(init.body),requestSha256:hash(init.body),model:'gemini-3.1-flash-lite'};
  append({event:'DISPATCH',...base,modelInput,maxOutputTokens:payload.generationConfig.maxOutputTokens});
  try {
    const response=await nativeFetch(input,init);let data;
    try {data=await response.clone().json();}catch{}
    append({event:'RESPONSE',...base,elapsedMs:Date.now()-started,status:response.status,
      countedTokens:data?.totalTokens,usage:data?.usageMetadata,
      finishReason:data?.candidates?.[0]?.finishReason,
      functionCalls:data?.candidates?.[0]?.content?.parts?.filter(p=>p.functionCall).map(p=>p.functionCall),
      error:data?.error?{code:data.error.code,status:data.error.status,message:data.error.message,details:data.error.details}:undefined,
      retryAfter:response.headers.get('retry-after')});
    return response;
  }catch(error){append({event:'NETWORK_FAILURE',...base,elapsedMs:Date.now()-started,errorName:error?.name});throw error;}
};
