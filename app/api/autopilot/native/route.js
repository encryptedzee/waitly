import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../lib/account-access.mjs';
import {mayUseBusinessMonitoring} from '../../../../lib/access-policy.mjs';
import {nativeWorkerReleased,nativeAutopilotLimits,nativeMonitorRequest} from '../../../../lib/native-autopilot.mjs';
import {gaConfig} from '../../../../lib/ga-server.mjs';
import {shopifyConfig} from '../../../../lib/shopify-server.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../../lib/connect-security.mjs';
import {limitRequest,limitActor} from '../../../../lib/rate-limits.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=nativeMonitorRequest(parseJSONBytes(await readBoundedBody(req,2048)))}catch(e){return reply({error:'Invalid native responsibility'},e.status||400)}
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'native_monitor');await limitActor(sql,'native_monitor_owner',uid);
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_native_monitor_claim(uuid)') IS NOT NULL AS ready,to_regprocedure('public.waitly_catalog_approval(text,uuid,boolean)') IS NOT NULL AS catalog_ready`;
 if(!schema?.ready)return b.action==='list'?reply({assignments:[],runs:[],notices:[],mappings:[],canCreate:false,schemaReady:false,limits:nativeAutopilotLimits}):reply({error:'Native monitoring unavailable'},503);
 if(['pause','cancel'].includes(b.action)){
  const [r]=await sql`SELECT waitly_native_monitor_state(${uid},${b.id}::uuid,${b.action}) AS result`;
  return ['paused','cancelled'].includes(r?.result)?reply({status:r.result}):reply({error:'Responsibility unavailable or state changed'},r?.result==='not_found'?404:409);
 }
 if(b.action==='catalog_approval'&&b.approved===false){
  if(!schema.catalog_ready)return reply({error:'Catalog consent storage unavailable'},503);
  const [r]=await sql`SELECT waitly_catalog_approval(${uid},${b.id}::uuid,false) AS result`;return r?.result==='saved'?reply({ok:true}):reply({error:'Responsibility not found'},404);
 }
 if(b.action==='read'){
  const [r]=await sql`SELECT waitly_native_monitor_read(${uid},${b.id}::uuid,${b.runDate}::date) AS ok`;
  return r?.ok?reply({ok:true}):reply({error:'Notice not found'},404);
 }
 let allowed=false;
 if(nativeWorkerReleased()&&gaConfig()&&shopifyConfig()&&mayUseBusinessMonitoring(await readAccountAccess(sql,uid))){
  const [r]=await sql`SELECT waitly_native_monitor_allowed(${uid}) AS allowed`;allowed=r?.allowed===true;
 }
 if(b.action==='list'){
  const assignments=schema.catalog_ready?await sql`SELECT id,mapping_id,label,status,approved_at,next_run_date,last_attempt_date,catalog_refresh_approved FROM waitly_native_monitors WHERE owner_uid=${uid} ORDER BY approved_at DESC LIMIT 20`:await sql`SELECT id,mapping_id,label,status,approved_at,next_run_date,last_attempt_date,false AS catalog_refresh_approved FROM waitly_native_monitors WHERE owner_uid=${uid} ORDER BY approved_at DESC LIMIT 20`;
  const catalogRuns=schema.catalog_ready?await sql`SELECT run_date,CASE WHEN status='running' AND lease_until<=now() THEN 'abandoned' ELSE status END AS status,finished_at FROM waitly_catalog_refresh_runs WHERE owner_uid=${uid} AND run_date>=((now() AT TIME ZONE 'UTC')::date)-90 ORDER BY run_date DESC LIMIT 10`:[];
  const runs=await sql`SELECT a.id AS monitor_id,a.label,r.run_date,CASE WHEN r.status='running' AND r.lease_until<=now() THEN 'abandoned' ELSE r.status END AS status,r.through_date,r.time_zone,r.reported_days,r.week_viewed,r.week_purchased,r.kinds,r.notified_kinds,r.read_at,r.finished_at FROM waitly_native_monitor_runs r JOIN waitly_native_monitors a ON a.id=r.monitor_id WHERE a.owner_uid=${uid} AND r.run_date>=((now() AT TIME ZONE 'UTC')::date)-90 ORDER BY r.run_date DESC,a.id LIMIT 100`;
  const notices=await sql`SELECT a.id AS monitor_id,a.label,r.run_date,r.status,r.through_date,r.reported_days,r.week_viewed,r.week_purchased,r.notified_kinds,r.read_at FROM waitly_native_monitor_runs r JOIN waitly_native_monitors a ON a.id=r.monitor_id WHERE a.owner_uid=${uid} AND cardinality(r.notified_kinds)>0 AND r.run_date>=((now() AT TIME ZONE 'UTC')::date)-90 ORDER BY r.run_date DESC,a.id LIMIT 100`;
  let mappings=[];if(allowed){const [r]=await sql`SELECT waitly_mapping_list(${uid},true) AS result`;mappings=(r?.result?.mappings||[]).filter(m=>m.available)}
  return reply({assignments,runs,notices,mappings,catalogRuns,catalogReady:schema.catalog_ready===true,canCreate:allowed,schemaReady:true,limits:nativeAutopilotLimits});
 }
 if(!allowed)return reply({error:'Native monitoring is not enabled'},403);
 if(b.action==='catalog_approval'&&b.approved===true){
  if(!schema.catalog_ready)return reply({error:'Catalog consent storage unavailable'},503);
  const [r]=await sql`SELECT waitly_catalog_approval(${uid},${b.id}::uuid,true) AS result`;return r?.result==='saved'?reply({ok:true}):reply({error:'Active current mapping required'},409);
 }
 if(b.action==='create'){const [r]=await sql`SELECT waitly_native_monitor_create(${uid},${randomUUID()}::uuid,${b.mappingId}::uuid,${b.label}) AS result`;return r?.result==='created'?reply({ok:true},201):reply({error:r?.result==='limit'?'Monitoring pilot allowance reached.':'Mapping or responsibility unavailable.'},409)}
 if(b.action==='resume'){const [r]=await sql`SELECT waitly_native_monitor_state(${uid},${b.id}::uuid,'resume') AS result`;return r?.result==='active'?reply({ok:true}):reply({error:'Cannot resume. Check current mapping and allowance.'},409)}
 return reply({error:'Invalid action'},400);
 }catch(e){return reply({error:e?.status===401?'Sign in to manage monitoring.':e?.status===403?'Access not permitted.':e?.status===429?'Too many requests. Try again later.':'Native monitoring unavailable.'},[401,403,429,503].includes(e?.status)?e.status:503)}}
