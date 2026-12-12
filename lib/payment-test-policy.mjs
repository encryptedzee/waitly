import {billingPricesMinor} from './billing-policy.mjs';
export const paymentTestReleased=false;
export const validAttemptId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export const paddleId=(v,prefix)=>typeof v==='string'&&new RegExp('^'+prefix+'_[a-z0-9]{26}$').test(v);
export function paymentTestRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid payment test request');
 const k=Object.keys(b).sort().join(',');
 if(b.action==='list'&&k==='action')return b;
 if(b.action==='start'&&k==='action,confirmed,plan'&&b.confirmed===true&&Object.hasOwn(billingPricesMinor,b.plan))return b;
 if(b.action==='verify'&&k==='action,id'&&validAttemptId(b.id))return b;
 throw Error('Invalid payment test request');
}
export function sandboxPrice(raw,id,plan){
 const p=raw;
 if(!p||p.id!==id||!paddleId(id,'pri')||p.status!=='active'||p.type!=='standard'||p.billing_cycle?.interval!=='month'||p.billing_cycle?.frequency!==1||p.trial_period!==null||p.unit_price?.currency_code!=='USD'||p.unit_price?.amount!==String(billingPricesMinor[plan])||!Array.isArray(p.unit_price_overrides)||p.unit_price_overrides.length!==0||p.quantity?.minimum!==1||p.quantity?.maximum!==1||p.tax_mode!=='external')throw Error('Sandbox price does not match the approved test configuration.');
 return p.id;
}
export function sandboxTransaction(t,a,{creating=false}={}){
 if(!t||!paddleId(t.id,'txn')||(!creating&&t.id!==a.transaction_id)||t.collection_mode!=='automatic'||t.currency_code!=='USD'||t.custom_data?.waitly_test_attempt!==a.id||t.custom_data?.waitly_environment!=='sandbox'||t.discount_id!==null||!Array.isArray(t.items)||t.items.length!==1||t.items[0].price?.id!==a.price_id||t.items[0].quantity!==1||t.items[0].proration!==null)throw Error('Sandbox transaction does not match the stored attempt.');
 if(creating){if(!['draft','ready'].includes(t.status))throw Error('Unexpected new transaction state');return {id:t.id}}
 if(!['draft','ready','paid','past_due','billed','completed','canceled'].includes(t.status))throw Error('Unexpected sandbox transaction status');
 if(t.status!=='completed')return {state:t.status,subscriptionId:null};
 const d=t.details,totals=d?.totals,lines=d?.line_items;
 const minor=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,7})$/.test(v)?Number(v):NaN;
 if(!paddleId(t.subscription_id,'sub')||!paddleId(t.customer_id,'ctm')||!totals||totals.currency_code!=='USD'||totals.subtotal!==String(a.amount_minor)||totals.discount!=='0'||!Number.isSafeInteger(minor(totals.tax))||minor(totals.total)!==a.amount_minor+minor(totals.tax)||!Array.isArray(lines)||lines.length!==1||lines[0].price_id!==a.price_id||lines[0].quantity!==1||lines[0].proration!==null)throw Error('Completed sandbox transaction requires manual review.');
 return {state:'completed',subscriptionId:t.subscription_id};
}
