import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreatorWithEmail} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {checkoutReleased,livePortalReleased,livePaymentConfig,emailProof,livePaymentRequest,checkLivePrice,createLiveTransaction,verifyLiveBinding,createPortal} from '../../../lib/live-payment-policy.mjs';
import {paddleReconcileReleased} from '../../../lib/paddle-reconcile.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){
 let sql,uid,attempt;
 try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=livePaymentRequest(parseJSONBytes(await readBoundedBody(req,1024)))}catch(e){return reply({error:'Invalid payment request'},e.status||400)}
 const auth=await requireCreatorWithEmail(req);uid=auth.uid;sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'payment_live');await limitActor(sql,'payment_live_owner',uid);
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_live_checkout_allowed()') IS NOT NULL AS ready`;
 if(!schema?.ready)return b.action==='list'?reply({available:false,portal:false,attempt:null,review:null}):reply({error:'Payments unavailable'},503);
 const cfg=livePaymentConfig();
 const [flags]=await sql`SELECT waitly_live_checkout_allowed() AS checkout,portal_enabled AS portal FROM waitly_live_checkout_settings WHERE singleton`;
 const [a]=await sql`SELECT id,plan,status,transaction_id,owner_uid,email_proof,price_id,subscription_id FROM waitly_live_checkout_attempts WHERE owner_uid=${uid}`;
 const available=Boolean(cfg&&checkoutReleased()&&flags?.checkout===true),portal=Boolean(cfg&&livePortalReleased&&flags?.portal===true&&a?.status==='bound');
 if(b.action==='list'){
  let review=null;if(a?.subscription_id){const [x]=await sql`SELECT last_status,last_checked FROM waitly_paddle_watch WHERE subscription_id=${a.subscription_id} AND kind='inspect' ORDER BY last_checked DESC NULLS LAST LIMIT 1`;review=x?{status:x.last_status,checkedAt:x.last_checked}:null}
  return reply({available,portal,attempt:a?{id:a.id,plan:a.plan,status:a.status}:null,review});
 }
 if(!cfg)return reply({error:'Payment provider not configured'},503);
 await limitActor(sql,'payment_live_provider_owner',uid);await limitActor(sql,'payment_live_provider_global','all');
 if(b.action==='start'){
  if(!available||a)return reply({error:'Checkout not available for this account'},403);
  const price=await checkLivePrice(cfg,b.plan),id=randomUUID(),proof=emailProof(uid,auth.email);
  const [r]=await sql`SELECT waitly_live_checkout_start(${uid},${id}::uuid,${b.plan},${price},${proof}) AS result`;
  if(r?.result!=='started')return reply({error:'Checkout already exists or pilot unavailable'},409);
  attempt=id;const txn=await createLiveTransaction(cfg,{id,plan:b.plan,price_id:price});
  const [saved]=await sql`SELECT waitly_live_checkout_attach(${uid},${id}::uuid,${txn}) AS ok`;
  if(!saved?.ok)throw Error('Could not attach checkout');attempt=null;return reply({id},201);
 }
 if(b.action==='verify'){
  if(!paddleReconcileReleased||!a||a.id!==b.id)return reply({error:'Verification unavailable'},403);
  if(a.status==='bound'||a.status==='cancelled')return reply({state:a.status});
  if(a.status!=='ready')return reply({error:'Checkout requires operator review'},409);
  const result=await verifyLiveBinding(cfg,a,{email:auth.email});
  if(result.kind==='bind'){
   const [saved]=await sql`SELECT waitly_live_checkout_bind(${uid},${a.id}::uuid,${a.transaction_id},${result.subscriptionId},${result.customerId},${result.evidence}) AS state`;
   return saved?.state==='bound'?reply({state:'bound'}):reply({error:'Account binding requires operator review'},409);
  }
  // A canceled draft is confirmed and closed by the leased worker.
  return reply({state:result.kind});
 }
 if(b.action==='portal'){
  if(!portal)return reply({error:'Subscription management unavailable'},403);
  const [binding]=await sql`SELECT b.subscription_id,b.customer_id,a.email_proof,a.id AS attempt_id FROM waitly_paddle_bindings b JOIN waitly_live_checkout_attempts a ON a.subscription_id=b.subscription_id AND a.owner_uid=b.owner_uid WHERE b.owner_uid=${uid} AND a.status='bound'`;
  if(!binding)return reply({error:'No verified subscription'},404);
  const url=await createPortal(cfg,binding,uid,auth.email);
  // Do not store or log the temporary authenticated portal link.
  return reply({url});
 }
 return reply({error:'Invalid payment action'},400);
 }catch(e){if(attempt&&sql&&uid)try{await sql`SELECT waitly_live_checkout_uncertain(${uid},${attempt}::uuid)`}catch{}return reply({error:attempt?'Checkout creation uncertain; contact support before retrying.':e?.status===401?'Sign in to continue.':e?.status===403?'Access not permitted.':'Payment service unavailable or requires review.'},[401,403,429,503].includes(e?.status)?e.status:503)}
}
