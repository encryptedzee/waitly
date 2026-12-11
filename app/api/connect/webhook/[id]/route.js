import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../../../lib/rate-limits.mjs';
import {connectReleased,connectLimits,validConnectId,validateSnapshot} from '../../../../../lib/connect-payload.mjs';
import {connectionVaultReady,openConnectionSecret,verifySnapshotSignature,readBoundedBody,parseJSONBytes,snapshotDigest} from '../../../../../lib/connect-security.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req,{params}){try{
 // No webhook, database write or credential access in the current release.
 if(!connectReleased||!connectionVaultReady())return reply({error:'Webhook ingestion is not released'},503);
 const {id}=await params;
 if(!validConnectId(id)||!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Invalid request'},400);
 const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'connect_webhook');
 const ts=req.headers.get('x-waitly-timestamp'),sig=req.headers.get('x-waitly-signature');
 if(!/^\d{10}$/.test(ts||'')||!/^v1=[a-f0-9]{64}$/.test(sig||'')||Math.abs(Number(ts)-Math.floor(Date.now()/1000))>300)return reply({error:'Invalid signature'},401);
 const body=await readBoundedBody(req,connectLimits.bodyBytes);
 const [c]=await sql`SELECT owner_uid,secret_ciphertext FROM waitly_connections WHERE id=${id}::uuid AND status='active'`;
 if(!c)return reply({error:'Invalid signature'},401);
 const secret=openConnectionSecret(c.secret_ciphertext,process.env.WAITLY_CONNECT_KEY,c.owner_uid,id);
 if(!verifySnapshotSignature(secret,id,ts,sig,body))return reply({error:'Invalid signature'},401);
 await limitActor(sql,'connect_sender',id);
 let v;try{v=validateSnapshot(parseJSONBytes(body))}catch{return reply({error:'Invalid daily aggregate'},400)}
 const [r]=await sql`SELECT waitly_ingest_snapshot(${id}::uuid,${c.secret_ciphertext},${v.eventId},${snapshotDigest(body)},${v.productId},${v.productName},${v.date}::date,${v.views}::integer,${v.purchases}::integer) AS result`;
 if(r?.result==='saved'||r?.result==='duplicate')return reply({ok:true,duplicate:r.result==='duplicate'},r.result==='saved'?201:200);
 if(r?.result==='conflict')return reply({error:'Conflicting event or completed daily observation'},409);
 if(r?.result==='limit')return reply({error:'Connection storage allowance reached'},409);
 if(r?.result==='invalid')return reply({error:'Invalid daily aggregate'},400);
 return reply({error:'Connection unavailable'},403);
 }catch(e){if([400,413,429].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Webhook service unavailable'},503)}}
