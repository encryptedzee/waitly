'use client';
import {useEffect,useState,useRef} from 'react';
async function post(body,signal){const r=await fetch('/api/live-payment',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});const x=await r.json();if(!r.ok)throw Error(x.error||'Payment service unavailable');return x}
export default function LivePaymentPanel(){
 const [data,setData]=useState(null),[plan,setPlan]=useState('pro'),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');const alive=useRef(false),lock=useRef(false);
 async function refresh(signal){const r=await post({action:'list'},signal);if(alive.current&&!signal?.aborted)setData(r)}
 useEffect(()=>{alive.current=true;const c=new AbortController();refresh(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>{alive.current=false;c.abort()}},[]);
 async function act(action){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');setError('');
  try{
   if(action==='start'){const r=await post({action,plan,confirmed});if(alive.current)location.assign('/payment-checkout?attempt='+encodeURIComponent(r.id));return}
   if(action==='verify'){const r=await post({action,id:data.attempt.id});if(alive.current)setNotice(r.state==='bound'?'Subscription identified. Paid access requires independently verified settlement.':r.state==='cancelled'?'Checkout canceled at provider.':'Payment is not yet confirmed.')}
   if(action==='portal'){const r=await post({action});const u=new URL(r.url);if(u.origin!=='https://customer-portal.paddle.com'||u.username||u.password)throw Error('Invalid portal destination');if(alive.current)location.assign(u.href);return}
   await refresh();
  }catch(e){if(alive.current)setError(e.message)}finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const a=data?.attempt;
 return <section className="panel ops-panel"><div className="split"><h3>Subscription management</h3><span className="composer-tag">{data?.available?'Verified checkout':'Checkout locked'}</span></div><p className="fine">Paid access is based only on confirmed subscription receipts. Payment confirmation alone does not grant access.</p>{error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 {data?.available&&!a&&<form onSubmit={e=>{e.preventDefault();act('start')}}><label>Plan<select value={plan} onChange={e=>{setPlan(e.target.value);setConfirmed(false)}}><option value="pro">Pro · $9/month</option><option value="business">Business · $29/month</option></select></label><label className="ops-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I understand this is a recurring subscription before tax and activation requires settlement verification.</label><button className="button small" disabled={busy||!confirmed}>Prepare checkout</button></form>}
 {a&&<><p><strong>{a.plan==='pro'?'Pro':'Business'}</strong> · {a.status}</p>{a.status==='ready'&&<div className="buttons">{data.available&&<a className="button small" href={'/payment-checkout?attempt='+encodeURIComponent(a.id)}>Open checkout</a>}<button type="button" className="button secondary small" disabled={busy} onClick={()=>act('verify')}>Verify subscription</button></div>}{['creating','review_required'].includes(a.status)&&<p className="fine">Checkout requires operator review before another attempt.</p>}{data.review&&<p className="fine">Last payment review: {data.review.status.replaceAll('_',' ')}. See verified payment history for actual access.</p>}</>}
 {data?.portal&&<button className="button secondary" type="button" disabled={busy} onClick={()=>act('portal')}>Manage subscription with Paddle</button>}
 <button type="button" className="button secondary small" disabled={busy} onClick={()=>act('refresh')}>Refresh status</button></section>
}
