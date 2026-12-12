import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../lib/account-access.mjs';
import {mayUseConnections} from '../../../../lib/access-policy.mjs';
import {connectReleased} from '../../../../lib/connect-payload.mjs';
import {shopifyReleased} from '../../../../lib/shopify-policy.mjs';
import {gaReleased} from '../../../../lib/ga-policy.mjs';
import {shopifyConfig} from '../../../../lib/shopify-server.mjs';
import {gaConfig,openGaRefresh,sealGaRefresh,gaRefresh,gaProperty,gaReadReport} from '../../../../lib/ga-server.mjs';
import {limitRequest,limitActor} from '../../../../lib/rate-limits.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../../lib/connect-security.mjs';
import {nativeIntelligenceReleased,nativeMappingLimit,mappingRequest,summarizeNativeReport} from '../../../../lib/native-intelligence.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){
 let sql,uid,lease;
 try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=mappingRequest(parseJSONBytes(await readBoundedBody(req,2048)))}catch(e){return reply({error:'Invalid mapping request'},e.status||400)}
 ({uid}=await requireCreator(req));sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'native_mapping');await limitActor(sql,'native_mapping_owner',uid);
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_mapping_list(text,boolean)') IS NOT NULL AS ready`;
 if(!schema?.ready)return b.action==='list'?reply({mappings:[],context:null,canMap:false,schemaReady:false}):reply({error:'Product mapping unavailable'},503);
 if(b.action==='remove'){const [r]=await sql`SELECT waitly_mapping_remove(${uid},${b.id}::uuid) AS ok`;return r?.ok?reply({ok:true}):reply({error:'Mapping not found'},404)}
 const cfg=gaConfig(),access=await readAccountAccess(sql,uid);let permitted=false;
 if(nativeIntelligenceReleased&&connectReleased&&shopifyReleased&&gaReleased&&shopifyConfig()&&cfg&&access.plan==='business'&&mayUseConnections(access)){
  const [r]=await sql`SELECT waitly_mapping_allowed(${uid}) AS allowed`;permitted=r?.allowed===true;
 }
 if(b.action==='list'){const [r]=await sql`SELECT waitly_mapping_list(${uid},${permitted}) AS result`;return reply({...r.result,canMap:permitted,limit:nativeMappingLimit,schemaReady:true})}
 if(!permitted)return reply({error:'Native product intelligence is not enabled.'},403);
 if(b.action==='create'){
  const [r]=await sql`SELECT waitly_mapping_create(${uid},${randomUUID()}::uuid,${b.productId},${b.itemId}) AS result`;
  return r?.result==='saved'?reply({ok:true},201):reply({error:r?.result==='conflict'?'Product or item is already mapped. Remove the existing mapping first.':r?.result==='limit'?'Mapping allowance reached.':'Current catalog and authorized Analytics property required.'},409);
 }
 if(b.action==='report'){
  await limitActor(sql,'analytics_provider_owner',uid);await limitActor(sql,'analytics_provider_global','all');
  lease=randomUUID();const [r]=await sql`SELECT waitly_mapping_claim_report(${uid},${b.id}::uuid,${lease}::uuid) AS result`;
  if(!r?.result){lease=null;return reply({error:'Mapping unavailable, stale catalog, or recent Analytics request.'},409)}
  const {mapping,claim}=r.result;
  const old=openGaRefresh(claim.cipher,cfg,uid,claim.propertyId),t=await gaRefresh(cfg,old),p=await gaProperty(claim.propertyId,t.accessToken);
  const [saved]=await sql`SELECT waitly_ga_save_grant(${uid},${lease}::uuid,${sealGaRefresh(t.refreshToken,cfg,uid,claim.propertyId)},${p.name},${p.timeZone},false) AS ok`;
  if(!saved?.ok)throw Object.assign(Error('Authorization changed'),{status:409});
  const report=await gaReadReport(claim.propertyId,t.accessToken,mapping.itemId,p.timeZone),summary=summarizeNativeReport(report);
  const [done]=await sql`SELECT waitly_mapping_finish_report(${uid},${b.id}::uuid,${lease}::uuid) AS mapping`;
  if(!done?.mapping)throw Object.assign(Error('Mapping or authorization changed'),{status:409});
  lease=null;return reply({mapping:done.mapping,report,summary});
 }
 return reply({error:'Invalid mapping action'},400);
 }catch(e){
 if(lease&&sql&&uid)try{await sql`SELECT waitly_ga_finish(${uid},${lease}::uuid,false,${e?.status===401})`}catch{}
 return reply({error:e?.status===401?'Sign in or reconnect Analytics.':e?.status===403?'Access not permitted.':e?.status===429?'Too many requests. Try again later.':e?.status===409?'Mapping or authorization changed. Refresh connections.':'Product intelligence unavailable.'},[401,403,409,429,503].includes(e?.status)?e.status:503);
 }}
