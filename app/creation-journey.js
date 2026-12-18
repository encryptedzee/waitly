'use client';
import {useEffect,useRef,useState} from 'react';
import {journeyRail,sceneCompletionKey,journeyBeat} from '../lib/creation-journey.mjs';
import {affiliateUrl} from '../lib/affiliate.mjs';
import Glyph from './glyph.js';
export function LiquidJourney({steps,stage}){
 const count=steps.length,rail=journeyRail(count,stage);
 // One grid defines the station centers and their labels. The light moves
 // between the same centers with CSS, independent of workflow state.
 return <aside className="ft-liquid-journey" aria-label="Creation progress">
  <div className="ft-journey-count" aria-live="polite" aria-atomic="true"><span className="ft-scene-number">{String(stage+1).padStart(2,'0')} <small>/ {String(count).padStart(2,'0')}</small><span className="sr-only"> steps</span></span><span className="ft-scene-current">{steps[stage]}</span></div>
  <div className="ft-liquid-rail" style={{'--rail-inset':rail.inset+'%','--rail-position':rail.position+'%'}}>
   <ol className="ft-liquid-labels">{steps.map((label,i)=><li key={i} className={i===stage?'current':i<stage?'past':'future'} aria-current={i===stage?'step':undefined}><span className="ft-liquid-station" aria-hidden="true"/><span className="ft-stage-index">{String(i+1).padStart(2,'0')}</span><span className="ft-stage-label">{label}{i<stage&&<span className="sr-only"> (completed)</span>}</span></li>)}</ol>
   <span className="ft-liquid-light" aria-hidden="true"/>
  </div>
 </aside>
}
export default function CreationJourney({steps,stage,label,title,description,backHref='#services',backLabel='Back to workspace',error,wide=false,children,actions,busy=false,quickAdvance=false}){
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
 <div className="ft-journey-top"><a className="back" href={backHref}><span aria-hidden="true">← </span>{backLabel}</a><span>{label}</span></div>
 <LiquidJourney steps={steps} stage={stage}/>
 <div key={stage} ref={sceneRef} onKeyDown={complete} data-direction={scene.direction} className="ft-journey-scene"><header className="ft-journey-heading"><h1 ref={heading} tabIndex={-1}>{title}</h1>{description&&<p>{description}</p>}</header>
 {error&&<p ref={errorRef} tabIndex={-1} className="error ft-journey-error" role="alert">{error}</p>}<div className="ft-journey-body">{children}</div>{actions&&<footer className="ft-journey-actions">{actions}</footer>}{quickAdvance&&<p className="ft-completion-hint">Finish with Done or Enter. For a text area, use Ctrl / ⌘ + Enter.</p>}</div>
 </section>
}
export function ProductJourney({value,onChange,onAttach,onSave,onCancel,processing=false,affiliate=false}){
 const [error,setError]=useState(''),picker=useRef(null),menu=useRef(null);
 function save(){setError('');if(!value.name.trim()){setError('Enter a product name.');return}try{if(!affiliateUrl(value.affiliateUrl)&&affiliate)throw Error('Add the merchant or affiliate URL.')}catch(e){setError(e.message);return}onSave()}
 return <section className="ft-product-journey ft-conversation-composer" aria-label="Product details"><div className="split"><strong>Product</strong><small>Save to collection</small></div>
  <label>Product name<input autoFocus maxLength={100} value={value.name} onChange={e=>onChange('name',e.target.value)} placeholder="e.g. Wireless headphones"/></label><label>Price (optional)<input maxLength={60} value={value.price} onChange={e=>onChange('price',e.target.value)} placeholder="e.g. USD 45"/></label>
  <label>Short details (optional)<textarea rows={2} maxLength={4000} value={value.detail} onChange={e=>onChange('detail',e.target.value)}/></label>
  {affiliate?<label>Merchant or affiliate URL<input type="url" maxLength={1500} value={value.affiliateUrl||''} onChange={e=>onChange('affiliateUrl',e.target.value)} placeholder="https://merchant.example/product?ref=your-code"/><small>Keep your original affiliate tracking code.</small></label>:<details className="studio-optional"><summary>Merchant or affiliate URL <span>Optional</span></summary><label>Destination<input type="url" maxLength={1500} value={value.affiliateUrl||''} onChange={e=>onChange('affiliateUrl',e.target.value)} placeholder="https://merchant.example/product"/></label></details>}
  <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={onAttach}/>
  {value.photo&&<div className="ft-attached-photo"><img src={value.photo} alt="Product preview"/><button type="button" className="text-button" disabled={processing} onClick={()=>onChange('photo',null)}>Remove image</button></div>}
  {error&&<p className="error" role="alert">{error}</p>}
  <div className="ft-composer-actions"><details className="ft-context-tools" ref={menu}><summary aria-label="Product attachments" title="Product attachments"><Glyph name="plus" size={19}/></summary><div className="ft-context-menu"><button type="button" disabled={processing} onClick={()=>{if(menu.current)menu.current.open=false;picker.current?.click()}}><Glyph name="image" size={17}/> {value.photo?'Replace photo':'Attach product photo'}</button></div></details><small className="fine">{processing?'Preparing photo…':'Optional photo'}</small><button type="button" className="text-button" disabled={processing} onClick={onCancel}>Cancel</button><button type="button" className="button small" disabled={processing} onClick={save}>Save product <Glyph name="check" size={15}/></button></div>
 </section>
}
export function JourneySuccess({title,children}){return <div className="ft-journey-success"><span className="ft-journey-check"><Glyph name="check" size={32}/></span><strong>{title}</strong>{children}</div>}
