'use client';
import {billingHistoryRecord} from '../lib/billing-policy.mjs';
const formatDay=v=>new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v));
export default function BillingHistory({access,accessUnverified}){
 let rows=null;if(!accessUnverified)try{rows=billingHistoryRecord(access?.billingHistory)}catch{}
 return <section className="panel ops-panel"><div className="split"><h3>Subscription & payment history</h3><span className="composer-tag">Checkout not available</span></div><p className="fine">Verified paid periods only. No card details are collected by Fultrail. Dates shown in UTC.</p>
 {rows===null?<p className="fine">Billing history is not yet available for this account.</p>:rows.length===0?<div className="ops-empty"><h4>No verified payments yet</h4><p>Your Free workspace remains available. Paid checkout has not launched.</p></div>:rows.map((r,i)=><article className="ops-record" key={r.startsAt+':'+i}><div><strong>{r.plan==='plus'?'Plus':r.plan==='pro'?'Legacy Pro':'Legacy Business'} · {new Intl.NumberFormat('en',{style:'currency',currency:r.currency}).format(r.amountMinor/100)}</strong><p className="fine">{formatDay(r.startsAt)} – {formatDay(r.endsAt)}</p>{r.renewalStopped&&<p className="fine">Renewal stop recorded. Any verified paid period remains valid unless reversed.</p>}</div><span className="composer-tag">{r.status}</span></article>)}
 {rows&&rows.length>0&&<p className="fine">Latest 24 receipts. Manage payment or cancellation through the future authorized provider; this view does not initiate charges or refunds.</p>}</section>
}
