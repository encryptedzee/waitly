'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {MAX_OPTION_LENGTH,validateSurvey} from '../lib/surveys.mjs';
import Glyph from './glyph.js';

const fresh=()=>({prompt:'',type:'text',options:[]});
const complete=q=>{try{validateSurvey({questions:[q],target:1});return true}catch{return false}};
export default function ConversationQuestions({questions,setQuestions,maxQuestions=10,onAttach,processing=false,canAddPhoto=true}){
 const questionId=useId();
 const [active,setActive]=useState(()=>{const i=questions.findIndex(q=>!complete(q));return i<0?null:i});
 const [error,setError]=useState(''),input=useRef(null),picker=useRef(null),menu=useRef(null),focusNext=useRef(false);
 const q=active===null?null:questions[active];
 useEffect(()=>{if(focusNext.current&&q){input.current?.focus({preventScroll:false});focusNext.current=false}},[active,q]);
 const edit=patch=>{setQuestions(old=>old.map((v,i)=>i===active?{...v,...patch}:v));setError('')};
 function finish(){try{if(q)validateSurvey({questions:[q],target:1});setError('');return true}catch(e){setError(e.message.replace(/^Question 1:/,'Question '+(active+1)+':'));input.current?.focus();return false}}
 function add(){if(questions.length>=maxQuestions||!finish())return;setQuestions(old=>[...old,fresh()]);focusNext.current=true;setActive(questions.length);if(menu.current)menu.current.open=false}
 function choose(i){if(active!==null&&active!==i&&!finish())return;focusNext.current=true;setActive(i);setError('')}
 function move(i,delta){const j=i+delta;if(j<0||j>=questions.length)return;setQuestions(old=>{const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next});setActive(null)}
 function remove(i){if(questions.length<=1)return;setQuestions(old=>old.filter((_,j)=>j!==i));setActive(null);setError('')}
 return <section className="ft-conversation-editor" aria-label="Response questions">
  <div className="split"><h3>Questions</h3><span className="step-count">{questions.length} / {maxQuestions}</span></div>
  <p className="fine">Build the questions in order. Every included question is required.</p>
  {questions.length>0&&<ol className="ft-conversation-list">
   {questions.map((item,i)=><li key={i} className={'ft-conversation-entry '+(i===active?'editing':'')}>
    <span className="ft-conversation-number">{i+1}</span><div className="ft-conversation-summary"><small>{item.type==='choice'?'Single choice':'Written answer'}</small><strong>{item.prompt.trim()||'New question'}</strong>{item.photo&&<span className="ft-attachment-note"><Glyph name="clip" size={13}/> Image attached</span>}</div>
    {i===active?<small className="fine">Editing</small>:<button type="button" disabled={processing} className="text-button" onClick={()=>choose(i)}>Edit</button>}
    {active===null&&<div className="ft-entry-tools"><button type="button" title="Move question up" aria-label={'Move question '+(i+1)+' up'} disabled={i===0||processing} onClick={()=>move(i,-1)}>↑</button><button type="button" title="Move question down" aria-label={'Move question '+(i+1)+' down'} disabled={i===questions.length-1||processing} onClick={()=>move(i,1)}>↓</button></div>}
   </li>)}
  </ol>}
  {q?<div className="ft-conversation-composer">
   <div className="split"><strong>Question {active+1}</strong>{questions.length>1&&<button type="button" className="text-button" disabled={processing} onClick={()=>remove(active)}>Remove</button>}</div>
   <label className="sr-only" htmlFor={questionId}>Question {active+1}</label><textarea id={questionId} ref={input} rows={3} placeholder="Write your question…" value={q.prompt} onChange={e=>edit({prompt:e.target.value})}/>
   <label className="ft-format-label">Answer format<select value={q.type} onChange={e=>edit({type:e.target.value,options:e.target.value==='choice'?['','']:[]})}><option value="text">Written answer</option><option value="choice">Single choice</option></select></label>
   {q.type==='choice'&&<div className="ft-conversation-options">{q.options.map((value,i)=><div key={i} className="ft-choice-edit"><textarea rows={1} maxLength={MAX_OPTION_LENGTH} aria-label={'Question '+(active+1)+' option '+(i+1)} value={value} onChange={e=>edit({options:q.options.map((x,j)=>j===i?e.target.value:x)})} placeholder={'Option '+(i+1)}/>{q.options.length>2&&<button type="button" className="tool-button" aria-label={'Remove option '+(i+1)} onClick={()=>edit({options:q.options.filter((_,j)=>j!==i)})}>×</button>}</div>)}<button type="button" className="text-button" onClick={()=>edit({options:[...q.options,'']})}>+ Add option</button></div>}
   {q.photo&&<div className="ft-attached-photo"><img src={q.photo} alt="Question attachment"/><button type="button" className="text-button" disabled={processing} onClick={()=>edit({photo:null})}>Remove image</button></div>}
   <input type="file" hidden ref={picker} accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)onAttach?.(active,file)}}/>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="ft-composer-actions"><details className="ft-context-tools" ref={menu}><summary aria-label="Question tools" title="Question tools"><Glyph name="plus" size={19}/></summary><div className="ft-context-menu"><button type="button" disabled={questions.length>=maxQuestions||processing} onClick={add}><Glyph name="list" size={17}/> Add question</button>{onAttach&&<button type="button" disabled={processing||(!canAddPhoto&&!q.photo)} onClick={()=>{if(menu.current)menu.current.open=false;picker.current?.click()}}><Glyph name="image" size={17}/> {q.photo?'Replace question image':'Attach question image'}</button>}</div></details><small className="fine">{processing?'Preparing image…':'Optional attachments'}</small><button type="button" className="button small" disabled={processing} onClick={()=>{if(finish())setActive(null)}}>Save question <Glyph name="check" size={15}/></button></div>
  </div>:<button type="button" className="button secondary ft-new-entry" disabled={questions.length>=maxQuestions||processing} onClick={add}><Glyph name="plus" size={19}/> Add question</button>}
 </section>
}
