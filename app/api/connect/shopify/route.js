import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../../lib/creator-auth.mjs';
import {readAccountAccess} from '../../../../lib/account-access.mjs';
import {mayUseConnections} from '../../../../lib/access-policy.mjs';
import {connectReleased} from '../../../../lib/connect-payload.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../../lib/connect-security.mjs';
import {limitRequest,limitActor} from '../../../../lib/rate-limits.mjs';
import {shopifyReleased,shopifyRequest} from '../../../../lib/shopify-policy.mjs';
import {shopifyConfig,nonce,digestState,stateCookie,authorizeShop,openShopifyTokens,sealShopifyTokens,refreshShopify,readShopifyProducts} from '../../../../lib/shopify-server.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',...headers}});
export async function POST(req){
 let sql,uid,lease;
 try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=shopifyRequest(parseJSONBytes(await readBoundedBody(req,2048)))}catch(e){return reply({error:'Invalid store request'},e.status||400)}
 ({uid}=await requireCreator(req));sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'shopify');await limitActor(sql,'shopify_owner',uid);
 const [schema]=await sql`SELECT to_regclass('public.waitly_shopify_stores') IS NOT NULL AS ready`;
 if(!schema?.ready)return reply({store:null,released:false,canConnect:false,schemaReady:false});
 if(b.action==='disconnect'){
  const [r]=await sql`SELECT waitly_shopify_disconnect(${uid}) AS ok`;return reply({ok:r?.ok===true});
 }
 const cfg=shopifyConfig(),access=await readAccountAccess(sql,uid);
 let permitted=false;
 if(shopifyReleased&&connectReleased&&cfg&&access.plan==='business'&&mayUseConnections(access)){
  const [r]=await sql`SELECT waitly_shopify_allowed(${uid}) AS allowed`;permitted=r?.allowed===true;
 }
 if(b.action==='list'){
  const [store]=await sql`SELECT shop,status,last_read_at,has_more,catalog FROM waitly_shopify_stores WHERE owner_uid=${uid}`;
  return reply({store:store||null,released:shopifyReleased&&connectReleased,canConnect:permitted,schemaReady:true});
 }
 if(!permitted)return reply({error:'Native Shopify catalog access is not enabled.'},403);
 await limitActor(sql,'shopify_global','all');
 if(b.action==='start'){
  const state=nonce(),[r]=await sql`SELECT waitly_shopify_start(${uid},${b.shop},${digestState(state)}) AS result`;
  if(r?.result!=='started')return reply({error:'Store authorization unavailable. Disconnect or contact support if necessary.'},409);
  return reply({authorizationUrl:authorizeShop(b.shop,state,cfg)},200,{'Set-Cookie':stateCookie+'='+state+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600'});
 }
 if(b.action==='sync'){
  lease=randomUUID();const [r]=await sql`SELECT waitly_shopify_claim_sync(${uid},${lease}::uuid) AS claim`;
  if(!r?.claim){lease=null;return reply({error:'Store unavailable, already refreshing or recently refreshed. Check the connection.'},409)}
  const c=r.claim;let t=openShopifyTokens(c.cipher,cfg,uid,c.shop);
  if(Date.parse(t.refreshExpiresAt)<=Date.now())throw Object.assign(Error('Reconnect the store.'),{status:401});
  if(Date.parse(t.accessExpiresAt)<=Date.now()+60000){
   t=await refreshShopify(c.shop,t.refreshToken,cfg);
   const [saved]=await sql`SELECT waitly_shopify_save_tokens(${uid},${lease}::uuid,${sealShopifyTokens(t,cfg,uid,c.shop)},${t.accessExpiresAt}::timestamptz,${t.refreshExpiresAt}::timestamptz,false) AS ok`;
   if(!saved?.ok)throw Object.assign(Error('Store authorization changed.'),{status:401});
  }
  const page=await readShopifyProducts(c.shop,t.accessToken);
  const [saved]=await sql`SELECT waitly_shopify_finish(${uid},${lease}::uuid,${JSON.stringify(page.products)}::jsonb,${page.hasMore},false) AS ok`;
  if(!saved?.ok)throw Object.assign(Error('Store authorization changed.'),{status:409});
  lease=null;return reply({ok:true});
 }
 return reply({error:'Invalid store action'},400);
 }catch(e){
 if(lease&&sql&&uid)try{await sql`SELECT waitly_shopify_finish(${uid},${lease}::uuid,NULL,NULL,${e?.status===401})`}catch{}
 return reply({error:e?.status===401?'Session or store authorization expired. Sign in or reconnect.':e?.status===403?'Store access not permitted.':e?.status===429?'Too many requests. Try again later.':'Shopify operation unavailable.'},[401,403,409,429,503].includes(e?.status)?e.status:503);
 }}
