import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {mayUseConnections,mayUseBusinessMonitoring} from '../../../lib/access-policy.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {connectReleased,validConnectId,validLabel,validProductId,connectLimits} from '../../../lib/connect-payload.mjs';
import {makeConnectionSecret,sealConnectionSecret,connectionVaultReady,readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {evaluateProduct} from '../../../lib/business-monitoring.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=parseJSONBytes(await readBoundedBody(req,4096))}catch(e){return reply({error:'Invalid request'},e.status||400)}
 if(!b||typeof b!=='object'||Array.isArray(b))return reply({error:'Invalid request'},400);
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'connect');await limitActor(sql,'connect_owner',uid);
 const [schema]=await sql`SELECT to_regclass('public.waitly_connections') IS NOT NULL AS ready`;
 if(!schema?.ready)return reply({error:'Connections are not released.'},503);
 const keys=Object.keys(b).sort().join(',');
 // Owners may inspect and revoke their own connection even after a downgrade
 // or release shutdown. Secrets never appear in list or report responses.
 if(b.action==='list'&&keys==='action'){
  const rows=await sql`SELECT id,provider,label,status,created_at,revoked_at,last_received_at FROM waitly_connections WHERE owner_uid=${uid} ORDER BY created_at DESC LIMIT 20`;
  const access=await readAccountAccess(sql,uid);
  let permitted=false;
  if(connectReleased&&access.plan==='business'&&mayUseConnections(access)&&connectionVaultReady()){
   const [gate]=await sql`SELECT waitly_connect_allowed(${uid}) AS allowed`;permitted=gate?.allowed===true;
  }
  return reply({connections:rows,released:connectReleased,canCreate:permitted,canReport:permitted&&mayUseBusinessMonitoring(access),limits:connectLimits});
 }
 if(b.action==='revoke'&&keys==='action,id'&&validConnectId(b.id)){
  const [r]=await sql`SELECT waitly_revoke_connection(${uid},${b.id}::uuid) AS ok`;return r?.ok?reply({ok:true}):reply({error:'Connection not found or already revoked'},404);
 }
 const access=await readAccountAccess(sql,uid);
 if(!connectReleased||access.plan!=='business'||!mayUseConnections(access))return reply({error:'Business connections are not released.'},403);
 if(b.action==='create'&&keys==='action,label'&&validLabel(b.label)){
  if(!connectionVaultReady())return reply({error:'Connection vault unavailable'},503);
  const id=randomUUID(),secret=makeConnectionSecret(),cipher=sealConnectionSecret(secret,process.env.WAITLY_CONNECT_KEY,uid,id);
  const [r]=await sql`SELECT waitly_create_connection(${uid},${id}::uuid,${b.label},${cipher}) AS result`;
  if(r?.result!=='created')return reply({error:r?.result==='limit'?'Connection allowance reached.':'Connections are unavailable.'},r?.result==='limit'?409:403);
  return reply({id,provider:'webhook',label:b.label,endpoint:'/api/connect/webhook/'+id,signingSecret:secret,warning:'Copy the signing secret now; it is not shown again.'},201);
 }
 if(b.action==='products'&&keys==='action,id'&&validConnectId(b.id)){
  if(!mayUseBusinessMonitoring(access))return reply({error:'Business monitoring is not released.'},403);
  const [gate]=await sql`SELECT waitly_connect_allowed(${uid}) AS allowed`;
  if(gate?.allowed!==true)return reply({error:'Connection unavailable'},403);
  const rows=await sql`SELECT DISTINCT ON(s.product_id) s.product_id,s.product_name,s.observed_date FROM waitly_product_snapshots s JOIN waitly_connections c ON c.id=s.connection_id WHERE c.id=${b.id}::uuid AND c.owner_uid=${uid} AND c.status='active' ORDER BY s.product_id,s.observed_date DESC LIMIT 200`;
  return reply({products:rows});
 }
 if(b.action==='report'&&keys==='action,id,productId'&&validConnectId(b.id)&&validProductId(b.productId)){
  if(!mayUseBusinessMonitoring(access))return reply({error:'Business monitoring is not released.'},403);
  const [r]=await sql`SELECT waitly_connection_report(${uid},${b.id}::uuid,${b.productId}) AS observation`;
  if(!r?.observation)return reply({error:'Product or connection unavailable'},404);
  const {verifiedDays,...report}=evaluateProduct(r.observation);
  return reply({report:{...report,sourceAttestedDays:verifiedDays},coverage:'Source-declared complete UTC days; signature authenticates source, not tracking accuracy.'});
 }
 return reply({error:'Invalid connection action'},400);
 }catch(e){if([400,401,403,429,503].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Connection service unavailable'},503)}}
