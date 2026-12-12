import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreatorSession} from '../../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../../lib/account-access.mjs';
import {mayUseConnections} from '../../../../../lib/access-policy.mjs';
import {connectReleased} from '../../../../../lib/connect-payload.mjs';
import {shopifyReleased} from '../../../../../lib/shopify-policy.mjs';
import {limitRequest,limitActor} from '../../../../../lib/rate-limits.mjs';
import {shopifyConfig,stateCookie,verifyShopifyCallback,digestState,exchangeShopify,sealShopifyTokens} from '../../../../../lib/shopify-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const finish=(origin,result)=>new Response(null,{status:303,headers:{Location:origin+'/?shopify='+result+'#operations/connections','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':stateCookie+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'}});
export async function GET(req){
 const cfg=shopifyConfig();
 if(!shopifyReleased||!connectReleased||!cfg||new URL(req.url).origin!==cfg.origin)return new Response('Store authorization unavailable.',{status:503,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 let sql,uid,lease;
 try{
 const cookies=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(stateCookie+'='));
 const verified=verifyShopifyCallback(req.url,cookies.length===1?cookies[0].slice(stateCookie.length+1):null,cfg.secret);
 if(!verified)return finish(cfg.origin,'failed');
 // This cross-site callback has a validated provider HMAC and browser nonce;
 // the signed-in verified creator must also match the durable OAuth attempt.
 ({uid}=await requireCreatorSession());sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'shopify');await limitActor(sql,'shopify_owner',uid);await limitActor(sql,'shopify_global','all');
 const access=await readAccountAccess(sql,uid);if(access.plan!=='business'||!mayUseConnections(access))return finish(cfg.origin,'failed');
 lease=randomUUID();const [r]=await sql`SELECT waitly_shopify_claim_oauth(${uid},${verified.shop},${digestState(verified.state)},${lease}::uuid) AS result`;
 if(r?.result!=='claimed'){lease=null;return finish(cfg.origin,'failed')}
 const t=await exchangeShopify(verified.shop,verified.code,cfg);
 const [saved]=await sql`SELECT waitly_shopify_save_tokens(${uid},${lease}::uuid,${sealShopifyTokens(t,cfg,uid,verified.shop)},${t.accessExpiresAt}::timestamptz,${t.refreshExpiresAt}::timestamptz,true) AS ok`;
 if(!saved?.ok)throw Error('Authorization changed');
 return finish(cfg.origin,'connected');
 }catch{
 if(lease&&sql&&uid)try{await sql`SELECT waitly_shopify_finish(${uid},${lease}::uuid,NULL,NULL,true)`}catch{}
 return finish(cfg.origin,'failed');
 }}
