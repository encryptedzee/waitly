import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {billingPricesMinor,billingReceiptImportReleased} from './billing-policy.mjs';
import {planBillingActive} from './plans.mjs';
import {paddleId,validAttemptId,sandboxPrice} from './payment-test-policy.mjs';
import {paddleReconcileReleased} from './paddle-reconcile.mjs';
import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
// Separate code release gates; sandbox and live paths never share credentials.
export const liveCheckoutReleased=false,livePortalReleased=false,liveWatchReleased=false;
export function checkoutReleased(){return liveCheckoutReleased&&livePortalReleased&&liveWatchReleased&&paddleReconcileReleased&&billingReceiptImportReleased&&planBillingActive}
export function liveKey(key){return typeof key==='string'&&key.startsWith('pdl_live_apikey_')&&key.length>=30&&key.length<=256}
export function livePaymentConfig(env=process.env){
 const readKey=env.WAITLY_PADDLE_LIVE_API_KEY,createKey=env.WAITLY_PADDLE_LIVE_CHECKOUT_KEY,portalKey=env.WAITLY_PADDLE_LIVE_PORTAL_KEY,token=env.WAITLY_PADDLE_LIVE_CLIENT_TOKEN,pro=env.WAITLY_PADDLE_LIVE_PRO_PRICE,business=env.WAITLY_PADDLE_LIVE_BUSINESS_PRICE,origin=env.WAITLY_PREVIEW_ORIGIN;
 if(!liveKey(readKey)||!liveKey(createKey)||!liveKey(portalKey)||new Set([readKey,createKey,portalKey]).size!==3||typeof token!=='string'||!/^live_[A-Za-z0-9_-]{10,200}$/.test(token)||!paddleId(pro,'pri')||!paddleId(business,'pri')||pro===business||[pro,business].some(p=>[env.WAITLY_PADDLE_TEST_PRO_PRICE,env.WAITLY_PADDLE_TEST_BUSINESS_PRICE].includes(p)))return null;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin)return null}catch{return null}
 return {readKey,createKey,portalKey,token,prices:{pro,business},origin};
}
export function emailProof(uid,email,env=process.env){
 if(typeof uid!=='string'||!uid.startsWith('neon:')||typeof email!=='string'||email.length>254||!email.includes('@')||!/^[A-Za-z0-9_-]{43}$/.test(env.WAITLY_LINK_KEY||''))throw Error('Verified account required');
 return createHmac('sha256',Buffer.from(env.WAITLY_LINK_KEY,'base64url')).update(JSON.stringify(['waitly-live-billing-v1',uid,email.trim().toLowerCase()])).digest('hex');
}
const sameProof=(a,b)=>typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&typeof b==='string'&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
export function livePaymentRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid payment request');
 const keys=Object.keys(b).sort().join(',');
 if(['list','portal'].includes(b.action)&&keys==='action')return b;
 if(b.action==='start'&&keys==='action,confirmed,plan'&&b.confirmed===true&&Object.hasOwn(billingPricesMinor,b.plan))return b;
 if(b.action==='verify'&&keys==='action,id'&&validAttemptId(b.id))return b;
 throw Error('Invalid payment request');
}
export async function liveRead(path,key,fetcher=fetch){return liveCall(path,key,'GET',null,fetcher)}
async function liveCall(path,key,method,body,fetcher){
 if(!liveKey(key)||typeof path!=='string'||!/^\/(?:prices|transactions|subscriptions|customers|adjustments)(?:\/|\?|$)/.test(path)||path.includes('..')||path.includes('\\')||path.includes('#'))throw Error('Invalid provider request');
 const r=await fetcher('https://api.paddle.com'+path,{method,headers:{Authorization:'Bearer '+key,'Paddle-Version':'1','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Object.assign(Error('Payment provider unavailable'),{status:r.status===429?429:503});
 return parseJSONBytes(await readBoundedBody(r,512000));
}
export async function checkLivePrice(cfg,plan,fetcher=fetch){
 const price=cfg.prices[plan];if(!paddleId(price,'pri'))throw Error('Invalid plan');
 return sandboxPrice((await liveRead('/prices/'+price,cfg.readKey,fetcher)).data,price,plan);
}
function exactTransaction(t,a,creating=false){
 if(!t||!paddleId(t.id,'txn')||(!creating&&t.id!==a.transaction_id)||t.origin!=='api'||t.collection_mode!=='automatic'||t.currency_code!=='USD'||t.discount_id!==null||t.custom_data?.waitly_live_attempt!==a.id||t.custom_data?.waitly_environment!=='live'||t.custom_data?.waitly_test_attempt!==undefined||!Array.isArray(t.items)||t.items.length!==1||t.items[0].price?.id!==a.price_id||t.items[0].quantity!==1||t.items[0].proration!==null)throw Error('Provider transaction needs review');
 return t;
}
export async function createLiveTransaction(cfg,a,fetcher=fetch){
 if(!validAttemptId(a.id)||cfg.prices[a.plan]!==a.price_id)throw Error('Invalid live attempt');
 const t=exactTransaction((await liveCall('/transactions',cfg.createKey,'POST',{items:[{price_id:a.price_id,quantity:1}],currency_code:'USD',collection_mode:'automatic',custom_data:{waitly_live_attempt:a.id,waitly_environment:'live'},checkout:{url:cfg.origin+'/payment-checkout'}},fetcher)).data,a,true);
 if(!['draft','ready'].includes(t.status))throw Error('Unexpected checkout state');return t.id;
}
export async function verifyLiveBinding(cfg,a,{email=null,env=process.env,fetcher=fetch}={}){
 if(!validAttemptId(a.id)||!paddleId(a.transaction_id,'txn')||!Object.hasOwn(billingPricesMinor,a.plan)||!paddleId(a.price_id,'pri'))throw Error('Invalid live attempt');
 if(email!==null&&!sameProof(emailProof(a.owner_uid,email,env),a.email_proof))throw Error('Checkout account identity changed');
 const t=exactTransaction((await liveRead('/transactions/'+a.transaction_id,cfg.readKey,fetcher)).data,a);
 if(t.status==='canceled')return {kind:'cancelled'};
 if(t.status!=='completed')return {kind:'pending'};
 if(!paddleId(t.subscription_id,'sub')||!paddleId(t.customer_id,'ctm'))throw Error('Subscription identity unavailable');
 const [s,c]=await Promise.all([liveRead('/subscriptions/'+t.subscription_id,cfg.readKey,fetcher),liveRead('/customers/'+t.customer_id,cfg.readKey,fetcher)]);
 const sub=s.data,customer=c.data;
 if(customer?.id!==t.customer_id||customer.status!=='active'||!sameProof(emailProof(a.owner_uid,customer.email,env),a.email_proof)||sub?.id!==t.subscription_id||sub.customer_id!==t.customer_id||sub.custom_data?.waitly_live_attempt!==a.id||sub.custom_data?.waitly_environment!=='live'||sub.custom_data?.waitly_test_attempt!==undefined||sub.collection_mode!=='automatic'||sub.currency_code!=='USD'||sub.billing_cycle?.interval!=='month'||sub.billing_cycle?.frequency!==1||sub.discount!==null||!Array.isArray(sub.items)||sub.items.length!==1||sub.items[0].price?.id!==a.price_id||sub.items[0].quantity!==1||sub.items[0].trial_dates!==null||!['active','past_due','canceled','paused'].includes(sub.status))throw Error('Subscription account needs review');
 const z=t.details?.totals,gross=billingPricesMinor[a.plan],tax=typeof z?.tax==='string'&&/^(0|[1-9][0-9]{0,7})$/.test(z.tax)?Number(z.tax):NaN;
 if(z?.currency_code!=='USD'||z.subtotal!==String(gross)||!Number.isSafeInteger(tax)||z.grand_total!==String(gross+tax)||z.discount!=='0'||z.credit!=='0'||z.balance!=='0')throw Error('Checkout amount needs review');
 return {kind:'bind',subscriptionId:t.subscription_id,customerId:t.customer_id,evidence:createHash('sha256').update(JSON.stringify(['waitly-live-binding-v1',a.id,a.owner_uid,a.plan,a.price_id,t.id,t.subscription_id,t.customer_id,a.email_proof])).digest('hex')};
}
export function portalUrl(value,subscriptionId){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='customer-portal.paddle.com'||u.port||u.username||u.password||u.hash||!/^\/cpl_[a-z0-9]{26}$/.test(u.pathname)||u.searchParams.get('action')!=='view_subscription'||u.searchParams.get('subscription_id')!==subscriptionId||u.searchParams.getAll('token').length!==1||!u.searchParams.get('token')||u.href.length>8192)return null;return u.href}catch{return null}
}
export async function createPortal(cfg,b,uid,email,fetcher=fetch,env=process.env){
 if(!paddleId(b.customer_id,'ctm')||!paddleId(b.subscription_id,'sub')||!sameProof(emailProof(uid,email,env),b.email_proof))throw Error('Subscription ownership unavailable');
 const c=(await liveRead('/customers/'+b.customer_id,cfg.readKey,fetcher)).data;
 if(c?.id!==b.customer_id||c.status!=='active'||!sameProof(emailProof(uid,c.email,env),b.email_proof))throw Error('Provider account identity changed');
 const s=(await liveRead('/subscriptions/'+b.subscription_id,cfg.readKey,fetcher)).data;
 if(s?.id!==b.subscription_id||s.customer_id!==b.customer_id||s.custom_data?.waitly_live_attempt!==b.attempt_id||s.custom_data?.waitly_environment!=='live')throw Error('Subscription ownership changed');
 const r=(await liveCall('/customers/'+b.customer_id+'/portal-sessions',cfg.portalKey,'POST',{subscription_ids:[b.subscription_id]},fetcher)).data;
 const links=r?.urls?.subscriptions;
 if(r?.customer_id!==b.customer_id||!Array.isArray(links)||links.length!==1||links[0].id!==b.subscription_id)throw Error('Portal response unavailable');
 const url=portalUrl(links[0].view_subscription,b.subscription_id);if(!url)throw Error('Invalid portal link');return url;
}
export async function discoverTransactions(cfg,b,fetcher=fetch){
 if(!paddleId(b.subscription_id,'sub')||!paddleId(b.customer_id,'ctm'))throw Error('Invalid binding');
 const r=await liveRead('/transactions?subscription_id='+b.subscription_id+'&status=completed&per_page=30&order_by=id%5BDESC%5D',cfg.readKey,fetcher);
 if(!Array.isArray(r.data)||r.data.length>30||typeof r.meta?.pagination?.has_more!=='boolean')throw Error('Discovery incomplete');
 const ids=[];for(const t of r.data){if(!paddleId(t?.id,'txn')||t.subscription_id!==b.subscription_id||t.customer_id!==b.customer_id||t.status!=='completed'||t.custom_data?.waitly_environment==='sandbox'||t.custom_data?.waitly_test_attempt!==undefined)throw Error('Invalid discovery');if(t.id===b.initial_transaction_id||t.origin==='subscription_recurring')ids.push(t.id)}
 if(new Set(ids).size!==ids.length)throw Error('Duplicate discovery');
 return {kind:'discover',ids,complete:!r.meta.pagination.has_more};
}
