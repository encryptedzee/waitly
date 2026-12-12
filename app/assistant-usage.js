'use client';
import {useEffect,useState,useRef} from 'react';
const amount=n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?'$'+(n/1000000).toFixed(4):'Unavailable';
export default function AssistantUsage(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');const alive=useRef(false),lock=useRef(false);
 async function run(action,signal){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{
  const r=await fetch('/api/assistant',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action}),signal});const x=await r.json();if(!r.ok)throw Error(x.error||'Assistant usage unavailable');if(!alive.current||signal?.aborted)return;setData(x.usage);if(action==='reconcile')setNotice(x.state==='clear'?'No unresolved cost receipt.':x.state==='pending'?'Cost not yet confirmed. Your allowance remains reserved.':'This receipt needs administrator reconciliation. No new inference was started.');
 }catch(e){if(alive.current&&!signal?.aborted)setError(e.message)}finally{lock.current=false;if(alive.current&&!signal?.aborted)setBusy(false)}}
 useEffect(()=>{alive.current=true;run('usage');return()=>{alive.current=false}},[]);
 const a=data?.allowance;
 return <section className="panel ops-panel"><div className="split"><h3>Assistant usage and allowance</h3><button className="button secondary small" type="button" disabled={busy} onClick={()=>run('usage')}>Refresh</button></div>
 <p className="fine">Provider cost allowance, not subscription price. The application reserves estimated costs before a request; actual provider costs can differ.</p>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 {!data?<p className="fine">Usage records are unavailable or loading.</p>:<><p className="fine">{data.enabled?'Accounting release configured; access is still subject to plan and provider limits.':'Live AI spending is disabled.'}</p>{a?<div className="hub-metrics">{[['Allowance',a.capMicros],['Charged',a.chargedMicros],['Reserved',a.reservedMicros],['Remaining',a.remainingMicros]].map(([label,n])=><div className="hub-metric" key={label}><span>{label}</span><strong>{amount(n)}</strong></div>)}</div>:<p className="fine">No current verified spending period.</p>}
 {data.pending&&<><p className="notice">{data.pending==='awaiting_cost'?'A provider receipt is awaiting cost verification.':data.pending==='overrun'?'A provider charge exceeded its reservation. Further inference is blocked.':'An interrupted request needs reconciliation.'}</p>{data.pending==='awaiting_cost'&&<button type="button" disabled={busy} className="button secondary small" onClick={()=>run('reconcile')}>Check existing receipt cost</button>}</>}</>}
 </section>
}
