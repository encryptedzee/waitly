import {neon} from '@neondatabase/serverless';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {mayUseAssistant,mayUseBusinessMonitoring} from '../../../lib/access-policy.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {assistantUsage,callAssistant,gatewayReceiptLookup,modelContent} from '../../../lib/assistant-gateway.mjs';
import {assistantSpendStore,settleKnownGeneration} from '../../../lib/assistant-metering.mjs';
import {aiConfigured,assistantModelExecutionReleased} from '../../../lib/ai-policy.mjs';
import {reviewRequest,reviewEvidence,reviewInstructions,reviewSchema,checkedReview} from '../../../lib/assistant-review.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
async function evidence(sql,uid,b){
 const [r]=await sql`SELECT r.status,r.reported_days,r.week_viewed,r.week_purchased,r.kinds FROM waitly_native_monitor_runs r JOIN waitly_native_monitors a ON a.id=r.monitor_id WHERE a.owner_uid=${uid} AND a.id=${b.id}::uuid AND r.run_date=${b.runDate}::date AND r.run_date>=((now() AT TIME ZONE 'UTC')::date)-90 AND r.status IN ('completed','blocked','failed','abandoned') AND cardinality(r.notified_kinds)>0`;
 if(!r)throw Object.assign(Error('Monitoring finding unavailable.'),{status:404});
 return reviewEvidence(r);
}
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=parseJSONBytes(await readBoundedBody(req,2048));if(!b||Array.isArray(b)||typeof b!=='object')throw Error('Invalid request');if(['usage','reconcile'].includes(b.action)){if(Object.keys(b).length!==1)throw Error('Invalid request')}else b=reviewRequest(b)}catch(e){return reply({error:'Invalid Assistant request'},e.status||400)}
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'assistant');await limitActor(sql,'assistant_owner',uid);
 const usage=await assistantUsage(sql,uid);
 if(b.action==='usage')return reply({usage,canReview:false});
 if(!usage)return reply({error:'Assistant accounting unavailable'},503);
 if(b.action==='reconcile'){
  // No generation or cost can be provided by the browser. A downgraded
  // owner may still settle an existing receipt. This never calls inference.
  const store=assistantSpendStore(sql,uid),prior=await store.pending();
  if(!prior)return reply({state:'clear',usage:await assistantUsage(sql,uid)});
  if(prior.state!=='awaiting_cost')return reply({state:'review_required',usage});
  await limitActor(sql,'ai_reconcile_owner',uid);await limitActor(sql,'ai_reconcile_global','all');
  const result=await settleKnownGeneration(store,prior,gatewayReceiptLookup());
  return reply({state:result==='overrun'?'review_required':['settled','already_settled'].includes(result)?'clear':'pending',usage:await assistantUsage(sql,uid)});
 }
 const access=await readAccountAccess(sql,uid);
 if(!mayUseAssistant(access)||!mayUseBusinessMonitoring(access))return reply({error:'Business Assistant access is not enabled.'},403);
 if(!assistantModelExecutionReleased||!aiConfigured()||!usage.enabled)return reply({error:'Live Assistant execution is not enabled.'},503);
 const e=await evidence(sql,uid,b);
 await limitActor(sql,'ai_owner',uid);await limitActor(sql,'ai_global','all');
 const r=await callAssistant({sql,uid,messages:[{role:'system',content:reviewInstructions},{role:'user',content:JSON.stringify(e)}],schema:reviewSchema(e),name:'waitly_review_steps'});
 if(!r.response.ok)return reply({error:r.response.status===429?'Assistant temporarily rate limited.':'Assistant model unavailable.'},r.response.status===429?429:503);
 const steps=checkedReview(modelContent(r.result),e);
 // Do not return a review if entitlement or the underlying retained finding
 // disappeared while the external model was running. Costs remain recorded.
 const after=await readAccountAccess(sql,uid);
 if(!mayUseAssistant(after)||!mayUseBusinessMonitoring(after)||JSON.stringify(await evidence(sql,uid,b))!==JSON.stringify(e))return reply({error:'Review context changed. Refresh records.'},409);
 return reply({steps,coverage:'unverified',costStatus:['settled','already_settled'].includes(r.costStatus)?'settled':r.costStatus==='overrun'?'review_required':'pending'});
 }catch(e){return reply({error:[401,403,404,409,429,503].includes(e?.status)?e.message:'Assistant could not complete the request.'},[400,401,403,404,409,429,502,503].includes(e?.status)?e.status:503)}}
