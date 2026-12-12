import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {paymentTestReleased,paymentTestRequest} from '../../../lib/payment-test-policy.mjs';
import {paddleTestConfig,checkTestPrice,createTestTransaction,verifyTestTransaction} from '../../../lib/paddle-test-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){
 let sql,uid,attempt;
 try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=paymentTestRequest(parseJSONBytes(await readBoundedBody(req,1024)))}catch(e){return reply({error:'Invalid payment test request'},e.status||400)}
 ({uid}=await requireCreator(req));sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'payment_test');await limitActor(sql,'payment_test_owner',uid);
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_payment_test_enabled()') IS NOT NULL AS ready`;
 if(!schema?.ready)return b.action==='list'?reply({attempts:[],available:false,schemaReady:false}):reply({error:'Payment test unavailable'},503);
 const cfg=paddleTestConfig();let available=false;
 if(paymentTestReleased&&cfg){const [r]=await sql`SELECT waitly_payment_test_enabled() AS enabled`;available=r?.enabled===true}
 if(b.action==='list'){const attempts=await sql`SELECT id,plan,amount_minor,status,created_at,verified_at,last_event_at FROM waitly_payment_test_attempts WHERE owner_uid=${uid} ORDER BY created_at DESC LIMIT 10`;return reply({attempts,available,schemaReady:true})}
 if(!available)return reply({error:'Sandbox checkout is not enabled'},403);
 await limitActor(sql,'payment_test_provider_owner',uid);await limitActor(sql,'payment_test_provider_global','all');
 if(b.action==='start'){
  const price=await checkTestPrice(cfg,b.plan),id=randomUUID();
  const [r]=await sql`SELECT waitly_payment_test_start(${uid},${id}::uuid,${b.plan},${price}) AS result`;
  if(r?.result!=='started')return reply({error:'An existing test attempt must be resolved first, or the test allowance is exhausted.'},409);
  attempt=id;
  const t=await createTestTransaction(cfg,{id,plan:b.plan,price_id:price});
  const [saved]=await sql`SELECT waitly_payment_test_attach(${uid},${id}::uuid,${t.id}) AS ok`;
  if(!saved?.ok)throw Error('Sandbox transaction attachment failed');
  attempt=null;return reply({id},201);
 }
 if(b.action==='verify'){
  const [a]=await sql`SELECT id,plan,price_id,amount_minor,status,transaction_id FROM waitly_payment_test_attempts WHERE owner_uid=${uid} AND id=${b.id}::uuid`;
  if(!a)return reply({error:'Test attempt not found'},404);
  if(a.status==='verified'||a.status==='cancelled')return reply({state:a.status});
  if(a.status!=='ready')return reply({error:'Test attempt requires administrator review'},409);
  const t=await verifyTestTransaction(cfg,a);
  const [r]=await sql`SELECT waitly_payment_test_verify(${uid},${a.id}::uuid,${a.transaction_id},${t.state},${t.subscriptionId}) AS state`;
  return ['verified','cancelled','pending'].includes(r?.state)?reply({state:r.state}):reply({error:'Test verification could not be saved'},409);
 }
 return reply({error:'Invalid action'},400);
 }catch(e){if(attempt&&uid&&sql)try{await sql`SELECT waitly_payment_test_uncertain(${uid},${attempt}::uuid)`}catch{}return reply({error:e?.status===401?'Sign in to test checkout.':e?.status===403?'Access not permitted.':e?.status===429?'Too many requests.':attempt?'Checkout creation is uncertain. Do not start another attempt.':'Payment test unavailable.'},[401,403,429,503].includes(e?.status)?e.status:503)}
}
