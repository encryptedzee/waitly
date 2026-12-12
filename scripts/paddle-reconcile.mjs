// Approved privileged billing-operator environment only. No provider writes.
import {neon} from '@neondatabase/serverless';
import {paddleId} from '../lib/payment-test-policy.mjs';
import {paddleReconcileReleased,readPaddleEvidence,settlementEvidence} from '../lib/paddle-reconcile.mjs';
function args(v){
 const m={};for(let i=0;i<v.length;i++){const k=v[i];if(!['--subscription','--transaction','--net-minor','--other-cost-minor','--settlement-digest','--apply'].includes(k)||Object.hasOwn(m,k))throw Error('Invalid arguments.');if(k==='--apply')m[k]=true;else{const x=v[++i];if(!x||x.startsWith('--'))throw Error('Missing argument.');m[k]=x}}
 if(!paddleId(m['--subscription'],'sub')||!paddleId(m['--transaction'],'txn'))throw Error('Stored subscription and transaction required.');return m;
}
try{
 const a=args(process.argv.slice(2)),apply=a['--apply']===true;
 if(apply&&!paddleReconcileReleased)throw Error('Live reconciliation writes are not released.');
 if(process.env.WAITLY_PADDLE_RECONCILE_INSPECT!=='true'||!process.env.WAITLY_BILLING_OPERATOR_DATABASE_URL)throw Error('Approved operator inspection environment required.');
 const sql=neon(process.env.WAITLY_BILLING_OPERATOR_DATABASE_URL);
 const [b]=await sql`SELECT subscription_id,customer_id,initial_transaction_id,price_id,plan FROM waitly_paddle_bindings WHERE subscription_id=${a['--subscription']}`;
 if(!b)throw Error('Trusted live checkout binding required.');
 const txn=a['--transaction'];
 const [sandbox]=await sql`SELECT EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE transaction_id=${txn} OR subscription_id=${b.subscription_id} OR price_id=${b.price_id}) AS found`;
 if(sandbox?.found!==false)throw Error('Sandbox isolation check failed.');
 const o=await readPaddleEvidence({binding:b,transactionId:txn,apiKey:process.env.WAITLY_PADDLE_LIVE_API_KEY});
 if(!apply){console.log(JSON.stringify({mode:'inspect',kind:o.kind,reason:o.reason??null,grossMinor:o.grossMinor??null,providerNetMinor:o.providerNetMinor??null,start:o.start??null,end:o.end??null}));}
 else{
  let row;
  if(o.kind==='payment'){
   const integer=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,7})$/.test(v)?Number(v):NaN;
   const z=settlementEvidence(o,{netMinor:integer(a['--net-minor']),otherCostMinor:integer(a['--other-cost-minor']),settlementDigest:a['--settlement-digest']});
   [row]=await sql`SELECT waitly_paddle_import(${b.subscription_id},${txn},${b.customer_id},${b.price_id},${o.grossMinor}::integer,${o.providerNetMinor}::integer,${z.netMinor}::integer,${z.otherCostMinor}::integer,${o.start}::timestamptz,${o.end}::timestamptz,${z.settlementDigest},${o.evidence}) AS result`;
  }else if(o.kind==='reverse'){[row]=await sql`SELECT waitly_paddle_reverse(${b.subscription_id},${txn},${b.customer_id},${o.adjustmentId},${o.reason},${o.evidence}) AS result`;}
  else if(o.kind==='stop'){[row]=await sql`SELECT waitly_paddle_stop(${b.subscription_id},${txn},${b.customer_id}) AS result`;}
  else{row={result:o.kind}}
  console.log(JSON.stringify({mode:'apply',result:row?.result??'unavailable'}));
  if(!['activated','queued','duplicate','reversed','blocked_before_import','renewal_stopped','already_reversed'].includes(row?.result))process.exitCode=1;
 }
}catch{console.error('Reconciliation unavailable or evidence requires operator review. No automatic retry.');process.exitCode=1}
