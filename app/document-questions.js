'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {MAX_OPTION_LENGTH} from '../lib/surveys.mjs';
import Glyph from './glyph.js';
const fresh=()=>({prompt:'',type:'text',options:[]});
export default function DocumentQuestions({questions,setQuestions,maxQuestions=10,title='Your survey'}){
 const [active,setActive]=useState(0),[focusRequest,setFocusRequest]=useState(false),input=useRef(null),i=Math.max(0,Math.min(active,questions.length-1)),q=questions[i],optionHelp=useId();
 function edit(patch){setQuestions(old=>old.map((v,j)=>i===j?{...v,...patch}:v))}
 function insert(){if(questions.length>=maxQuestions)return;setQuestions(old=>[...old.slice(0,i+1),fresh(),...old.slice(i+1)]);setActive(i+1);setFocusRequest(true)}
 useEffect(()=>{if(focusRequest){input.current?.focus();setFocusRequest(false)}},[focusRequest,i]);
 if(!q)return <button type="button" className="button secondary" onClick={()=>setQuestions([fresh()])}>Add a question</button>;
 return <div className="ft-focused-questions"><div className="split"><strong>Question {i+1} of {questions.length}</strong><small>{questions.length} / {maxQuestions} questions</small></div>
 <div className="ft-question-nav" role="group" aria-label="Choose a question">{questions.map((_,j)=><button type="button" key={j} aria-pressed={j===i} onClick={()=>{setActive(j);setFocusRequest(true)}}>{j+1}</button>)}</div>
 <section key={i} className="ft-product-scene"><label>Question<textarea ref={input} rows={3} aria-label={'Question '+(i+1)} placeholder="What do you want to ask people?" value={q.prompt} onChange={e=>edit({prompt:e.target.value})}/></label>
 <div className="fx-answer-types" aria-label="Answer format">{[['text','Written answer','file'],['choice','Choose one option','list']].map(([type,label,icon])=><button key={type} type="button" aria-pressed={q.type===type} onClick={()=>edit({type,options:type==='choice'?(q.type==='choice'?q.options:['','']):[]})}><Glyph name={icon} size={16}/>{label}</button>)}</div>
 {q.type==='choice'?<div className="fx-question-options"><p id={optionHelp} className="fine">Up to {MAX_OPTION_LENGTH} characters per option.</p>{q.options.map((v,j)=><div key={j}><span aria-hidden="true" className="fx-option-circle"/><textarea rows={2} aria-label={'Question '+(i+1)+' option '+(j+1)} aria-describedby={optionHelp} value={v} maxLength={MAX_OPTION_LENGTH} placeholder={'Option '+(j+1)} onChange={e=>edit({options:q.options.map((x,k)=>k===j?e.target.value:x)})}/>{q.options.length>2&&<button type="button" className="tool-button" aria-label={'Remove option '+(j+1)} onClick={()=>edit({options:q.options.filter((_,k)=>k!==j)})}>×</button>}</div>)}<button type="button" className="text-button" onClick={()=>edit({options:[...q.options,'']})}>+ Add option</button></div>:<p className="fine">Your recipient writes their answer here.</p>}
 <div className="ft-product-actions">{questions.length>1&&<button type="button" className="text-button" onClick={()=>{setQuestions(old=>old.filter((_,j)=>j!==i));setActive(Math.max(0,i-1))}}>Remove question</button>}<button type="button" className="button secondary small" disabled={i===0} onClick={()=>setActive(i-1)}>Previous</button><button type="button" className="button secondary small" disabled={i===questions.length-1} onClick={()=>setActive(i+1)}>Next</button></div><button type="button" className="button secondary small" disabled={questions.length>=maxQuestions} onClick={insert}>+ Add another question after this</button></section>
 <p className="fine">Each included question is required when answering.</p></div>
}
