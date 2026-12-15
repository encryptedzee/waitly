'use client';
import {useRef,useState} from 'react';
import {reminderHours} from '../lib/link-reminders.mjs';

export default function LinkReminders({outcome,settings,onSave}){
 const [draft,setDraft]=useState(null),[pending,setPending]=useState(false),[message,setMessage]=useState('');
 const locked=useRef(false);
 const canEdit=['pending','in_progress'].includes(outcome.status);
 const version=outcome.content_version||outcome.updated_at;
 const changed=draft&&draft.version!==version;
 const shown=draft||settings;
 function patch(fields){
  setMessage('');
  setDraft({...shown,...fields,version:draft?.version||version});
 }
 async function submit(event){
  event.preventDefault();
  if(locked.current||!canEdit||!draft||changed)return;
  locked.current=true;
  setPending(true);
  try{
   if(await onSave({enabled:draft.enabled,hours:draft.hours,updatedAt:draft.version})){
    setDraft(null);
    setMessage('Reminder settings saved.');
   }
  }finally{locked.current=false;setPending(false)}
 }
 return <section className="panel" aria-label="Deadline reminders">
  <h2>Deadline reminders</h2>
  <p className="fine">Fultrail records an inbox update before the deadline and if the link becomes overdue. Device delivery uses your existing notification settings.</p>
  {message&&<p className="fine" role="status">{message}</p>}
  {changed&&<p className="fine" role="status">The link changed. Discard the draft to work from the current settings.</p>}
  <form onSubmit={submit}>
   <fieldset disabled={!canEdit||pending}>
    <label className="relay-check"><input type="checkbox" checked={shown.enabled} onChange={event=>patch({enabled:event.target.checked})}/> Enable reminders for this link</label>
    <label>Notify before the deadline<select value={shown.hours} aria-label="Notify before the deadline" disabled={!shown.enabled} onChange={event=>patch({hours:Number(event.target.value)})}>
     {reminderHours.map(hours=><option key={hours} value={hours}>{hours} {hours===1?'hour':'hours'} before</option>)}
    </select></label>
    <div className="buttons">
     <button type="submit" className="button small" disabled={!draft||changed}>Save reminder settings</button>
     {draft&&<button type="button" className="button secondary small" onClick={()=>setDraft(null)}>Discard changes</button>}
    </div>
   </fieldset>
  </form>
 </section>;
}
