import {neon} from '@neondatabase/serverless';
import {readBoundedBody} from '../../../../lib/connect-security.mjs';
import {paymentTestReleased} from '../../../../lib/payment-test-policy.mjs';
import {paddleTestConfig,verifyTestEvent} from '../../../../lib/paddle-test-server.mjs';
import {limitRequest} from '../../../../lib/rate-limits.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req){try{
 if(!paymentTestReleased||!paddleTestConfig())return reply({error:'Sandbox notifications unavailable'},503);
 const bytes=await readBoundedBody(req,256000);
 const e=verifyTestEvent(req.headers.get('paddle-signature'),bytes,process.env.WAITLY_PADDLE_TEST_WEBHOOK_SECRET);
 if(!e)return reply({error:'Invalid notification'},401);
 const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'payment_test_webhook');
 const [r]=await sql`SELECT waitly_payment_test_event(${e.eventId},${e.transactionId},${e.kind},${e.digest},${e.occurredAt}::timestamptz) AS result`;
 if(['recorded','duplicate'].includes(r?.result))return reply({ok:true});
 return reply({error:'Notification not recorded'},r?.result==='conflict'?409:503);
 }catch(e){return reply({error:'Notification unavailable'},[400,413,429].includes(e?.status)?e.status:503)}}
