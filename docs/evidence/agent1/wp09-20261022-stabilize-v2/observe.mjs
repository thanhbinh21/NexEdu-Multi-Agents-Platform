import fs from 'node:fs';
import path from 'node:path';
const output=process.env.WP09_SMOKE_EVIDENCE;
if(!output) throw new Error('Smoke evidence directory missing');
const nativeFetch=globalThis.fetch.bind(globalThis);
let calls=0;
globalThis.fetch=async(input,init)=>{
  const url=input instanceof Request ? input.url : String(input);
  if(url!=='https://api.groq.com/openai/v1/chat/completions') return nativeFetch(input,init);
  const call=++calls; const started=Date.now();
  const body=JSON.parse(init.body);
  const modelInput=JSON.parse(body.messages.find(m=>m.role==='user').content); const reviewedGoal=modelInput.reviewedGoal; const checkpoint=modelInput.checkpoint;
  const base={call,reviewedGoal,at:new Date().toISOString(),requestBytes:Buffer.byteLength(init.body),model:body.model,maxCompletionTokens:body.max_completion_tokens};
  fs.appendFileSync(path.join(output,'provider-transport.jsonl'),JSON.stringify({event:'DISPATCH',...base,checkpoint})+'\n');
  try {
    const response=await nativeFetch(input,init);
    let payload; try {payload=await response.clone().json();}catch{}
    const message=payload?.choices?.[0]?.message;
    fs.appendFileSync(path.join(output,'provider-transport.jsonl'),JSON.stringify({event:'RESPONSE',...base,elapsedMs:Date.now()-started,status:response.status,
      usage:payload?.usage,finishReason:payload?.choices?.[0]?.finish_reason,
      toolCalls:message?.tool_calls?.map(t=>({name:t.function?.name,arguments:t.function?.arguments})),
      content:message?.content,error:payload?.error ? {code:payload.error.code,type:payload.error.type,message:payload.error.message}:undefined,
      headers:Object.fromEntries([...response.headers].filter(([key])=>/^(x-ratelimit-|retry-after)/.test(key)))} )+'\n');
    return response;
  }catch(error){
    fs.appendFileSync(path.join(output,'provider-transport.jsonl'),JSON.stringify({event:'NETWORK_FAILURE',...base,elapsedMs:Date.now()-started,errorName:error?.name})+'\n');
    throw error;
  }
};
