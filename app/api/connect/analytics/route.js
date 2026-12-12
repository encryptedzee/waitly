import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../lib/account-access.mjs';
import {mayUseConnections} from '../../../../lib/access-policy.mjs';
import {connectReleased} from '../../../../lib/connect-payload.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../../lib/connect-security.mjs';
import {limitRequest,limitActor} from '../../../../lib/rate-limits.mjs';
import {gaReleased,gaRequest} from '../../../../lib/ga-policy.mjs';
import {gaConfig,gaNonce,gaDigest,gaCookie,gaAuthorize,openGaRefresh,sealGaRefresh,gaRefresh,gaProperty,gaReadReport} from '../../../../lib/ga-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',...headers}});
export async function POST(req){
 let sql,uid,lease;
 try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=gaRequest(parseJSONBytes(await readBoundedBody(req,2048)))}catch(e){return reply({error:'Invalid Analytics request'},e.status||400)}
 ({uid}=await requireCreator(req));sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'analytics');await limitActor(sql,'analytics_owner',uid);
 const [schema]=await sql`SELECT to_regclass('public.waitly_ga_connections') IS NOT NULL AS ready`;
 if(!schema?.ready)return b.action==='list'?reply({connection:null,canConnect:false,schemaReady:false}):reply({error:'Analytics schema unavailable'},503);
 if(b.action==='disconnect'){const [r]=await sql`SELECT waitly_ga_disconnect(${uid}) AS ok`;return reply({ok:r?.ok===true})}
 const cfg=gaConfig(),access=await readAccountAccess(sql,uid);let permitted=false;
 if(gaReleased&&connectReleased&&cfg&&access.plan==='business'&&mayUseConnections(access)){
  const [r]=await sql`SELECT waitly_ga_allowed(${uid}) AS allowed`;permitted=r?.allowed===true;
 }
 if(b.action==='list'){
  const [connection]=await sql`SELECT property_id,status,property_name,time_zone,last_read_at FROM waitly_ga_connections WHERE owner_uid=${uid}`;
  return reply({connection:connection||null,canConnect:permitted,schemaReady:true});
 }
 if(!permitted)return reply({error:'Native Google Analytics access is not enabled.'},403);
 await limitActor(sql,'analytics_provider_owner',uid);await limitActor(sql,'analytics_provider_global','all');
 if(b.action==='start'){
  const state=gaNonce(),[r]=await sql`SELECT waitly_ga_start(${uid},${b.propertyId},${gaDigest(state)}) AS result`;
  if(r?.result!=='started')return reply({error:'Disconnect the existing property or finish the pending authorization first.'},409);
  return reply({authorizationUrl:gaAuthorize(cfg,uid,state)},200,{'Set-Cookie':gaCookie+'='+state+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600'});
 }
 if(b.action==='report'){
  lease=randomUUID();const [r]=await sql`SELECT waitly_ga_claim_report(${uid},${lease}::uuid) AS claim`;
  if(!r?.claim){lease=null;return reply({error:'Property unavailable, already refreshing or recently refreshed.'},409)}
  const c=r.claim,old=openGaRefresh(c.cipher,cfg,uid,c.propertyId),t=await gaRefresh(cfg,old);
  const p=await gaProperty(c.propertyId,t.accessToken);
  const [saved]=await sql`SELECT waitly_ga_save_grant(${uid},${lease}::uuid,${sealGaRefresh(t.refreshToken,cfg,uid,c.propertyId)},${p.name},${p.timeZone},false) AS ok`;
  if(!saved?.ok)throw Object.assign(Error('Authorization changed'),{status:409});
  const report=await gaReadReport(c.propertyId,t.accessToken,b.itemId,p.timeZone);
  const [done]=await sql`SELECT waitly_ga_finish(${uid},${lease}::uuid,true,false) AS ok`;
  if(!done?.ok)throw Object.assign(Error('Authorization changed'),{status:409});
  lease=null;return reply({report});
 }
 return reply({error:'Invalid Analytics action'},400);
 }catch(e){
 if(lease&&sql&&uid)try{await sql`SELECT waitly_ga_finish(${uid},${lease}::uuid,false,${e?.status===401})`}catch{}
 return reply({error:e?.status===401?'Session or Google authorization expired. Sign in or reconnect.':e?.status===403?'Analytics access not permitted.':e?.status===429?'Too many requests. Try again later.':e?.status===409?'Authorization changed. Refresh connection.':'Analytics operation unavailable.'},[401,403,409,429,503].includes(e?.status)?e.status:503);
 }}
