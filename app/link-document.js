'use client';
import {useRef,useState} from 'react';
import {fileOptions} from '../lib/file-policy.mjs';

async function call(body){
 const upload=body instanceof FormData;
 const response=await fetch('/api/link-documents',{
  method:'POST',cache:'no-store',headers:upload?undefined:{'Content-Type':'application/json'},
  body:upload?body:JSON.stringify(body)
 });
 if(!response.ok){
  const problem=await response.json().catch(()=>null);
  throw Error(problem?.error||'Supporting document unavailable.');
 }
 return response;
}

export default function LinkDocument({outcome,document,managed,token,onRefresh}){
 const [chosen,setChosen]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false),input=useRef(null);
 const {accept,maxBytes}=fileOptions(document.extended);
 const version=outcome.content_version||outcome.updated_at;
 const stale=chosen&&chosen.version!==version;

 async function run(operation,success){
  if(lock.current)return;
  lock.current=true;
  setPending(true);
  setError('');
  setMessage('');
  try{await operation();if(success)setMessage(success)}
  catch(problem){setError(problem.message)}
  finally{lock.current=false;setPending(false)}
 }

 function upload(event){
  event.preventDefault();
  if(!chosen||stale)return;
  run(async()=>{
   const form=new FormData();
   form.set('outcomeId',outcome.id);
   form.set('version',chosen.version);
   form.set('file',chosen.file);
   await call(form);
   setChosen(null);
   if(input.current)input.current.value='';
   await onRefresh();
  },'Supporting document published.');
 }

 function remove(){
  run(async()=>{
   await call({action:'remove',outcomeId:outcome.id,managed:true,version});
   setConfirm(false);
   await onRefresh();
  },'Supporting document removed.');
 }

 function download(){
  run(async()=>{
   const response=await call({action:'download',outcomeId:outcome.id,managed,token});
   const url=URL.createObjectURL(await response.blob());
   const anchor=documentElement(url,document.file.filename);
   anchor.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
 }

 return <section className="panel" aria-label="Supporting document">
  <h2>Supporting document</h2>
  {error&&<p className="error" role="alert">{error}</p>}
  {message&&<p className="fine" role="status">{message}</p>}
  {document.file?<div className="split">
   <span className="survey-option-text">{document.file.filename}</span>
   <button type="button" className="button secondary small" disabled={pending} onClick={download}>Download</button>
  </div>:<p className="fine">No supporting document has been published.</p>}
  {document.canEdit&&<>
   <p className="fine">Recipients can download one supporting document from their private link. Up to {maxBytes/1048576} MB.</p>
   <form onSubmit={upload}>
    <label>Choose a supporting document<input ref={input} type="file" accept={accept} disabled={pending} onChange={event=>{
     setError('');const file=event.target.files[0];
     if(file&&file.size>maxBytes){setError('Choose a smaller file.');setChosen(null);return}
     setChosen(file?{file,version}:null);
    }}/></label>
    {stale&&<p className="fine" role="status">The link changed. Choose the file again before publishing.</p>}
    <div className="buttons"><button type="submit" className="button small" disabled={!chosen||stale||pending}>{document.file?'Replace document':'Publish document'}</button>
     {document.file&&!confirm&&<button type="button" className="button secondary small" disabled={pending} onClick={()=>setConfirm(true)}>Remove document</button>}
    </div>
   </form>
   {confirm&&<div className="notice"><p>Remove the current supporting document from this link?</p><div className="buttons">
    <button type="button" className="button small" disabled={pending} onClick={remove}>Confirm removal</button>
    <button type="button" className="button secondary small" disabled={pending} onClick={()=>setConfirm(false)}>Keep document</button>
   </div></div>}
  </>}
 </section>;
}

function documentElement(url,filename){
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download=filename;
 return anchor;
}
