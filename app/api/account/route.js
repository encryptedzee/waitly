import {polarAllowedFor,polarConfigFor,polarProduct} from '../../../lib/polar-plus.mjs';
import {neon} from '@neondatabase/serverless';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {readCommercialUsage} from '../../../lib/commercial-usage.mjs';
import {aiConfigured,assistantModelExecutionReleased} from '../../../lib/ai-policy.mjs';
import {mayUseAssistant} from '../../../lib/access-policy.mjs';
import {readBillingHistory} from '../../../lib/billing-read.mjs';
import {assistantUsage} from '../../../lib/assistant-gateway.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store',...extra}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 const raw=await req.text();if(raw.length>256)return reply({error:'Invalid request'},400);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||b.action!=='access')return reply({error:'Only account access reads are supported.'},400);
 const {uid}=await requireCreator(req);const sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'account');await limitActor(sql,'account_owner',uid);
 const access=await readAccountAccess(sql,uid);
 const [polarCheckoutAvailable,polarBusinessCheckoutAvailable]=await Promise.all(['plus','business'].map(async plan=>{
  if(!polarAllowedFor(uid,process.env,plan))return false;
  try{await polarProduct(polarConfigFor(uid,process.env,plan));return true}catch{return false}
 }));
 const researchUsage=await readCommercialUsage(sql,uid);let assistantModelAvailable=false;if(mayUseAssistant(access)&&assistantModelExecutionReleased&&aiConfigured()){const usage=await assistantUsage(sql,uid);assistantModelAvailable=usage?.enabled===true&&usage?.allowance!==null}let billingHistory=null;try{billingHistory=await readBillingHistory(sql,uid)}catch{}return reply({access:{...access,polarCheckoutAvailable,polarBusinessCheckoutAvailable,researchUsage,assistantModelAvailable,billingHistory}});
 }catch(e){if([401,403,429,503].includes(e?.status))return reply({error:e.message},e.status,e.status===429?{'Retry-After':String(e.retryAfter||60)}:{});console.error('Account access unavailable:',e?.code||'unknown');return reply({error:'Account access unavailable. Paid features remain locked.'},503)}
}
