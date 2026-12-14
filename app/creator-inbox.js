'use client';
import {useState,useEffect,useRef} from 'react';
import {noticeText,noticeTone} from '../lib/notices.mjs';
async function request(user,body){
 const res=await fetch('/api/notices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const data=await res.json();if(!res.ok)throw new Error(data.error||'Activity updates unavailable');return data;
}
const fmt=v=>new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
export default function CreatorInbox({user}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[open,setOpen]=useState(true);
 const seq=useRef(0);
 async function load(action='list',id){
  const n=++seq.current;setBusy(true);setError('');
  try{if(action!=='list')await request(user,{action,id});const result=await request(user,{action:'list'});if(seq.current===n){setData(result);window.dispatchEvent(new CustomEvent('fultrail-inbox-count',{detail:{uid:user.uid,unread:result.unread}}))}}
  catch(e){if(seq.current===n)setError(e.message)}finally{if(seq.current===n)setBusy(false)}
 }
 useEffect(()=>{load();return()=>{seq.current++}},[user.uid]);
 return <><section className="panel inbox" aria-label="Activity updates">
  <div className="inbox-heading"><div><span className="overline">NOTIFICATIONS</span><h2>{data?data.unread+' unread':busy?'Checking updates…':'Updates unavailable'}</h2><p className="fine">New responses, submissions, milestone reviews, reported issues and deadlines, in one place.</p></div><button className="button secondary small" aria-expanded={open} onClick={()=>{setOpen(v=>!v);if(!open&&!busy)load()}}>{open?'Hide updates':'View updates'}</button></div>
  {error&&<div role="alert" className="error">{error} <button className="text-button" disabled={busy} onClick={()=>load()}>Retry</button></div>}
  {open&&<><div className="inbox-toolbar"><button className="text-button" disabled={busy} onClick={()=>load()}>↻ Refresh</button><button className="text-button" disabled={busy||!data?.unread} onClick={()=>load('read_all')}>Mark all as read</button></div>
   {busy&&!data?<p role="status" className="fine">Loading activity updates…</p>:data?.notices.length?data.notices.map(n=><div className="notice-row" key={n.id}><a href={'#manage='+n.outcome_id} className="notice-link"><span className={'notice-dot '+noticeTone(n.kind)} aria-hidden="true"/><div><strong>{noticeText(n.kind)}</strong><span>{n.title}</span><small>{fmt(n.created_at)}{!n.read_at?' · Unread':''}</small></div></a>{!n.read_at&&<button disabled={busy} className="text-button" onClick={()=>load('read',n.id)} aria-label={'Mark '+n.title+' as read'}>Mark read</button>}</div>):data&&<p className="muted">You're all caught up.</p>}
   <p className="fine">Latest 30 updates. Repeated activity of the same kind is grouped per outcome. Updates are recorded on the server; refresh to review them. Email and automatic device alerts remain disabled.</p>
  </>}
 </section><a className="text-button" href="#plans">Notification preferences →</a></>
}
