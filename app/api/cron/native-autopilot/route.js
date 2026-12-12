import {neon} from '@neondatabase/serverless';
import {verifyKey} from '../../../../lib/outcomes.mjs';
import {nativeWorkerReleased} from '../../../../lib/native-autopilot.mjs';
import {gaConfig} from '../../../../lib/ga-server.mjs';
import {shopifyConfig} from '../../../../lib/shopify-server.mjs';
import {runNativeMonitor} from '../../../../lib/native-autopilot-worker.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer ')||!verifyKey(h.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 if(!nativeWorkerReleased())return reply({enabled:false,completed:0});
 const cfg=gaConfig();if(!cfg||!shopifyConfig()||!process.env.DATABASE_URL)return reply({error:'Worker not configured'},503);
 try{const r=await runNativeMonitor(neon(process.env.DATABASE_URL),cfg);return reply(r,['failed','unavailable'].includes(r.status)?503:200)}
 catch{console.error('Native Autopilot worker failed');return reply({error:'Worker unavailable'},503)}
}
