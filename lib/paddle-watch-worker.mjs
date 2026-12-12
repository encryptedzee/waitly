import {randomUUID} from 'node:crypto';
import {discoverTransactions,verifyLiveBinding} from './live-payment-policy.mjs';
import {readPaddleEvidence} from './paddle-reconcile.mjs';
export async function runPaddleWatch(sql,cfg,{lease=randomUUID(),discover=discoverTransactions,bind=verifyLiveBinding,inspect=readPaddleEvidence}={}){
 const [r]=await sql`SELECT waitly_paddle_watch_claim(${lease}::uuid) AS job`;
 const j=r?.job;if(j?.status!=='claimed')return {status:j?.status??'unavailable'};
 let result={kind:'failed'};
 try{
  if(j.kind==='bind'){
   const [a]=await sql`SELECT id,owner_uid,plan,price_id,email_proof,transaction_id,status FROM waitly_live_checkout_attempts WHERE id=${j.attemptId}::uuid`;
   if(a?.status==='bound')result={kind:'bound'};
   else if(a?.status==='cancelled')result={kind:'cancelled'};
   else if(a?.status==='ready')result=await bind(cfg,a);
  }else{
   const [b]=await sql`SELECT subscription_id,customer_id,initial_transaction_id,price_id,plan FROM waitly_paddle_bindings WHERE subscription_id=${j.subscriptionId}`;
   if(b&&j.kind==='discover')result=await discover(cfg,b);
   else if(b&&j.kind==='inspect')result=await inspect({binding:b,transactionId:j.transactionId,apiKey:cfg.readKey});
  }
 }catch{result={kind:'failed'}}
 const [done]=await sql`SELECT waitly_paddle_watch_finish(${j.key},${lease}::uuid,${JSON.stringify(result)}::jsonb) AS status`;
 return {status:done?.status??'unavailable'};
}
