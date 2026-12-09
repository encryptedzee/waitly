import * as webpush from 'web-push';
import {readVapid,automaticPushEnabled} from './push-config.mjs';
import {validSubscription} from './push-policy.mjs';
// One durable claim per notice/device. A crash or ambiguous network error is
// not retried automatically; the persistent in-app notice remains available.
export async function deliverPushBatch(sql){
 if(!automaticPushEnabled())return {automatic:false,claimed:0,accepted:0,failed:0,skipped:0};
 const config=readVapid();
 const jobs=await sql`INSERT INTO waitly_push_deliveries(notice_id,endpoint)
 SELECT e.notice_id,e.endpoint FROM waitly_eligible_push e
 WHERE NOT EXISTS(SELECT 1 FROM waitly_push_deliveries p WHERE p.notice_id=e.notice_id AND p.endpoint=e.endpoint)
 ORDER BY e.created_at,e.notice_id,e.endpoint LIMIT 8
 ON CONFLICT(notice_id,endpoint) DO NOTHING RETURNING notice_id,endpoint`;
 async function send(job){
  let state='skipped';
  try{
   const [device]=await sql`SELECT d.endpoint,d.p256dh,d.auth_key,d.owner_uid FROM waitly_eligible_push e JOIN waitly_push_devices d ON d.endpoint=e.endpoint WHERE e.notice_id=${job.notice_id}::uuid AND e.endpoint=${job.endpoint}`;
   const sub=device&&{endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}};
   if(sub&&validSubscription(sub)){
    try{await webpush.sendNotification(sub,JSON.stringify({kind:'update'}),{vapidDetails:config,TTL:300,timeout:8000});state='accepted'}
    catch(e){state='failed';if([404,410].includes(e?.statusCode))await sql`UPDATE waitly_push_devices SET enabled=false,automatic_enabled_at=NULL,updated_at=now() WHERE endpoint=${device.endpoint} AND owner_uid=${device.owner_uid} AND p256dh=${device.p256dh} AND auth_key=${device.auth_key}`}
   }
  }catch{state='failed'}
  try{await sql`UPDATE waitly_push_deliveries SET state=${state},finished_at=now() WHERE notice_id=${job.notice_id}::uuid AND endpoint=${job.endpoint} AND state='claimed'`}catch{return 'unrecorded'}
  return state
 }
 const states=await Promise.all(jobs.map(send));
 return {automatic:true,claimed:jobs.length,accepted:states.filter(s=>s==='accepted').length,failed:states.filter(s=>s==='failed').length,skipped:states.filter(s=>s==='skipped').length,unrecorded:states.filter(s=>s==='unrecorded').length}
}
