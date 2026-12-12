import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {sealShares,openShares} from './share-vault.mjs';
import {validShopDomain,validOAuthNonce,shopifyApiVersion,shopifyProductLimit,catalogPage} from './shopify-policy.mjs';
import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
export const nonce=()=>randomBytes(32).toString('base64url');
export const digestState=v=>createHash('sha256').update(v).digest('hex');
export const stateCookie='__Host-waitly-shopify-state';
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function shopifyConfig(env=process.env){
 const {WAITLY_SHOPIFY_CLIENT_ID:id,WAITLY_SHOPIFY_CLIENT_SECRET:secret,WAITLY_SHOPIFY_KEY:key,WAITLY_PREVIEW_ORIGIN:origin}=env;
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(id)||typeof secret!=='string'||secret.length<24||secret.length>256||!validOAuthNonce(key)||Buffer.from(key,'base64url').toString('base64url')!==key||key===env.WAITLY_LINK_KEY||key===env.WAITLY_CONNECT_KEY)return null;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin)return null}catch{return null}
 return {id,secret,key,origin,callback:origin+'/api/connect/shopify/callback'};
}
function shopOrigin(shop){if(!validShopDomain(shop))throw Error('Invalid store domain');return 'https://'+shop}
export function authorizeShop(shop,state,cfg){
 if(!validOAuthNonce(state))throw Error('Invalid authorization state');
 const u=new URL(shopOrigin(shop)+'/admin/oauth/authorize');
 u.search=new URLSearchParams({client_id:cfg.id,scope:'read_products',redirect_uri:cfg.callback,state}).toString();
 return u.href;
}
export function verifyShopifyCallback(url,browserState,secret,now=Date.now()){
 try{
  const p=new URL(url).searchParams,seen=new Set(),pairs=[];
  for(const [k,v] of p){if(seen.has(k)||!/^[a-zA-Z0-9_]+$/.test(k)||v.length>1024||/[&\r\n\u0000]/.test(v))return null;seen.add(k);if(k!=='hmac')pairs.push([k,v])}
  const shop=p.get('shop'),state=p.get('state'),code=p.get('code'),hmac=p.get('hmac'),timestamp=p.get('timestamp');
  if(!validShopDomain(shop)||!validOAuthNonce(state)||!validOAuthNonce(browserState)||!safeEqual(state,browserState)||!code||!/^[A-Za-z0-9_-]{8,256}$/.test(code)||!hmac||!/^[a-f0-9]{64}$/.test(hmac)||!timestamp||!/^\d{10}$/.test(timestamp)||!Number.isFinite(now)||Math.abs(Number(timestamp)-Math.floor(now/1000))>300)return null;
  pairs.sort(([a],[b])=>a<b?-1:a>b?1:0);
  const mac=createHmac('sha256',secret).update(pairs.map(([k,v])=>k+'='+v).join('&')).digest('hex');
  return safeEqual(mac,hmac)?{shop,state,code}:null;
 }catch{return null}
}
export function tokenBundle(raw,now=Date.now()){
 const opaque=v=>typeof v==='string'&&v.length>=16&&v.length<=1024&&/^[A-Za-z0-9_-]+$/.test(v);
 if(!raw||raw.scope!=='read_products'||!opaque(raw.access_token)||!opaque(raw.refresh_token)||!Number.isSafeInteger(raw.expires_in)||raw.expires_in<60||raw.expires_in>86400||!Number.isSafeInteger(raw.refresh_token_expires_in)||raw.refresh_token_expires_in<=raw.expires_in||raw.refresh_token_expires_in>366*86400||!Number.isFinite(now))throw Error('Shopify did not return the expected limited expiring credentials.');
 return {accessToken:raw.access_token,refreshToken:raw.refresh_token,accessExpiresAt:new Date(now+raw.expires_in*1000).toISOString(),refreshExpiresAt:new Date(now+raw.refresh_token_expires_in*1000).toISOString()};
}
export const sealShopifyTokens=(bundle,cfg,uid,shop)=>sealShares(bundle,cfg.key,'shopify:'+uid,shop);
export function openShopifyTokens(cipher,cfg,uid,shop){const t=openShares(cipher,cfg.key,'shopify:'+uid,shop);if(typeof t?.accessToken!=='string'||typeof t?.refreshToken!=='string'||!Number.isFinite(Date.parse(t.accessExpiresAt))||!Number.isFinite(Date.parse(t.refreshExpiresAt)))throw Error('Invalid stored credentials');return t}
async function providerJson(url,options,fetcher){
 let r;try{r=await fetcher(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)})}catch{throw Object.assign(Error('Shopify request unavailable.'),{status:503})}
 if(!r.ok)throw Object.assign(Error('Shopify rejected or could not complete the request.'),{status:r.status===401||r.status===403?401:r.status===429?429:503});
 try{return parseJSONBytes(await readBoundedBody(r,512000))}catch{throw Object.assign(Error('Invalid Shopify response.'),{status:503})}
}
async function tokenRequest(shop,cfg,body,fetcher){
 const raw=await providerJson(shopOrigin(shop)+'/admin/oauth/access_token',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({client_id:cfg.id,client_secret:cfg.secret,...body})},fetcher);
 return tokenBundle(raw);
}
export async function exchangeShopify(shop,code,cfg,fetcher=fetch){return tokenRequest(shop,cfg,{code,expiring:1},fetcher)}
export async function refreshShopify(shop,refreshToken,cfg,fetcher=fetch){return tokenRequest(shop,cfg,{grant_type:'refresh_token',refresh_token:refreshToken},fetcher)}
export async function readShopifyProducts(shop,accessToken,fetcher=fetch){
 const raw=await providerJson(shopOrigin(shop)+'/admin/api/'+shopifyApiVersion+'/graphql.json',{method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':accessToken},body:JSON.stringify({query:'query WaitlyCatalog($first:Int!){products(first:$first){nodes{id title status} pageInfo{hasNextPage}}}',variables:{first:shopifyProductLimit}})},fetcher);
 if(raw.errors?.length||!raw.data?.products)throw Object.assign(Error('Shopify catalog query unavailable.'),{status:503});
 return catalogPage(raw.data.products);
}
