'use client';
import {useEffect,useRef,useState,useId} from 'react';
import {journeyPoints,journeyPath,journeyPose,sceneCompletionKey,journeyBeat} from '../lib/creation-journey.mjs';
import {affiliateUrl} from '../lib/affiliate.mjs';
import Glyph from './glyph.js';
export function LiquidJourney({steps,stage}){
 const count=steps.length,position=useRef(stage),[travel,setTravel]=useState(stage),[moving,setMoving]=useState(false),id=useId().replace(/:/g,'');
 useEffect(()=>{
  let raf=0;const media=matchMedia('(prefers-reduced-motion: reduce)'),root=document.documentElement;
  const stop=()=>{cancelAnimationFrame(raf);position.current=stage;setTravel(stage);setMoving(false)};
  const paused=()=>media.matches||root.dataset.ambientMotion==='paused';
  const change=()=>{if(paused())stop()};
  const observer=new MutationObserver(change);observer.observe(root,{attributes:true,attributeFilter:['data-ambient-motion']});media.addEventListener?.('change',change);
  const from=position.current,start=performance.now(),duration=Math.min(850,420+Math.abs(stage-from)*65);
  if(paused()||Math.abs(from-stage)<0.001)stop();else{setMoving(true);const tick=now=>{if(paused()){stop();return}const t=Math.min(1,(now-start)/duration),e=t*t*(3-2*t),p=from+(stage-from)*e;position.current=p;setTravel(p);if(t<1)raf=requestAnimationFrame(tick);else setMoving(false)};raf=requestAnimationFrame(tick)}
  return()=>{cancelAnimationFrame(raf);observer.disconnect();media.removeEventListener?.('change',change)}
 },[stage,count]);
 const pose=journeyPose(count,travel),path=journeyPath(count),points=journeyPoints(count);
 return <aside className="ft-liquid-journey" aria-label={'Step '+(stage+1)+' of '+count+': '+steps[stage]}>
  <div className="ft-journey-count" aria-live="polite" aria-atomic="true"><span className="ft-scene-number">{String(stage+1).padStart(2,'0')} <small>/ {String(count).padStart(2,'0')}</small></span><span className="ft-scene-current">{steps[stage]}</span></div>
  <div className="ft-liquid-rail">
   <svg viewBox="0 0 96 600" preserveAspectRatio="none" aria-hidden="true" className="ft-liquid-map">
    <defs><radialGradient id={id+'glow'}><stop offset="0" stopColor="currentColor" stopOpacity=".42"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></radialGradient></defs>
    <g transform="translate(96 0) rotate(90)">
     <path d={path} className="ft-liquid-trace" fill="none" strokeWidth="1.7" strokeLinecap="round"/>
     {points.map((p,i)=><g key={i} className={'ft-liquid-station '+(i===stage?'current':i<stage?'past':'future')}><circle cx={p.x} cy={p.y} r="5.5"/></g>)}
     <g transform={'translate('+pose.x+' '+pose.y+')'} className={'ft-liquid-light '+(moving?'travelling':'settled')}><circle r="22" fill={'url(#'+id+'glow)'}/><circle className="ft-liquid-halo" r="12"/><circle className="ft-liquid-core" r="7"/></g>
    </g>
   </svg>
   <ol className="ft-liquid-labels">{points.map((p,i)=><li key={i} style={{top:(p.x/600*100)+'%'}} className={i===stage?'current':i<stage?'past':'future'} aria-current={i===stage?'step':undefined}><span>{String(i+1).padStart(2,'0')}</span><span>{steps[i]}</span></li>)}</ol>
  </div>
 </aside>
}
export default function CreationJourney({steps,stage,label,title,description,backHref='#services',error,wide=false,children,actions,busy=false,quickAdvance=false}){
 const heading=useRef(null),sceneRef=useRef(null),errorRef=useRef(null),first=useRef(true),[scene,setScene]=useState({stage,direction:'forward'});
 if(scene.stage!==stage)setScene({stage,direction:stage>scene.stage?'forward':'back'});
 useEffect(()=>{if(first.current){first.current=false;return}const el=sceneRef.current;if(!el||el.closest('[hidden]'))return;const field=quickAdvance&&matchMedia('(pointer: fine)').matches?el?.querySelector('.ft-journey-fields input:not([type="checkbox"]):not([type="radio"]):not([type="file"]),.ft-journey-fields textarea'):null;(field||heading.current)?.focus({preventScroll:true});el?.scrollIntoView({block:'nearest',behavior:'instant'})},[stage]);
 useEffect(()=>{const el=errorRef.current;if(!error||!el||el.closest('[hidden]'))return;el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',behavior:'instant'})},[error,stage]);
 function complete(e){
  if(!quickAdvance||busy||e.defaultPrevented)return;
  if(!sceneCompletionKey({key:e.key,tag:e.target.tagName,type:e.target.type,ctrl:e.ctrlKey,meta:e.metaKey,shift:e.shiftKey,alt:e.altKey,repeat:e.repeat,composing:e.nativeEvent?.isComposing||e.keyCode===229}))return;
  const next=sceneRef.current?.querySelector('[data-journey-next]');if(!next||next.disabled)return;e.preventDefault();next.click()
 }
 return <section className={'workspace ft-journey '+(wide?'ft-journey-wide':'')} data-journey-beat={journeyBeat(stage,steps.length)} aria-busy={busy||undefined}>
 <div className="ft-journey-top"><a className="back" href={backHref}>← Back to workspace</a><span>{label}</span></div>
 <LiquidJourney steps={steps} stage={stage}/>
 <div key={stage} ref={sceneRef} onKeyDown={complete} data-direction={scene.direction} className="ft-journey-scene"><header className="ft-journey-heading"><span className="ft-scene-kicker">STEP {String(stage+1).padStart(2,'0')} / {String(steps.length).padStart(2,'0')}</span><h1 ref={heading} tabIndex={-1}>{title}</h1>{description&&<p>{description}</p>}</header>
 {error&&<p ref={errorRef} tabIndex={-1} className="error ft-journey-error" role="alert">{error}</p>}<div className="ft-journey-body">{children}</div>{actions&&<footer className="ft-journey-actions">{actions}</footer>}{quickAdvance&&<p className="ft-completion-hint">Finish with Done or Enter. For a text area, use Ctrl / ⌘ + Enter.</p>}</div>
 </section>
}
export function ProductJourney({value,onChange,onAttach,onSave,onCancel,processing=false,affiliate=false}){
 const [step,setStep]=useState(0),[error,setError]=useState(''),picker=useRef(null);
 function next(){setError('');if(step===0&&!value.name.trim()){setError('Enter a product name.');return}if(step===1&&affiliate){try{if(!affiliateUrl(value.affiliateUrl))throw Error('Add the merchant or affiliate URL.')}catch(e){setError(e.message);return}}setStep(s=>s+1)}
 return <section className="ft-product-journey" aria-label="Product details"><div className="split"><strong>{['Name & price','Details & destination','Photo'][step]}</strong><small>Product · {step+1} of 3</small></div>
 <div className="ft-product-scene" key={step}>{step===0?<><label>Product name<input autoFocus maxLength={100} value={value.name} onChange={e=>onChange('name',e.target.value)} placeholder="e.g. Wireless headphones"/></label><label>Price (optional)<input maxLength={60} value={value.price} onChange={e=>onChange('price',e.target.value)} placeholder="e.g. USD 45"/></label></>:step===1?<><label>Short details (optional)<textarea rows={3} maxLength={4000} value={value.detail} onChange={e=>onChange('detail',e.target.value)}/></label>{affiliate&&<label>Merchant or affiliate URL<input type="url" maxLength={1500} value={value.affiliateUrl||''} onChange={e=>onChange('affiliateUrl',e.target.value)} placeholder="https://merchant.example/product?ref=your-code"/><small>Keep your original affiliate tracking code.</small></label>}</>:<><p className="fine">Add a photo if you like. JPEG, PNG or WebP; photos are resized for sharing.</p><input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={onAttach}/>{value.photo&&<img className="ft-product-photo" src={value.photo} alt="Product preview"/>}<div className="buttons"><button className="button secondary small" type="button" disabled={processing} onClick={()=>picker.current?.click()}><Glyph name="image" size={16}/> {value.photo?'Replace photo':'Add photo'}</button>{value.photo&&<button className="text-button" type="button" disabled={processing} onClick={()=>onChange('photo',null)}>Remove photo</button>}</div>{processing&&<p role="status" className="fine">Preparing your photo…</p>}</>}</div>
 {error&&<p className="error" role="alert">{error}</p>}<div className="ft-product-actions"><button type="button" className="text-button" disabled={processing} onClick={onCancel}>Cancel</button>{step>0&&<button type="button" className="button secondary small" disabled={processing} onClick={()=>{setError('');setStep(s=>s-1)}}>Back</button>}<button type="button" className="button small" disabled={processing} onClick={step===2?onSave:next}>{processing?'Preparing…':step===2?'Save product':'Continue'}</button></div></section>
}
export function JourneySuccess({title,children}){return <div className="ft-journey-success"><span className="ft-journey-check"><Glyph name="check" size={32}/></span><strong>{title}</strong>{children}</div>}
