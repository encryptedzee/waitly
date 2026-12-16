'use client';
import {useEffect,useRef,useState} from 'react';

async function call(body,signal){
 const response=await fetch('/api/link-messages',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Conversation is unavailable.');
 return result;
}

function Thread({id,managed,token,thread}){
 const [record,setRecord]=useState(null),[text,setText]=useState(''),[issue,setIssue]=useState(''),[sent,setSent]=useState(false);
 const [loading,setLoading]=useState(true),[sending,setSending]=useState(false);
 const operation=useRef(null),locked=useRef(false),sendVersion=useRef(0);
 useEffect(()=>{
  const controller=new AbortController();
  let pending=false;
  async function refresh(){
   if(pending||locked.current||document.hidden)return;
   pending=true;
   const version=sendVersion.current;
   try{
    const next=await call({action:'list',id,managed,token,thread},controller.signal);
    if(version===sendVersion.current&&!locked.current&&!controller.signal.aborted)setRecord(next);
   }catch(error){
    if(!controller.signal.aborted)setIssue(error.message);
   }finally{
    pending=false;
    if(!controller.signal.aborted)setLoading(false);
   }
  }
  refresh();
  const timer=window.setInterval(refresh,5000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{
   controller.abort();
   window.clearInterval(timer);
   document.removeEventListener('visibilitychange',refresh);
  };
 },[id,managed,token,thread]);

 async function reload(){
  setLoading(true);
  try{setRecord(await call({action:'list',id,managed,token,thread}))}
  catch(error){setIssue(error.message)}
  finally{setLoading(false)}
 }

 async function send(event){
  event.preventDefault();
  if(locked.current||!text.trim()||!record?.canSend)return;
  locked.current=true;
  sendVersion.current+=1;
  setSending(true);
  setIssue('');
  setSent(false);
  operation.current||=crypto.randomUUID();
  try{
   await call({action:'send',id,managed,token,thread,text,operationId:operation.current});
   setText('');
   operation.current=null;
   setSent(true);
   await reload();
  }catch(error){setIssue(error.message)}
  finally{locked.current=false;setSending(false)}
 }

 return <>
  <div className="buttons"><button type="button" className="button secondary small" disabled={loading||sending} onClick={()=>{setIssue('');reload()}}>Refresh messages</button></div>
  {loading&&<p className="fine" role="status">Loading messages…</p>}
  {issue&&<p className="error" role="alert">{issue}</p>}
  {sent&&<p className="fine" role="status">Message sent.</p>}
  {record&&(record.messages.length>0?<ol className="ft-message-list" aria-label="Conversation history">
   {record.messages.map(message=><li key={message.id}>
    <div className="split"><strong>{message.actor==='creator'?'Creator':'Recipient'}</strong><time className="fine" dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time></div>
    <p className="survey-option-text">{message.body}</p>
   </li>)}
  </ol>:<p className="fine">No messages yet.</p>)}
  {record?.canSend&&<form onSubmit={send}>
   <label>Message<textarea required rows={3} maxLength={2000} value={text} disabled={sending} onChange={event=>{operation.current=null;setSent(false);setText(event.target.value)}}/></label>
   <button type="submit" className="button small" disabled={sending||!text.trim()}>{sending?'Sending…':'Send message'}</button>
  </form>}
  {record&& !record.canSend&&<p className="fine">This conversation is closed to new messages.</p>}
 </>;
}

export default function LinkConversation({id,managed,token,conversation}){
 const threads=conversation.threads;
 const [selection,setSelection]=useState(threads?.[0]?.id||null);
 const thread=threads?.find(item=>item.id===selection)?.id||threads?.[0]?.id||null;
 return <section className="panel" id="ft-link-messages" tabIndex={-1} aria-label="Messages">
  <h2>Messages</h2>
  <p className="fine">Messages are visible to the creator and anyone who has this recipient link.</p>
  {threads&&<label>Recipient<select aria-label="Recipient" value={thread} onChange={event=>setSelection(event.target.value)}>
   {threads.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>}
  <Thread key={thread||id} id={id} managed={managed} token={token} thread={thread}/>
 </section>;
}
