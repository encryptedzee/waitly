import {neon} from '@neondatabase/serverless';
import {verifyKey} from '../../../../lib/outcomes.mjs';
import {connectReleased} from '../../../../lib/connect-payload.mjs';
import {autopilotReleased} from '../../../../lib/autopilot-policy.mjs';
import {releaseGates} from '../../../../lib/access-policy.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const header=req.headers.get('authorization')||'';
 if(!header.startsWith('Bearer ')||!verifyKey(header.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 // No schedule is registered. No work even if an authorized caller reaches this route.
 if(!autopilotReleased||!connectReleased||!releaseGates.billing||!releaseGates.organizations||!releaseGates.connections||!releaseGates.autopilot||!releaseGates.businessMonitoring)return reply({enabled:false,completed:0});
 if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
 try{const sql=neon(process.env.DATABASE_URL);const [r]=await sql`SELECT waitly_run_monitor_batch() AS result`;return reply(r.result,r.result.failed?503:200)}
 catch(e){console.error('Autopilot batch failed:',e?.code||'unknown');return reply({error:'Service unavailable'},503)}
}
