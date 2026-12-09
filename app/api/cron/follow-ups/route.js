import {neon} from '@neondatabase/serverless';
import {verifyKey} from '../../../../lib/outcomes.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const header=req.headers.get('authorization')||'';
 if(!header.startsWith('Bearer ')||!verifyKey(header.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
 try{const sql=neon(process.env.DATABASE_URL);const rows=await sql`SELECT waitly_queue_followups() AS queued`;return reply({queued:rows[0].queued,delivered:0})}
 catch(e){console.error('Follow-up queue failed:',e?.code||'unknown');return reply({error:'Service unavailable'},503)}
}
