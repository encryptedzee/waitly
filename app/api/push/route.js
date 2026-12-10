import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import * as webpush from 'web-push';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {validEndpoint,validSubscription} from '../../../lib/push-policy.mjs';
import {readVapid,automaticPushEnabled} from '../../../lib/push-config.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text();if(raw.length>8192)return reply({error:'Request too large'},413);
  let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
  const sql=neon(process.env.DATABASE_URL);const isOptOut=['disable','auto_disable'].includes(b?.action);if(!isOptOut)await limitRequest(sql,req,'push');
  const {uid}=await requireCreator(req);if(!isOptOut)await limitActor(sql,'push_owner',uid);const config=readVapid();
  if(b?.action==='config')return reply({configured:!!config,publicKey:config?.publicKey||null,automaticAvailable:automaticPushEnabled()});
  if(!validEndpoint(b?.endpoint))return reply({error:'Unsupported device endpoint'},400);
  if(b.action==='disable'){await sql`UPDATE waitly_push_devices SET enabled=false,automatic_enabled_at=NULL,updated_at=now() WHERE endpoint=${b.endpoint} AND owner_uid=${uid}`;return reply({ok:true})}
  if(b.action==='auto_disable'){await sql`UPDATE waitly_push_devices SET automatic_enabled_at=NULL WHERE endpoint=${b.endpoint} AND owner_uid=${uid}`;return reply({automatic:false})}
  if(!config)return reply({error:'Device delivery is not configured yet'},503);
  if(b.action==='status'){const rows=await sql`SELECT enabled,last_test_at>=updated_at AS tested,automatic_enabled_at IS NOT NULL AS automatic FROM waitly_push_devices WHERE endpoint=${b.endpoint} AND owner_uid=${uid}`;return reply({enabled:rows[0]?.enabled===true,tested:rows[0]?.tested===true,automatic:rows[0]?.automatic===true})}
  if(b.action==='subscribe'){
   if(!validSubscription(b))return reply({error:'Invalid device subscription'},400);
   const rows=await sql`INSERT INTO waitly_push_devices(endpoint,owner_uid,p256dh,auth_key) SELECT ${b.endpoint},${uid},${b.keys.p256dh},${b.keys.auth} WHERE (SELECT count(*) FROM waitly_push_devices WHERE owner_uid=${uid} AND enabled)<10 OR EXISTS(SELECT 1 FROM waitly_push_devices WHERE endpoint=${b.endpoint} AND owner_uid=${uid}) ON CONFLICT(endpoint) DO UPDATE SET p256dh=EXCLUDED.p256dh,auth_key=EXCLUDED.auth_key,enabled=true,automatic_enabled_at=NULL,last_test_at=NULL,updated_at=now() WHERE waitly_push_devices.owner_uid=EXCLUDED.owner_uid RETURNING enabled`;
   return rows.length?reply({ok:true}):reply({error:'Device limit reached or device belongs to another account. Disable notifications on the previous account first.'},409)
  }
  if(b.action==='auto_enable'){
   if(!automaticPushEnabled())return reply({error:'Automatic delivery is not configured yet'},503);
   const rows=await sql`UPDATE waitly_push_devices SET automatic_enabled_at=coalesce(automatic_enabled_at,now()) WHERE endpoint=${b.endpoint} AND owner_uid=${uid} AND enabled AND last_test_at>=updated_at RETURNING endpoint`;
   return rows.length?reply({automatic:true}):reply({error:'Send a successful test notification first'},409)
  }
  if(b.action!=='test')return reply({error:'Invalid action'},400);
  const [device]=await sql`SELECT endpoint,p256dh,auth_key FROM waitly_push_devices WHERE endpoint=${b.endpoint} AND owner_uid=${uid} AND enabled`;if(!device)return reply({error:'Enable notifications first'},404);
  if(!validSubscription({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}}))return reply({error:'Invalid device'},400);
  const rate=await sql`INSERT INTO waitly_push_test_limits(owner_uid,last_test_at) VALUES(${uid},now()) ON CONFLICT(owner_uid) DO UPDATE SET last_test_at=now() WHERE waitly_push_test_limits.last_test_at<now()-interval '1 minute' RETURNING owner_uid`;if(!rate.length)return reply({error:'Try another test in one minute'},429);
  try{await webpush.sendNotification({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}},JSON.stringify({kind:'test'}),{vapidDetails:config,TTL:60,timeout:8000});await sql`UPDATE waitly_push_devices SET last_test_at=now() WHERE endpoint=${b.endpoint} AND owner_uid=${uid} AND enabled AND p256dh=${device.p256dh} AND auth_key=${device.auth_key}`;return reply({accepted:true})}catch(e){if([404,410].includes(e?.statusCode))await sql`UPDATE waitly_push_devices SET enabled=false,automatic_enabled_at=NULL WHERE endpoint=${b.endpoint} AND owner_uid=${uid}`;return reply({error:'Push service did not accept the test. Re-enable notifications or try later.'},502)}
 }catch(e){if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(e.retryAfter)}});if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Device notifications temporarily unavailable'},503)}
}
