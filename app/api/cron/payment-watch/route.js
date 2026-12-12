import {neon} from '@neondatabase/serverless';
import {verifyKey} from '../../../../lib/outcomes.mjs';
import {liveWatchReleased,liveKey} from '../../../../lib/live-payment-policy.mjs';
import {paddleReconcileReleased} from '../../../../lib/paddle-reconcile.mjs';
import {runPaddleWatch} from '../../../../lib/paddle-watch-worker.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req){
 const h=req.headers.get('authorization')||'';
 if(!h.startsWith('Bearer ')||!verifyKey(h.slice(7),process.env.CRON_SECRET))return reply({error:'Unauthorized'},401);
 if(!liveWatchReleased||!paddleReconcileReleased)return reply({status:'disabled'});
 if(!process.env.DATABASE_URL||!liveKey(process.env.WAITLY_PADDLE_LIVE_API_KEY))return reply({error:'Payment watch not configured'},503);
 try{
  const sql=neon(process.env.DATABASE_URL),cfg={readKey:process.env.WAITLY_PADDLE_LIVE_API_KEY},counts={};
  // Two bounded jobs in parallel. Further invocations require an approved cadence.
  const jobs=await Promise.allSettled([runPaddleWatch(sql,cfg),runPaddleWatch(sql,cfg)]);
  for(const j of jobs){const s=j.status==='fulfilled'?j.value.status:'failed';counts[s]=(counts[s]||0)+1}
  return reply({counts,status:counts.failed||counts.unavailable?'degraded':'completed'},counts.failed||counts.unavailable?503:200);
 }catch{return reply({error:'Payment watch unavailable'},503)}
}
