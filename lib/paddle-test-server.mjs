import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
import {paddleId,sandboxPrice,sandboxTransaction,validAttemptId} from './payment-test-policy.mjs';
// Fixed sandbox host. This module has no live API path.
export function paddleTestConfig(env=process.env){
 const apiKey=env.WAITLY_PADDLE_TEST_API_KEY,token=env.WAITLY_PADDLE_TEST_CLIENT_TOKEN,pro=env.WAITLY_PADDLE_TEST_PRO_PRICE,business=env.WAITLY_PADDLE_TEST_BUSINESS_PRICE,origin=env.WAITLY_PREVIEW_ORIGIN;
 if(typeof apiKey!=='string'||!apiKey.startsWith('pdl_sdbx_apikey_')||apiKey.length<30||apiKey.length>256||typeof token!=='string'||!/^test_[A-Za-z0-9_-]{10,200}$/.test(token)||!paddleId(pro,'pri')||!paddleId(business,'pri')||pro===business)return null;
 try{const u=new URL(origin);if(u.origin!==origin||u.protocol!=='https:')return null}catch{return null}
 return {apiKey,token,prices:{pro,business},origin,checkoutPage:origin+'/payment-test'};
}
async function provider(path,cfg,method='GET',body,fetcher=fetch){
 let r;try{r=await fetcher('https://sandbox-api.paddle.com'+path,{method,headers:{Authorization:'Bearer '+cfg.apiKey,'Paddle-Version':'1','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)})}catch{throw Object.assign(Error('Sandbox provider unavailable'),{status:503})}
 if(!r.ok)throw Object.assign(Error('Sandbox provider request rejected'),{status:r.status===429?429:503});
 try{return parseJSONBytes(await readBoundedBody(r,512000)).data}catch{throw Object.assign(Error('Invalid sandbox provider response'),{status:503})}
}
export async function checkTestPrice(cfg,plan,fetcher=fetch){const id=cfg.prices[plan];if(!paddleId(id,'pri'))throw Error('Unknown price');return sandboxPrice(await provider('/prices/'+id,cfg,'GET',undefined,fetcher),id,plan)}
export async function createTestTransaction(cfg,a,fetcher=fetch){
 if(!validAttemptId(a.id)||cfg.prices[a.plan]!==a.price_id)throw Error('Invalid sandbox attempt');
 const t=await provider('/transactions',cfg,'POST',{items:[{price_id:a.price_id,quantity:1}],currency_code:'USD',collection_mode:'automatic',custom_data:{waitly_test_attempt:a.id,waitly_environment:'sandbox'},checkout:{url:cfg.checkoutPage}},fetcher);
 return sandboxTransaction(t,a,{creating:true});
}
export async function verifyTestTransaction(cfg,a,fetcher=fetch){
 if(!paddleId(a.transaction_id,'txn'))throw Error('Invalid stored transaction');
 return sandboxTransaction(await provider('/transactions/'+a.transaction_id,cfg,'GET',undefined,fetcher),a);
}
export function verifyTestEvent(header,body,secret,now=Date.now()){
 if(typeof secret!=='string'||secret.length<16||secret.length>512||typeof header!=='string'||header.length>1024||!Buffer.isBuffer(body))return null;
 const parts=header.split(';').map(x=>x.trim()),ts=parts.filter(x=>/^ts=\d{10}$/.test(x)),macs=parts.filter(x=>/^h1=[a-f0-9]{64}$/.test(x));
 if(ts.length!==1||!macs.length||macs.length>4||parts.length!==1+macs.length||!Number.isFinite(now)||Math.abs(Number(ts[0].slice(3))-Math.floor(now/1000))>5)return null;
 const expected=createHmac('sha256',secret).update(ts[0].slice(3)+':').update(body).digest();
 if(!macs.some(m=>timingSafeEqual(expected,Buffer.from(m.slice(3),'hex'))))return null;
 try{const e=parseJSONBytes(body);if(!paddleId(e.event_id,'evt')||!paddleId(e.data?.id,'txn')||!['transaction.completed','transaction.payment_failed','transaction.canceled'].includes(e.event_type)||typeof e.occurred_at!=='string'||!Number.isFinite(Date.parse(e.occurred_at)))return null;return {eventId:e.event_id,transactionId:e.data.id,kind:e.event_type,occurredAt:new Date(e.occurred_at).toISOString(),digest:createHash('sha256').update(body).digest('hex')}}catch{return null}
}
