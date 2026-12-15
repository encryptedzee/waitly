import {neon} from '@neondatabase/serverless';
import {followupSchedulerMode} from '../../../../lib/cloudflare-followups.mjs';
import {verifyKey} from '../../../../lib/outcomes.mjs';
import {deliverPushBatch} from '../../../../lib/push-delivery.mjs';
import {cleanLinkDocuments} from '../../../../lib/link-document-storage.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const header=req.headers.get('authorization')||'';
 if(!header.startsWith('Bearer ')||!verifyKey(header.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 if(followupSchedulerMode(process.env)==='disabled')return reply({status:'disabled'});
 if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
 try{const sql=neon(process.env.DATABASE_URL);const rows=await sql`SELECT waitly_scan_followups() AS queued`;const [prune]=await sql`SELECT waitly_prune_rate_limits() AS removed`;const push=await deliverPushBatch(sql);const documentsCleaned=await cleanLinkDocuments(sql).catch(error=>{
  console.warn('Supporting document cleanup unavailable:',error?.code||'unknown');return 0;
 });return reply({queued:rows[0].queued,rateBucketsPruned:prune?.removed||0,push,documentsCleaned})}
 catch(e){console.error('Follow-up queue failed:',e?.code||'unknown');return reply({error:'Service unavailable'},503)}
}
