import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {mayUseBusinessMonitoring} from '../../../lib/access-policy.mjs';
import {connectReleased,validConnectId} from '../../../lib/connect-payload.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {autopilotReleased,autopilotLimits,validateMonitorRequest} from '../../../lib/autopilot-policy.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const statusFor=v=>v==='not_found'?404:v==='disabled'?403:v==='invalid'?400:409;
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=parseJSONBytes(await readBoundedBody(req,4096))}catch(e){return reply({error:'Invalid request'},e.status||400)}
 if(!b||typeof b!=='object'||Array.isArray(b))return reply({error:'Invalid request'},400);
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'autopilot');await limitActor(sql,'autopilot_owner',uid);
 const [schema]=await sql`SELECT to_regclass('public.waitly_monitor_assignments') IS NOT NULL AS ready`;
 if(!schema?.ready)return reply({error:'Autopilot is not released.'},503);
 const keys=Object.keys(b).sort().join(',');
 // Existing owners retain control of their history and can stop work after downgrade.
 if(b.action==='list'&&keys==='action'){
  const assignments=await sql`SELECT a.id,a.connection_id,a.product_id,a.label,a.status,a.approved_at,a.next_run_date,a.last_run_date,c.status AS connection_status FROM waitly_monitor_assignments a JOIN waitly_connections c ON c.id=a.connection_id AND c.owner_uid=a.owner_uid WHERE a.owner_uid=${uid} ORDER BY a.approved_at DESC LIMIT 50`;
  const notices=await sql`SELECT r.assignment_id,a.label,r.run_date,r.through_date,r.source_days,r.week_views,r.week_purchases,r.prior_purchases,r.notified_kinds,r.read_at FROM waitly_monitor_runs r JOIN waitly_monitor_assignments a ON a.id=r.assignment_id WHERE a.owner_uid=${uid} AND cardinality(r.notified_kinds)>0 ORDER BY r.run_date DESC,r.assignment_id LIMIT 100`;
  const access=await readAccountAccess(sql,uid);let permitted=false;
  if(autopilotReleased&&connectReleased&&mayUseBusinessMonitoring(access)){
   const [gate]=await sql`SELECT waitly_autopilot_allowed(${uid}) AS allowed`;permitted=gate?.allowed===true;
  }
  return reply({assignments,notices,released:autopilotReleased&&connectReleased,canCreate:permitted,limits:autopilotLimits});
 }
 if(b.action==='read'&&keys==='action,id,runDate'&&validConnectId(b.id)&&typeof b.runDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.runDate)){
  const [r]=await sql`SELECT waitly_read_monitor_notice(${uid},${b.id}::uuid,${b.runDate}::date) AS ok`;return r?.ok?reply({ok:true}):reply({error:'Notice not found'},404);
 }
 if(['pause','cancel'].includes(b.action)&&keys==='action,id'&&validConnectId(b.id)){
  const [r]=await sql`SELECT waitly_monitor_state(${uid},${b.id}::uuid,${b.action}) AS result`;
  return ['paused','cancelled'].includes(r?.result)?reply({status:r.result}):reply({error:'Responsibility unavailable or state changed'},statusFor(r?.result));
 }
 if(!autopilotReleased||!connectReleased||!mayUseBusinessMonitoring(await readAccountAccess(sql,uid)))return reply({error:'Business Autopilot is not released.'},403);
 if(b.action==='create'){
  let v;try{v=validateMonitorRequest(b)}catch(e){return reply({error:e.message},400)}
  const id=randomUUID(),[r]=await sql`SELECT waitly_create_monitor(${uid},${id}::uuid,${v.connectionId}::uuid,${v.productId},${v.label}) AS result`;
  return r?.result==='created'?reply({id,status:'active'},201):reply({error:r?.result==='limit'?'Responsibility allowance reached.':r?.result==='duplicate'?'This product already has a responsibility.':'Responsibility unavailable.'},statusFor(r?.result));
 }
 if(b.action==='resume'&&keys==='action,id'&&validConnectId(b.id)){
  const [r]=await sql`SELECT waitly_monitor_state(${uid},${b.id}::uuid,'resume') AS result`;return r?.result==='active'?reply({status:'active'}):reply({error:'Responsibility unavailable or state changed'},statusFor(r?.result));
 }
 return reply({error:'Invalid Autopilot action'},400);
 }catch(e){if([400,401,403,429,503].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Autopilot service unavailable'},503)}}
