import {randomUUID} from 'node:crypto';
import {openShopifyTokens,sealShopifyTokens,refreshShopify,readShopifyProducts} from './shopify-server.mjs';
import {limitActor} from './rate-limits.mjs';
export async function runCatalogRefresh(sql,cfg,{lease=randomUUID(),rate=limitActor,refresh=refreshShopify,read=readShopifyProducts,now=Date.now}={}){
 const [r]=await sql`SELECT waitly_catalog_claim(${lease}::uuid) AS result`;const job=r?.result;
 if(job?.status!=='claimed')return {status:['idle','disabled','limit'].includes(job?.status)?job.status:'unavailable'};
 const {ownerUid:uid,claim:c}=job;let reconnect=false;
 async function active(){const [a]=await sql`SELECT waitly_catalog_active(${uid},${lease}::uuid) AS active`;if(!a?.active)throw Error('Approval changed')}
 try{
  await rate(sql,'shopify_owner',uid);await rate(sql,'shopify_global','all');await active();
  let t=openShopifyTokens(c.cipher,cfg,uid,c.shop);
  if(Date.parse(t.refreshExpiresAt)<=now())throw Object.assign(Error('Reconnect required'),{status:401});
  if(Date.parse(t.accessExpiresAt)<=now()+60000){
   t=await refresh(c.shop,t.refreshToken,cfg);
   const [saved]=await sql`SELECT waitly_shopify_save_tokens(${uid},${lease}::uuid,${sealShopifyTokens(t,cfg,uid,c.shop)},${t.accessExpiresAt}::timestamptz,${t.refreshExpiresAt}::timestamptz,false) AS ok`;
   if(!saved?.ok)throw Error('Store authorization changed');
  }
  await active();
  const page=await read(c.shop,t.accessToken);
  const [done]=await sql`SELECT waitly_catalog_finish(${uid},${lease}::uuid,${JSON.stringify(page.products)}::jsonb,${page.hasMore},false) AS result`;
  if(done?.result==='completed'||done?.result==='stopped')return {status:done.result};
 }catch(e){reconnect=e?.status===401}
 const [failed]=await sql`SELECT waitly_catalog_finish(${uid},${lease}::uuid,NULL,NULL,${reconnect}) AS result`;
 return {status:failed?.result==='failed'?'failed':'stopped'};
}
