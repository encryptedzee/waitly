import {neon} from '@neondatabase/serverless';
import {requireCreatorSession} from '../../lib/creator-auth.mjs';
import {paymentTestReleased,paddleId,validAttemptId} from '../../lib/payment-test-policy.mjs';
import {paddleTestConfig} from '../../lib/paddle-test-server.mjs';
import SandboxCheckout from './sandbox-checkout.js';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const metadata={title:'Waitly — Sandbox checkout',robots:{index:false,follow:false}};
function Unavailable(){return <main className="workspace"><section className="panel ops-panel"><h1>Sandbox checkout unavailable</h1><p>Sign in with your verified account and open a pending test attempt from Plans. No real payments are enabled.</p><a href="/#plans" className="button secondary">Return to Waitly</a></section></main>}
export default async function PaymentTestPage({searchParams}){
 const cfg=paddleTestConfig();if(!paymentTestReleased||!cfg)return <Unavailable/>;
 try{
  const q=await searchParams;if(!validAttemptId(q?.attempt)||Object.keys(q).join(',')!=='attempt')return <Unavailable/>;
  const {uid}=await requireCreatorSession(),sql=neon(process.env.DATABASE_URL);
  const [r]=await sql`SELECT a.transaction_id,a.plan,a.amount_minor FROM waitly_payment_test_attempts a WHERE owner_uid=${uid} AND id=${q.attempt}::uuid AND status='ready' AND waitly_payment_test_enabled()`;
  if(!r||!paddleId(r.transaction_id,'txn'))return <Unavailable/>;
  return <SandboxCheckout token={cfg.token} transactionId={r.transaction_id} plan={r.plan} amount={r.amount_minor}/>;
 }catch{return <Unavailable/>}
}
