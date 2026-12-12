import {randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {sealShares,openShares} from './share-vault.mjs';
import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
import {gaScope,validGaProperty,gaWindow,gaReportBody,gaReportResult} from './ga-policy.mjs';
export const gaCookie='__Host-waitly-ga-state';
export const gaNonce=()=>randomBytes(32).toString('base64url');
const nonceValid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export const gaDigest=v=>createHash('sha256').update(v).digest('hex');
export function gaConfig(env=process.env){
 const {WAITLY_GA_CLIENT_ID:id,WAITLY_GA_CLIENT_SECRET:secret,WAITLY_GA_KEY:key,WAITLY_PREVIEW_ORIGIN:origin}=env;
 if(typeof id!=='string'||id.length>200||!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)||typeof secret!=='string'||secret.length<16||secret.length>256||!nonceValid(key)||Buffer.from(key,'base64url').toString('base64url')!==key||[env.WAITLY_LINK_KEY,env.WAITLY_CONNECT_KEY,env.WAITLY_SHOPIFY_KEY].includes(key))return null;
 try{const u=new URL(origin);if(u.origin!==origin||u.protocol!=='https:')return null}catch{return null}
 return {id,secret,key,origin,callback:origin+'/api/connect/analytics/callback'};
}
export function gaVerifier(cfg,uid,state){
 if(!nonceValid(state)||typeof uid!=='string'||!uid.startsWith('neon:'))throw Error('Invalid authorization attempt');
 return createHmac('sha256',Buffer.from(cfg.key,'base64url')).update(JSON.stringify(['waitly-ga-pkce-v1',uid,state])).digest('base64url');
}
export function gaAuthorize(cfg,uid,state){
 const challenge=createHash('sha256').update(gaVerifier(cfg,uid,state)).digest('base64url');
 const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 u.search=new URLSearchParams({client_id:cfg.id,redirect_uri:cfg.callback,response_type:'code',scope:gaScope,access_type:'offline',prompt:'consent',state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
 return u.href;
}
export function gaCallback(url,cookie){
 try{
  const p=new URL(url).searchParams,keys=new Set();
  for(const [k,v] of p){if(keys.has(k)||v.length>2048)return null;keys.add(k)}
  const state=p.get('state'),code=p.get('code');
  if(p.has('error')||!nonceValid(state)||!nonceValid(cookie)||!timingSafeEqual(Buffer.from(state),Buffer.from(cookie))||typeof code!=='string'||code.length<8||code.length>2048||/[\s\u0000-\u001f\u007f]/.test(code))return null;
  return {state,code};
 }catch{return null}
}
const opaque=v=>typeof v==='string'&&v.length>=16&&v.length<=2048&&!/[\s\u0000-\u001f\u007f]/.test(v);
export function gaTokens(raw,oldRefresh=null){
 if(!raw||!opaque(raw.access_token)||typeof raw.token_type!=='string'||raw.token_type.toLowerCase()!=='bearer'||!Number.isSafeInteger(raw.expires_in)||raw.expires_in<60||raw.expires_in>86400)throw Error('Invalid Google token response');
 if(raw.scope!==undefined&&raw.scope!==gaScope||!oldRefresh&&raw.scope!==gaScope)throw Error('Unexpected Google authorization scope');
 const refresh=raw.refresh_token??oldRefresh;
 if(!opaque(refresh))throw Error('Google did not provide an offline grant');
 return {accessToken:raw.access_token,refreshToken:refresh};
}
export const sealGaRefresh=(refresh,cfg,uid,propertyId)=>sealShares({refresh},cfg.key,'ga:'+uid,propertyId);
export function openGaRefresh(cipher,cfg,uid,propertyId){const t=openShares(cipher,cfg.key,'ga:'+uid,propertyId);if(!opaque(t?.refresh))throw Error('Invalid stored Google grant');return t.refresh}
const failure=(message,status=503)=>Object.assign(Error(message),{status});
async function googleJson(url,options,fetcher){
 let r;try{r=await fetcher(url,{...options,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6500)})}catch{throw failure('Google request unavailable')}
 if(!r.ok){if(r.status===400&&url==='https://oauth2.googleapis.com/token'){let invalid=false;try{invalid=parseJSONBytes(await readBoundedBody(r,8192))?.error==='invalid_grant'}catch{}if(invalid)throw failure('Google authorization expired',401)}
  throw failure('Google request rejected',r.status===401||r.status===403?401:r.status===429?429:503);
 }
 try{return parseJSONBytes(await readBoundedBody(r,256000))}catch{throw failure('Invalid Google response')}
}
async function token(cfg,fields,old,fetcher){const raw=await googleJson('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:cfg.id,client_secret:cfg.secret,...fields}).toString()},fetcher);return gaTokens(raw,old)}
export const gaExchange=(cfg,uid,callback,fetcher=fetch)=>token(cfg,{grant_type:'authorization_code',code:callback.code,redirect_uri:cfg.callback,code_verifier:gaVerifier(cfg,uid,callback.state)},null,fetcher);
export const gaRefresh=(cfg,refreshToken,fetcher=fetch)=>token(cfg,{grant_type:'refresh_token',refresh_token:refreshToken},refreshToken,fetcher);
export async function gaProperty(propertyId,accessToken,fetcher=fetch){
 if(!validGaProperty(propertyId))throw Error('Invalid property ID');
 const r=await googleJson('https://analyticsadmin.googleapis.com/v1beta/properties/'+propertyId,{method:'GET',headers:{Authorization:'Bearer '+accessToken}},fetcher);
 if(r?.name!=='properties/'+propertyId||r.deleteTime||typeof r.displayName!=='string'||!r.displayName.trim()||r.displayName.length>100||/[\u0000-\u001f\u007f]/.test(r.displayName))throw Error('Property unavailable');
 gaWindow(r.timeZone);
 return {name:r.displayName,timeZone:r.timeZone};
}
export async function gaReadReport(propertyId,accessToken,itemId,timeZone,fetcher=fetch,now=Date.now()){
 if(!validGaProperty(propertyId))throw Error('Invalid property ID');
 const window=gaWindow(timeZone,now);
 const raw=await googleJson('https://analyticsdata.googleapis.com/v1beta/properties/'+propertyId+':runReport',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify(gaReportBody(itemId,window))},fetcher);
 return gaReportResult(raw,itemId,window,timeZone);
}
