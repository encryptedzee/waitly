'use client';
import {useRef,useState} from 'react';

const activeStatuses = new Set(['pending','in_progress']);
const formatTime = value => new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});

function localDeadline(value){
 const date=new Date(value);
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

export default function LiveContentEditor({outcome,history,deadlineEditable,onSave,busy}){
 const [draft,setDraft]=useState(null);
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const locked=useRef(false);
 const active=activeStatuses.has(outcome.status);
 const version=outcome.content_version||outcome.updated_at;
 const changed=draft&&draft.version!==version;
 const [deadlineError,setDeadlineError]=useState('');

 if(!active&&!history?.length)return null;

 function open(){
  setMessage('');
  setDeadlineError('');
  setDraft({title:outcome.title,description:outcome.description||'',deadline:localDeadline(outcome.deadline),version});
 }

 async function submit(event){
  event.preventDefault();
  if(locked.current||busy||changed||!active)return;
  setDeadlineError('');
  const fields={title:draft.title,description:draft.description,updatedAt:draft.version};
  if(deadlineEditable&&draft.deadline!==localDeadline(outcome.deadline)){
   const time=new Date(draft.deadline);
   if(!Number.isFinite(time.getTime())||time.getTime()<=Date.now()){
    setDeadlineError('Choose a future deadline.');
    return;
   }
   fields.deadline=time.toISOString();
  }
  locked.current=true;
  setSaving(true);
  try{
   if(await onSave(fields)){
    setDraft(null);
    setMessage('Link content saved.');
   }
  }finally{
   locked.current=false;
   setSaving(false);
  }
 }

 return <section className="panel" aria-label="Live content">
  <div className="split">
   <div><h2>Live content</h2><p className="fine">Update the title, description{deadlineEditable?', or deadline':''} on the existing link.</p></div>
   {active&&!draft&&<button type="button" className="button secondary small" disabled={busy} onClick={open}>Edit content</button>}
  </div>
  {message&&<p className="fine" role="status">{message}</p>}
  {draft&&<form onSubmit={submit}>
   <fieldset disabled={saving||busy}>
    <label>Title<input required maxLength={120} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    <label>Description<textarea rows={4} maxLength={2000} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
    {deadlineEditable&&<><label>Deadline (local time)<input type="datetime-local" required value={draft.deadline} onChange={event=>{setDeadlineError('');setDraft({...draft,deadline:event.target.value})}}/></label><p className="fine">A new deadline can reopen a collection that closed when its previous deadline passed. Existing responses stay on the link.</p></>}
    {deadlineError&&<p className="error" role="alert">{deadlineError}</p>}
    {changed&&<p className="fine" role="status">The link changed while this editor was open. Cancel and reopen the editor to work from the current version.</p>}
    <div className="buttons">
     <button type="submit" className="button small" disabled={changed||!active}>{saving?'Saving…':'Publish changes'}</button>
     <button type="button" className="button secondary small" onClick={()=>setDraft(null)}>Cancel</button>
    </div>
   </fieldset>
  </form>}
  {history&&<details>
   <summary>Version history</summary>
   {!history.length?<p className="fine">New edits appear here after they are published.</p>:<>
    <p className="fine">Showing up to 10 recent edits. Only you can view this history.</p>
    <ul>{history.map(edit=><li key={edit.id}>
     <details>
      <summary><time dateTime={edit.created_at}>{formatTime(edit.created_at)}</time> · {edit.title}</summary>
      <dl>
       <dt>Previous title</dt><dd>{edit.previous_title}</dd>
       <dt>Previous description</dt><dd className="description">{edit.previous_description||'No description'}</dd>
       <dt>Published title</dt><dd>{edit.title}</dd>
       <dt>Published description</dt><dd className="description">{edit.description||'No description'}</dd>
       {edit.previous_deadline&&edit.deadline&&edit.previous_deadline!==edit.deadline&&<>
        <dt>Previous deadline</dt><dd>{formatTime(edit.previous_deadline)}</dd>
        <dt>Published deadline</dt><dd>{formatTime(edit.deadline)}</dd>
       </>}
      </dl>
     </details>
    </li>)}</ul>
   </>}
  </details>}
 </section>;
}
