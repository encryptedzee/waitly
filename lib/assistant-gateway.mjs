import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
import {assistantSpendStore,meteredDraft,draftModel,draftOutputLimit} from './assistant-metering.mjs';
import {aiConfigured,assistantModelExecutionReleased} from './ai-policy.mjs';
// OIDC only. Keep the configured model, bounded structured output and
// existing receipt accounting. No tools, fallbacks or external actions.
export async function assistantUsage(sql,uid){
 const [s]=await sql`SELECT to_regprocedure('public.waitly_ai_usage(text)') IS NOT NULL AS ready`;
 if(!s?.ready)return null;
 const [r]=await sql`SELECT waitly_ai_usage(${uid}) AS usage`;return r?.usage??null;
}
export function gatewayReceiptLookup({env=process.env,fetcher=fetch}={}){
 return async id=>{
  if(!env.VERCEL_OIDC_TOKEN?.trim())return null;
  try{
   const r=await fetcher('https://ai-gateway.vercel.sh/v1/generation?id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+env.VERCEL_OIDC_TOKEN},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3500)});
   return r.ok?parseJSONBytes(await readBoundedBody(r,64000)):null;
  }catch{return null}
 };
}
export async function callAssistant({sql,uid,messages,schema,name,env=process.env,fetcher=fetch}){
 if(!assistantModelExecutionReleased||!aiConfigured(env))throw Object.assign(Error('Live Assistant execution is not enabled.'),{status:503});
 const usage=await assistantUsage(sql,uid);
 if(!usage?.enabled)throw Object.assign(Error('Assistant spending controls are not enabled.'),{status:503});
 const request={model:draftModel,messages,max_tokens:draftOutputLimit,stream:false,response_format:{type:'json_schema',json_schema:{name,schema}}};
 const r=await meteredDraft({store:assistantSpendStore(sql,uid),request,send:async body=>{
  const response=await fetcher('https://ai-gateway.vercel.sh/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env.VERCEL_OIDC_TOKEN,'Content-Type':'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16000),body});
  // Bound the provider payload; a malformed or interrupted response retains
  // the reservation. Never retry inference or guess that a failure was free.
  return {ok:response.ok,status:response.status,json:async()=>parseJSONBytes(await readBoundedBody(response,256000))};
 },lookup:gatewayReceiptLookup({env,fetcher})});
 return r;
}
export function modelContent(result){
 const c=result?.choices?.[0];
 if(c?.finish_reason!=='stop'||typeof c.message?.content!=='string'||c.message.content.length>24000)throw Object.assign(Error('Assistant did not return a complete response.'),{status:502});
 try{return JSON.parse(c.message.content)}catch{throw Object.assign(Error('Assistant returned invalid structured output.'),{status:502})}
}
