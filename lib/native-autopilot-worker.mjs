import {randomUUID} from 'node:crypto';
import {gaRefresh,openGaRefresh,gaProperty,sealGaRefresh,gaReadReport} from './ga-server.mjs';
import {limitActor} from './rate-limits.mjs';
import {nativeRunProjection} from './native-autopilot.mjs';
// One claim per invocation. No HTTP request can supply owner, report data,
// mapping, provider URL or lease; all originate from trusted server state.
export async function runNativeMonitor(sql,cfg,{lease=randomUUID(),rate=limitActor,refresh=gaRefresh,property=gaProperty,read=gaReadReport}={}){
 const [row]=await sql`SELECT waitly_native_monitor_claim(${lease}::uuid) AS claim`;
 const job=row?.claim;
 if(job?.status!=='claimed')return {status:['idle','blocked','disabled','limit'].includes(job?.status)?job.status:'unavailable'};
 const {ownerUid:uid,id,mappingId,result:{mapping,claim}}=job;
 let reconnect=false;
 try{
  // Same provider rate budgets as the manual report path.
  await rate(sql,'analytics_provider_owner',uid);await rate(sql,'analytics_provider_global','all');
  const t=await refresh(cfg,openGaRefresh(claim.cipher,cfg,uid,claim.propertyId));
  const p=await property(claim.propertyId,t.accessToken);
  const [saved]=await sql`SELECT waitly_ga_save_grant(${uid},${lease}::uuid,${sealGaRefresh(t.refreshToken,cfg,uid,claim.propertyId)},${p.name},${p.timeZone},false) AS ok`;
  if(!saved?.ok)throw Error('Authorization changed');
  // Recheck the responsibility and mapping before requesting Analytics.
  // A pause during a provider call cannot cancel that call, but it fences
  // publication at finish. No retry on uncertainty.
  const [active]=await sql`SELECT EXISTS(SELECT 1 FROM waitly_native_monitors a JOIN waitly_native_monitor_runs r ON r.monitor_id=a.id WHERE a.owner_uid=${uid} AND a.id=${id}::uuid AND a.status='active' AND r.lease_id=${lease}::uuid AND r.status='running' AND r.lease_until>now()) AS active,waitly_mapping_resolve(${uid},${mappingId}::uuid) IS NOT NULL AS mapped,waitly_native_monitor_allowed(${uid}) AS allowed`;
  if(!active?.active||!active.mapped||!active.allowed)throw Error('Responsibility changed');
  const v=nativeRunProjection(await read(claim.propertyId,t.accessToken,mapping.itemId,p.timeZone));
  const [finished]=await sql`SELECT waitly_native_monitor_finish(${uid},${id}::uuid,${lease}::uuid,'completed',${v.throughDate}::date,${v.timeZone},${v.reportedDays},${v.weekViewed}::bigint,${v.weekPurchased}::bigint,${JSON.stringify(v.kinds)}::jsonb) AS result`;
  if(finished?.result==='completed')return {status:'completed'};
 }catch(e){reconnect=e?.status===401}
 // No customer/provider identifiers, errors, tokens or response payloads in
 // the returned scheduler result. Cleanup is compare-and-set by lease.
 try{await sql`SELECT waitly_ga_finish(${uid},${lease}::uuid,false,${reconnect})`}catch{}
 const [failed]=await sql`SELECT waitly_native_monitor_finish(${uid},${id}::uuid,${lease}::uuid,'failed',NULL,NULL,NULL,NULL,NULL,NULL) AS result`;
 return {status:failed?.result==='failed'?'failed':'stopped'};
}
