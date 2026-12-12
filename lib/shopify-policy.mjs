// Standalone, read-only native catalog pilot. Analytics is a separate release.
export const shopifyReleased=false;
export const shopifyApiVersion='2026-10';
export const shopifyProductLimit=100;
export const validShopDomain=v=>typeof v==='string'&&v.length<=80&&/^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$/.test(v);
export const validOAuthNonce=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export function shopifyRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid Shopify request');
 const keys=Object.keys(b).sort().join(',');
 if(['list','sync','disconnect'].includes(b.action)&&keys==='action')return b;
 if(b.action==='start'&&keys==='action,shop'&&validShopDomain(b.shop))return b;
 throw Error('Invalid Shopify request');
}
export function catalogPage(data){
 if(!data||!Array.isArray(data.nodes)||data.nodes.length>shopifyProductLimit||typeof data.pageInfo?.hasNextPage!=='boolean')throw Error('Invalid product catalog');
 const seen=new Set(),products=data.nodes.map(p=>{
  if(!p||typeof p.id!=='string'||!/^gid:\/\/shopify\/Product\/[1-9][0-9]{0,24}$/.test(p.id)||seen.has(p.id)||typeof p.title!=='string'||!p.title.trim()||p.title.length>500||/[\u0000-\u001f\u007f]/.test(p.title)||!['ACTIVE','DRAFT','ARCHIVED','UNLISTED'].includes(p.status))throw Error('Invalid catalog product');
  seen.add(p.id);return {id:p.id,title:p.title,status:p.status};
 });
 return {products,hasMore:data.pageInfo.hasNextPage};
}
