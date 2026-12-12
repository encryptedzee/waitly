'use client';
import {useEffect,useState,useRef} from 'react';
import {validGaItem} from '../lib/ga-policy.mjs';
import {nativeMappingLimit} from '../lib/native-intelligence.mjs';
async function post(body,signal){const r=await fetch('/api/connect/mappings',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});const x=await r.json();if(!r.ok)throw Error(x.error||'Product intelligence unavailable');return x}
const count=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString():'Unavailable';
export default function NativeProductIntelligence(){
 const [data,setData]=useState(null),[product,setProduct]=useState(''),[item,setItem]=useState(''),[checked,setChecked]=useState(false),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState(null);const alive=useRef(false),lock=useRef(false);
 async function load(signal){const r=await post({action:'list'},signal);if(alive.current&&!signal?.aborted)setData(r)}
 useEffect(()=>{alive.current=true;const c=new AbortController();load(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>{alive.current=false;c.abort()}},[]);
 async function act(action,extra={}){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');setConfirm(null);setResult(null);
  try{
   if(action==='refresh'){await load();return}
   const r=await post({action,...extra});if(!alive.current)return;
   if(action==='report'){setResult(r);return}
   if(action==='create'){setProduct('');setItem('');setChecked(false)}
   await load();if(alive.current)setNotice(action==='create'?'Owner-confirmed mapping saved.':'Mapping removed.');
  }catch(e){if(alive.current)setError(e.message)}finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const ctx=data?.context,active=ctx?.catalog.filter(p=>p.status==='ACTIVE')||[],r=result?.report,s=result?.summary;
 return <section className="panel ops-panel"><div className="split"><div><span className="overline">WAITLY INTELLIGENCE · CONNECTED PRODUCTS</span><h3>Store and Analytics performance</h3></div><span className="composer-tag">{data?.mappings.length??0} / {nativeMappingLimit} mappings</span></div>
 <p>Link an active Shopify product to the exact item ID used by your GA4 ecommerce instrumentation. This is an owner-confirmed association, not an automatic match.</p>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 <div className="buttons"><button type="button" className="button secondary small" disabled={busy} onClick={()=>act('refresh')}>Refresh mappings</button><a href="#operations/connections" className="button secondary small">Manage connections</a></div>
 {!data?<p className="fine">Mappings are loading or unavailable.</p>:!data.canMap?<p className="notice">Native intelligence is not enabled for this account.</p>:!ctx?<p className="notice">Connect both sources and refresh the Shopify catalog within the last seven days to create or report on a mapping.</p>:<><p className="fine">{ctx.shop} · {ctx.propertyName} · Catalog refreshed {ctx.catalogReadAt?.slice(0,10)} UTC. {ctx.hasMore?'Catalog is limited to the retrieved page.':''}</p>
 <form onSubmit={e=>{e.preventDefault();act('create',{productId:product,itemId:item.trim(),confirmed:checked})}}><div className="ops-form-grid"><label>Active Shopify product<select required value={product} disabled={busy} onChange={e=>{setProduct(e.target.value);setChecked(false);setResult(null)}}><option value="">Select product</option>{active.map(p=><option key={p.id} value={p.id}>{p.title} · {p.id}</option>)}</select></label><label>Exact GA4 item ID<input required maxLength={100} value={item} onChange={e=>{setItem(e.target.value);setChecked(false);setResult(null)}} placeholder="Tracked item ID"/></label></div><label className="ops-check"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> I confirmed this item ID corresponds to this product in my tracking setup.</label><button className="button small" disabled={busy||!product||!validGaItem(item.trim())||!checked||data.mappings.length>=nativeMappingLimit}>Save mapping</button></form></>}
 {data?.mappings.length===0&&<p className="fine">No product mappings yet.</p>}
 {data?.mappings.map(m=><article className="ops-record" key={m.id}><div><strong>{active.find(p=>p.id===m.productId)?.title||m.productId}</strong><small>{m.shop} · GA item {m.itemId}</small><p className="fine">{m.available?'Owner-confirmed; reporting available':'Unavailable; refresh catalog or remove and confirm again after reconnecting.'}</p></div><div className="buttons">{m.available&&data.canMap&&<button className="button small" disabled={busy} onClick={()=>act('report',{id:m.id})}>Analyze reported activity</button>}<button className="button secondary small" disabled={busy} onClick={()=>{setConfirm(m.id);setResult(null)}}>Remove</button></div></article>)}
 {confirm&&<div className="ops-confirm" role="alertdialog" aria-label="Remove mapping"><p>Remove this product-to-item association? Neither external source will be changed.</p><button type="button" className="button secondary small" onClick={()=>setConfirm(null)}>Keep mapping</button><button type="button" className="button small" disabled={busy} onClick={()=>act('remove',{id:confirm})}>Confirm remove</button></div>}
 {r&&s&&<section className="ops-report"><h3>{result.mapping.productTitle}</h3><p className="fine">GA item {r.itemId} · {r.startDate} – {r.endDate} · {r.timeZone}</p><p className="notice">Tracking coverage unverified. No automatic inactivity or conversion conclusion. No recurring responsibility activated.</p><div className="hub-metrics">{[['Latest 7-day reported viewed units',s.recent?.unitsViewed],['Latest 7-day reported purchased units',s.recent?.unitsPurchased],['Returned dates',s.reportedDays],['Missing dates',s.missingDays]].map(([label,n])=><div className="hub-metric" key={label}><span>{label}</span><strong>{count(n)}</strong></div>)}</div>{s.findings.map(x=><article className="ops-record" key={x.kind}><div><strong>{x.title}</strong><p>{x.detail}</p><p className="fine">{x.recommendation}</p></div></article>)}<details><summary>Daily reported quantities</summary>{r.days.map(d=><div className="ops-record" key={d.date}><div>{d.date}<small>{d.status}</small></div><span>{count(d.unitsViewed)} viewed</span><span>{count(d.unitsPurchased)} purchased</span></div>)}</details></section>}
 </section>
}
