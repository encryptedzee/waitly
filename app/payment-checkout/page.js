import {neon} from '@neondatabase/serverless';
import {requireCreatorSession} from '../../lib/creator-auth.mjs';
import {validAttemptId,paddleId} from '../../lib/payment-test-policy.mjs';
import {checkoutReleased,livePaymentConfig,emailProof} from '../../lib/live-payment-policy.mjs';
import LiveCheckout from './live-checkout.js';
export const runtime='nodejs';export const dynamic='force-dynamic';export const metadata={title:'Waitly — Subscription checkout',robots:{index:false,follow:false}};
function Unavailable(){return <main className="workspace"><section className="panel ops-panel"><h1>Checkout unavailable</h1><p>Open an eligible checkout from your signed-in Plans workspace. Paid checkout is not currently released.</p><a className="button secondary" href="/#plans">Return to plans</a></section></main>}
export default async function CheckoutPage({searchParams}){
 const cfg=livePaymentConfig();if(!checkoutReleased()||!cfg)return <Unavailable/>;
 try{
  const q=await searchParams;const {uid,email}=await requireCreatorSession();const sql=neon(process.env.DATABASE_URL);
  // Paddle default checkout links may use _ptxn. Accept only the exact
  // server-stored transaction belonging to this signed-in owner.
  const attempt=validAttemptId(q?.attempt)&&Object.keys(q).length===1?q.attempt:null;
  const txn=paddleId(q?._ptxn,'txn')&&Object.keys(q).length===1?q._ptxn:null;
  if(!attempt&&!txn)return <Unavailable/>;
  const [r]=await sql`SELECT id,plan,transaction_id,email_proof FROM waitly_live_checkout_attempts WHERE owner_uid=${uid} AND status='ready' AND (id=${attempt}::uuid OR transaction_id=${txn}) AND waitly_live_checkout_allowed()`;
  if(!r||!paddleId(r.transaction_id,'txn')||r.email_proof!==emailProof(uid,email))return <Unavailable/>;
  return <LiveCheckout token={cfg.token} transactionId={r.transaction_id} plan={r.plan}/>;
 }catch{return <Unavailable/>}
}
