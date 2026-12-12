import {neon} from '@neondatabase/serverless';
import {verifyKey} from '../../../../lib/outcomes.mjs';
import {businessSchedulerReleased,runBusinessTick} from '../../../../lib/business-scheduler.mjs';
import {shopifyConfig} from '../../../../lib/shopify-server.mjs';
import {gaConfig} from '../../../../lib/ga-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer ')||!verifyKey(h.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 if(!businessSchedulerReleased)return reply({enabled:false,status:'disabled'});
 if(!process.env.DATABASE_URL)return reply({error:'Scheduler not configured'},503);
 try{const r=await runBusinessTick(neon(process.env.DATABASE_URL),{shopify:shopifyConfig(),ga:gaConfig()});return reply(r,r.status==='degraded'?503:200)}
 catch{console.error('Business scheduler failed');return reply({error:'Scheduler unavailable'},503)}
}
