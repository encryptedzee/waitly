import {plusPricing} from './plus-policy.mjs';
import {businessPricing} from './business-policy.mjs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
export const POLAR_VERSION='2026-10';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail=(message='Polar billing is temporarily unavailable.',status=503)=>Object.assign(Error(message),{status});
export function polarConfig(env=process.env,plan='plus',server='production'){
 if(!['plus','business'].includes(plan)||!['production','sandbox'].includes(server))return null;
 const sandbox=server==='sandbox',prefix=sandbox?'POLAR_SANDBOX_':'POLAR_',token=env[prefix+'ACCESS_TOKEN'],product=env[prefix+(plan==='business'?'BUSINESS_PRODUCT_ID':'PLUS_PRODUCT_ID')],secret=env[prefix+'WEBHOOK_SECRET'],origin=env.WAITLY_PREVIEW_ORIGIN;
 if(!sandbox&&env.POLAR_SERVER!=='production')return null;
 if(sandbox&&(env.POLAR_SANDBOX_ENABLED!=='true'||token===env.POLAR_ACCESS_TOKEN||secret===env.POLAR_WEBHOOK_SECRET||[env.POLAR_PLUS_PRODUCT_ID,env.POLAR_BUSINESS_PRODUCT_ID].includes(product)))return null;
 if(plan==='business'&&product===env[prefix+'PLUS_PRODUCT_ID'])return null;
 if(typeof token!=='string'||!token.startsWith('polar_oat_')||!uuid(product)||typeof secret!=='string'||!secret.startsWith('whsec_'))return null;
 try{const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin)return null}catch{return null}
 return {token,product,origin,plan,server,amount:plan==='business'?businessPricing.monthlyMinor:plusPricing.monthlyMinor};
}
export const polarReleased=(env=process.env,plan='plus')=>(plan==='business'?env.POLAR_BUSINESS_BILLING_ENABLED:env.POLAR_BILLING_ENABLED)==='true'&&!!polarConfig(env,plan);
export function externalId(uid){if(typeof uid!=='string'||!uid.startsWith('neon:')||uid.length<6||uid.length>125)throw fail('Sign in to continue.',401);return 'fultrail_'+createHash('sha256').update(uid).digest('hex')}
// Existing pilot identity is now sandbox-only, even when sandbox is incomplete.
// There is deliberately no fallback to a live checkout for the test account.
export function polarModeFor(uid,env=process.env){
 return /^fultrail_[a-f0-9]{64}$/.test(env.POLAR_TESTER_REF||'')&&externalId(uid)===env.POLAR_TESTER_REF?'sandbox':'production';
}
export function polarConfigFor(uid,env=process.env,plan='plus'){
 return polarConfig(env,plan,polarModeFor(uid,env));
}
export function polarAllowedFor(uid,env=process.env,plan='plus'){
 return polarModeFor(uid,env)==='sandbox'?!!polarConfigFor(uid,env,plan):polarReleased(env,plan);
}
async function request(cfg,path,{body,fetcher=fetch,missing=false}={}){
 const r=await fetcher((cfg.server==='sandbox'?'https://sandbox-api.polar.sh/v1/':'https://api.polar.sh/v1/')+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+cfg.token,'Polar-Version':POLAR_VERSION,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)});
 if(missing&&r.status===404&&r.headers.get('polar-version')===POLAR_VERSION)return null;
 if(!r.ok||r.headers.get('polar-version')!==POLAR_VERSION)throw fail();
 return r.json();
}
const usd=v=>typeof v==='string'&&v.toLowerCase()==='usd';
export function validateProduct(p,id,amount=plusPricing.monthlyMinor){
 const prices=Array.isArray(p?.prices)?p.prices.filter(x=>x.is_archived===false):[];
 if(p?.id!==id||!uuid(p.organization_id)||p.is_archived!==false||p.is_recurring!==true||p.recurring_interval!=='month'||p.recurring_interval_count!==1||p.trial_interval!=null||prices.length!==1||prices[0].amount_type!=='fixed'||prices[0].price_amount!==amount||!usd(prices[0].price_currency))throw fail('Subscription product configuration needs review.');
 return p;
}
export async function polarProduct(cfg,fetcher=fetch){return validateProduct(await request(cfg,'products/'+cfg.product,{fetcher}),cfg.product,cfg.amount??plusPricing.monthlyMinor)}
function listing(x){if(!Array.isArray(x?.items)||!Number.isInteger(x.pagination?.max_page)||x.pagination.max_page>1)throw fail('Billing history needs review.');return x.items}
function query(path,params){return path+'/?'+new URLSearchParams(params).toString()}
export function paidPeriod(s,orders,customer,product,now=Date.now(),plan='plus'){
 const amounts=plan==='business'?[businessPricing.monthlyMinor,999]:[plusPricing.monthlyMinor,500];
 const start=Date.parse(s?.current_period_start),end=Date.parse(s?.current_period_end);
 if(!uuid(s?.id)||s.product_id!==product||s.status!=='active'||!amounts.includes(s.amount)||!usd(s.currency)||s.recurring_interval!=='month'||(s.recurring_interval_count!=null&&s.recurring_interval_count!==1)||s.discount_id!=null||!Number.isFinite(now)||!(start<=now&&now<end)||end-start>32*86400000)return null;
 // An active subscription alone is not a receipt. Require the latest order for its current period.
 const current=orders.filter(o=>o.subscription_id===s.id&&Date.parse(o.created_at)>=start-300000&&Date.parse(o.created_at)<end).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const o=current[0];
 if(!o||!uuid(o.id)||o.customer_id!==customer||o.product_id!==product||o.status!=='paid'||o.paid!==true||o.subtotal_amount!==s.amount||o.discount_amount!==0||o.refunded_amount!==0||o.refunded_tax_amount!==0||!usd(o.currency)||o.discount_id!=null||!['subscription_create','subscription_cycle'].includes(o.billing_reason))return null;
 return {plan,status:'active',valid_from:new Date(start).toISOString(),expires_at:new Date(end).toISOString(),verified_at:new Date(now).toISOString(),billing_reference:'polar:'+o.id};
}
export async function readPolarPlus(cfg,uid,fetcher=fetch){
 const ext=externalId(uid),c=await request(cfg,'customers/external/'+ext+'/state',{fetcher,missing:true});
 if(!c)return null;
 if(c.external_id!==ext||!uuid(c.id)||c.deleted_at!=null||!Array.isArray(c.active_subscriptions))throw fail();
 const subs=c.active_subscriptions.filter(s=>s.product_id===cfg.product);
 if(subs.length!==1)return null;
 const s=subs[0];if(!uuid(s.id))throw fail();
 const orders=await request(cfg,query('orders',{subscription_id:s.id,limit:'10',sorting:'-created_at'}),{fetcher});
 if(!Array.isArray(orders?.items))throw fail();
 const paid=paidPeriod(s,orders.items,c.id,cfg.product,Date.now(),cfg.plan??'plus');
 return paid&&cfg.server==='sandbox'?{...paid,billing_reference:paid.billing_reference.replace(/^polar:/,'polar-sandbox:')}:paid;
}
function checkoutUrl(c,ext,cfg){
 let u;try{u=new URL(c?.url)}catch{throw fail()}
 if(c.external_customer_id!==ext||c.product_id!==cfg.product||c.amount!==(cfg.amount??plusPricing.monthlyMinor)||!usd(c.currency)||c.discount_id!=null||c.allow_discount_codes!==false||c.allow_trial!==false||c.status!=='open'||!(Date.parse(c.expires_at)>Date.now())||u.protocol!=='https:'||!(cfg.server==='sandbox'?['sandbox.polar.sh','sandbox-buy.polar.sh','buy.sandbox.polar.sh','sandbox-checkout.polar.sh','checkout.sandbox.polar.sh']:['polar.sh','buy.polar.sh','checkout.polar.sh']).includes(u.hostname)||u.port||u.username||u.password)throw fail('Checkout needs review.');
 return u.href;
}
async function inspectCheckout(cfg,uid,fetcher=fetch){
 const ext=externalId(uid);await polarProduct(cfg,fetcher);
 const subs=listing(await request(cfg,query('subscriptions',{external_customer_id:ext,limit:'100'}),{fetcher}));
 if(subs.some(s=>!['canceled','incomplete_expired'].includes(s.status)))throw fail('A subscription already exists. Manage it in the Polar customer portal.',409);
 const confirmed=listing(await request(cfg,query('checkouts',{external_customer_id:ext,status:'confirmed',limit:'100'}),{fetcher}));
 if(confirmed.length)throw fail('Payment is still being confirmed. Check your account before retrying.',409);
 const open=listing(await request(cfg,query('checkouts',{external_customer_id:ext,status:'open',limit:'100'}),{fetcher})).filter(c=>Date.parse(c.expires_at)>Date.now());
 if(open.length>1||open.some(c=>c.product_id!==cfg.product))throw fail('Another checkout is already open. Finish it or let it expire before changing plans.',409);
 return {ext,open};
}
export async function polarPreflight(cfg,uid,fetcher=fetch){
 const ext=externalId(uid);
 await polarProduct(cfg,fetcher);
 const filters={external_customer_id:ext,product_id:cfg.product,limit:'100'};
 const subs=listing(await request(cfg,query('subscriptions',filters),{fetcher}));
 const checkouts=listing(await request(cfg,query('checkouts',filters),{fetcher}));
 const orders=listing(await request(cfg,query('orders',{...filters,limit:'100'}),{fetcher}));
 const customer=await request(cfg,'customers/external/'+ext+'/state',{fetcher,missing:true});
 if(customer&&(customer.external_id!==ext||!uuid(customer.id)||!Array.isArray(customer.active_subscriptions)))throw fail('Customer identity needs review.');
 return {testerReference:ext,productVerified:true,readApisVerified:true,existingSubscriptions:subs.length,existingCheckouts:checkouts.length,existingOrders:orders.length,customerExists:!!customer};
}
export async function startPolarCheckout(cfg,{uid,email},fetcher=fetch){
 const {ext,open}=await inspectCheckout(cfg,uid,fetcher);
 if(open.length===1)return checkoutUrl(open[0],ext,cfg);
 const c=await request(cfg,'checkouts/',{fetcher,body:{products:[cfg.product],external_customer_id:ext,customer_email:email,allow_discount_codes:false,allow_trial:false,success_url:cfg.origin+'/payment/success',return_url:cfg.origin+'/#plans'}});
 return checkoutUrl(c,ext,cfg);
}
export function verifyPolarEvent(raw,headers,secret,now=Date.now()){
 const id=headers.get('webhook-id')||'',ts=headers.get('webhook-timestamp')||'',sig=headers.get('webhook-signature')||'';
 if(typeof secret!=='string'||!/^whsec_[A-Za-z0-9+/=_-]+$/.test(secret)||!id||id.length>200||!/^\d{10}$/.test(ts)||Math.abs(now/1000-Number(ts))>300||sig.length>2000||headers.get('webhook-api-version')!==POLAR_VERSION)throw fail('Invalid webhook signature.',403);
 // New Polar secrets use the Standard Webhooks base64 key (September 2026 onward).
 const key=Buffer.from(secret.slice(6),'base64');if(key.length<16)throw fail('Invalid webhook configuration.');
 const expected=createHmac('sha256',key).update(id+'.'+ts+'.').update(raw).digest();
 const good=sig.split(/\s+/).some(v=>{if(!/^v1,[A-Za-z0-9+/=]+$/.test(v))return false;const b=Buffer.from(v.slice(3),'base64');return b.length===expected.length&&timingSafeEqual(b,expected)});
 if(!good)throw fail('Invalid webhook signature.',403);
 let event;try{event=JSON.parse(raw.toString('utf8'))}catch{throw fail('Invalid webhook payload.',400)}
 if(!event||event.api_version!==POLAR_VERSION||typeof event.type!=='string'||!event.data||typeof event.data!=='object')throw fail('Invalid webhook payload.',400);
 return {id,type:event.type};
}
