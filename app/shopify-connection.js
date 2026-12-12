'use client';
import {useEffect,useState,useRef} from 'react';
import {validShopDomain,shopifyProductLimit} from '../lib/shopify-policy.mjs';
async function post(body,signal){
 const r=await fetch('/api/connect/shopify',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
 const x=await r.json();if(!r.ok)throw Error(x.error||'Shopify unavailable');return x;
}
export default function ShopifyConnection(){
 const [data,setData]=useState(null),[shop,setShop]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState('');const alive=useRef(false),lock=useRef(false);
 async function load(signal){const r=await post({action:'list'},signal);if(alive.current&&!signal?.aborted)setData(r)}
 useEffect(()=>{alive.current=true;const c=new AbortController();load(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message)});const u=new URL(location.href),result=u.searchParams.get('shopify');if(result){setNotice(result==='connected'?'Store authorization recorded. Refresh the catalog to retrieve products.':'Store authorization was not completed. Review the connection and try again.');u.searchParams.delete('shopify');history.replaceState(null,'',u.pathname+u.search+u.hash)}return()=>{alive.current=false;c.abort()}},[]);
 async function act(action){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');setConfirm(false);
  try{
   if(action==='start'){const domain=(data?.store?.shop||shop).trim().toLowerCase();if(!validShopDomain(domain))throw Error('Enter the exact myshopify.com domain.');const r=await post({action,shop:domain});const u=new URL(r.authorizationUrl);if(u.origin!=='https://'+domain||u.pathname!=='/admin/oauth/authorize')throw Error('Invalid authorization destination.');if(alive.current)location.assign(u.href);return}
   if(action==='refresh'){await load();return}
   await post({action});if(!alive.current)return;await load();setNotice(action==='disconnect'?'Local authorization and cached catalog removed. Uninstall Waitly in Shopify to revoke the provider grant.':'Catalog refreshed.');
  }catch(e){if(alive.current)setError(e.message)}finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const s=data?.store;
 return <section className="panel ops-panel"><div className="split"><div><span className="overline">NATIVE STORE CONNECTOR</span><h3>Shopify</h3></div><span className="composer-tag">{s?.status||'Not connected'}</span></div>
 <p>Authorize a store to retrieve a read-only product catalog. No orders, customer records or product modifications.</p>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 {!data?<p className="fine">Store records are loading or unavailable.</p>:!data.canConnect?<p className="notice">Native Shopify access is not enabled for this account. Setup and provider approval are required.</p>:s?.status!=='active'&&<form onSubmit={e=>{e.preventDefault();act('start')}}><label>Shopify store domain<input required placeholder="your-store.myshopify.com" value={s?.shop||shop} readOnly={!!s?.shop} onChange={e=>setShop(e.target.value)} maxLength={80}/></label><button className="button small" disabled={busy}>Authorize read-only catalog</button></form>}
 <div className="buttons"><button type="button" className="button secondary small" disabled={busy} onClick={()=>act('refresh')}>Refresh connection</button>{s?.status==='active'&&data?.canConnect&&<button type="button" className="button small" disabled={busy} onClick={()=>act('sync')}>Refresh product catalog</button>}{s&&s.status!=='revoked'&&<button type="button" className="button secondary small" disabled={busy} onClick={()=>setConfirm(true)}>Disconnect</button>}</div>
 {confirm&&<div className="ops-confirm" role="alertdialog" aria-label="Disconnect Shopify"><p>Remove stored tokens and the cached product catalog from Waitly? To revoke the Shopify grant itself, also uninstall the app in Shopify.</p><button className="button secondary small" onClick={()=>setConfirm(false)}>Keep connection</button><button className="button small" disabled={busy} onClick={()=>act('disconnect')}>Confirm disconnect</button></div>}
 {s?.last_read_at&&<><h4>Catalog · {s.catalog.length} returned products</h4><p className="fine">Last refreshed {s.last_read_at.slice(0,10)} UTC. {s.has_more?'First '+shopifyProductLimit+' products only; additional products were not retrieved.':'No additional page was reported at refresh.'} Product activity metrics are unavailable; a missing metric is not zero.</p>{s.catalog.map(p=><article className="ops-record" key={p.id}><div><strong>{p.title}</strong><small>{p.id}</small></div><span className="composer-tag">{p.status}</span></article>)}</>}
 <p className="fine">This catalog is separate from complete daily views and purchase observations. It does not activate Autopilot, conversion reports or sales monitoring.</p>
 </section>
}
