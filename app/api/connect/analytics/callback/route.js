import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreatorSession} from '../../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../../lib/account-access.mjs';
import {mayUseConnections} from '../../../../../lib/access-policy.mjs';
import {connectReleased} from '../../../../../lib/connect-payload.mjs';
import {gaReleased} from '../../../../../lib/ga-policy.mjs';
import {limitRequest,limitActor} from '../../../../../lib/rate-limits.mjs';
import {gaConfig,gaCookie,gaCallback,gaDigest,gaExchange,gaProperty,sealGaRefresh} from '../../../../../lib/ga-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const finish=(origin,result)=>new Response(null,{status:303,headers:{Location:origin+'/?analytics='+result+'#operations/connections','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':gaCookie+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'}});
export async function GET(req){
 const cfg=gaConfig();
 if(!gaReleased||!connectReleased||!cfg||new URL(req.url).origin!==cfg.origin)return new Response('Analytics authorization unavailable.',{status:503,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 let sql,uid,lease;
 try{
 const cookies=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(gaCookie+'='));
 const callback=gaCallback(req.url,cookies.length===1?cookies[0].slice(gaCookie.length+1):null);if(!callback)return finish(cfg.origin,'failed');
 ({uid}=await requireCreatorSession());sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'analytics');await limitActor(sql,'analytics_owner',uid);await limitActor(sql,'analytics_provider_owner',uid);await limitActor(sql,'analytics_provider_global','all');
 const access=await readAccountAccess(sql,uid);if(access.plan!=='business'||!mayUseConnections(access))return finish(cfg.origin,'failed');
 lease=randomUUID();const [r]=await sql`SELECT waitly_ga_claim_oauth(${uid},${gaDigest(callback.state)},${lease}::uuid) AS property`;
 if(!r?.property){lease=null;return finish(cfg.origin,'failed')}
 const t=await gaExchange(cfg,uid,callback),p=await gaProperty(r.property,t.accessToken);
 const [saved]=await sql`SELECT waitly_ga_save_grant(${uid},${lease}::uuid,${sealGaRefresh(t.refreshToken,cfg,uid,r.property)},${p.name},${p.timeZone},true) AS ok`;
 if(!saved?.ok)throw Error('Authorization changed');
 return finish(cfg.origin,'connected');
 }catch{
 if(lease&&sql&&uid)try{await sql`SELECT waitly_ga_finish(${uid},${lease}::uuid,false,true)`}catch{}
 return finish(cfg.origin,'failed');
 }}
