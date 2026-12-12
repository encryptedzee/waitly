import {createHash} from 'node:crypto';
import {billingPricesMinor} from './billing-policy.mjs';
import {paddleId} from './payment-test-policy.mjs';
import {readBoundedBody,parseJSONBytes} from './connect-security.mjs';
export const paddleReconcileReleased=false;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const minor=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,7})$/.test(x)?Number(x):NaN;
const fail=()=>{throw Error('Provider evidence does not meet the supported reconciliation policy.')};
export function canonicalDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(s)||!Number.isFinite(Date.parse(s)))fail();
 const m=s.match(/^(.{19})(?:\.(\d{1,6}))?Z$/);
 if(new Date(s).toISOString().slice(0,19)!==m[1])fail();
 return m[1]+'.'+(m[2]||'').padEnd(6,'0')+'Z';
}
function monthEnd(start){const d=new Date(start),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1);last.setUTCDate(0);d.setUTCDate(Math.min(day,last.getUTCDate()));return d.toISOString().slice(0,19)+start.slice(19)}
function period(v){const start=canonicalDate(v?.starts_at),end=canonicalDate(v?.ends_at);if(monthEnd(start)!==end)fail();return {start,end}}
function validatedBinding(b,txn){if(!b||!paddleId(b.subscription_id,'sub')||!paddleId(b.customer_id,'ctm')||!paddleId(b.price_id,'pri')||!paddleId(b.initial_transaction_id,'txn')||!paddleId(txn,'txn')||!Object.hasOwn(billingPricesMinor,b.plan))fail()}
function matches(t,b,txn){if(!t||t.id!==txn||t.subscription_id!==b.subscription_id||t.customer_id!==b.customer_id||t.custom_data?.waitly_environment==='sandbox'||t.custom_data?.waitly_test_attempt!==undefined)fail()}
export function evaluatePaddleEvidence({binding:b,transaction:t,subscription:s,adjustments,transactionId:txn}){
 validatedBinding(b,txn);matches(t,b,txn);
 if(!s||s.id!==b.subscription_id||s.customer_id!==b.customer_id||s.custom_data?.waitly_environment==='sandbox'||s.custom_data?.waitly_test_attempt!==undefined)fail();
 if(!Array.isArray(adjustments)||adjustments.length>50||new Set(adjustments.map(a=>a?.id)).size!==adjustments.length)fail();
 for(const a of adjustments)if(!a||!paddleId(a.id,'adj')||a.transaction_id!==txn||a.subscription_id!==b.subscription_id||a.customer_id!==b.customer_id||a.currency_code!=='USD'||!['approved','pending_approval','rejected','reversed'].includes(a.status))fail();
 const effective=adjustments.filter(a=>a.status!=='rejected');
 if(effective.length){
  if(effective.length===1){const a=effective[0],total=minor(t.details?.totals?.grand_total);
   if(a.status==='approved'&&['refund','chargeback'].includes(a.action)&&a.type==='full'&&Number.isSafeInteger(total)&&total>0&&a.totals?.currency_code==='USD'&&minor(a.totals?.total)===total){
    return {kind:'reverse',adjustmentId:a.id,reason:a.action,evidence:digest(['paddle-reversal-v1',txn,b.subscription_id,b.customer_id,a.id,a.action,total])};
   }
  }
  return {kind:'review_required',reason:'unresolved_adjustments'};
 }
 if(s.status==='canceled'){canonicalDate(s.canceled_at);return {kind:'stop'}}
 if(t.status!=='completed'||s.status!=='active')return {kind:'pending'};
 const gross=billingPricesMinor[b.plan];
 if(t.currency_code!=='USD'||t.collection_mode!=='automatic'||t.discount_id!==null||s.currency_code!=='USD'||s.collection_mode!=='automatic'||s.discount!==null||s.billing_cycle?.interval!=='month'||s.billing_cycle?.frequency!==1||!Array.isArray(s.items)||s.items.length!==1||s.items[0].price?.id!==b.price_id||s.items[0].quantity!==1)fail();
 if(!Array.isArray(t.items)||t.items.length!==1||t.items[0].price?.id!==b.price_id||t.items[0].quantity!==1||t.items[0].proration!==null)fail();
 const current=period(s.current_billing_period);let p;
 if(txn===b.initial_transaction_id){
  if(!['api','web'].includes(t.origin)||canonicalDate(s.first_billed_at)!==current.start||canonicalDate(s.started_at)!==current.start)fail();
  p=t.billing_period===null?current:period(t.billing_period);
 }else{if(t.origin!=='subscription_recurring')fail();p=period(t.billing_period)}
 if(p.start!==current.start||p.end!==current.end)return {kind:'review_required',reason:'period_not_current'};
 const d=t.details,z=d?.totals,y=d?.payout_totals,lines=d?.line_items,tax=minor(z?.tax),fee=minor(y?.fee),earnings=minor(y?.earnings);
 if(!z||!y||z.currency_code!=='USD'||y.currency_code!=='USD'||minor(z.subtotal)!==gross||!Number.isSafeInteger(tax)||minor(z.total)!==gross+tax||minor(z.grand_total)!==gross+tax||z.balance!=='0'||z.discount!=='0'||z.credit!=='0'||z.credit_to_balance!=='0'||minor(y.subtotal)!==gross||y.discount!=='0'||y.credit!=='0'||y.credit_to_balance!=='0'||y.balance!=='0'||minor(y.tax)!==tax||minor(y.total)!==gross+tax||minor(y.grand_total)!==gross+tax||!Number.isSafeInteger(fee)||!Number.isSafeInteger(earnings)||earnings!==gross-fee||earnings<0||!Array.isArray(lines)||lines.length!==1||lines[0].price_id!==b.price_id||lines[0].quantity!==1||lines[0].proration!==null)fail();
 return {kind:'payment',grossMinor:gross,providerNetMinor:earnings,...p,evidence:digest(['paddle-payment-v1',txn,b.subscription_id,b.customer_id,b.price_id,b.plan,p.start,p.end,gross,tax,fee,earnings])};
}
export function settlementEvidence(o,input){
 if(o.kind!=='payment'||!input||!Number.isSafeInteger(input.netMinor)||input.netMinor<0||input.netMinor>o.providerNetMinor||!Number.isSafeInteger(input.otherCostMinor)||input.otherCostMinor<0||input.otherCostMinor>o.grossMinor||typeof input.settlementDigest!=='string'||!/^[a-f0-9]{64}$/.test(input.settlementDigest))throw Error('Independent reviewed settlement evidence is required.');
 return {netMinor:input.netMinor,otherCostMinor:input.otherCostMinor,settlementDigest:input.settlementDigest};
}
export async function readPaddleEvidence({binding,transactionId,apiKey,fetcher=fetch}){
 validatedBinding(binding,transactionId);
 if(typeof apiKey!=='string'||!apiKey.startsWith('pdl_live_apikey_')||apiKey.length<30||apiKey.length>256)throw Error('Live read-only reconciliation credential required.');
 async function get(path){const r=await fetcher('https://api.paddle.com'+path,{method:'GET',headers:{Authorization:'Bearer '+apiKey,'Paddle-Version':'1'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Provider evidence unavailable.');return parseJSONBytes(await readBoundedBody(r,512000))}
 const t=await get('/transactions/'+transactionId),s=await get('/subscriptions/'+binding.subscription_id),a=await get('/adjustments?transaction_id='+transactionId+'&per_page=50');
 if(a.meta?.pagination?.has_more!==false)throw Error('Complete adjustment evidence unavailable.');
 return evaluatePaddleEvidence({binding,transactionId,transaction:t.data,subscription:s.data,adjustments:a.data});
}
