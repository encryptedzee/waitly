'use client';
import {useRef} from 'react';
import {themes} from '../lib/studio.mjs';
import Glyph from './glyph.js';
export default function PageAppearance({value,onPatch,onAttach,processing=false,allowSample=false}){
 const picker=useRef(null);
 return <div className="ft-page-appearance">
  <div className="ft-appearance-label"><strong>Page theme</strong><small>Optional · affects the shared page</small></div>
  <div className="ft-theme-swatches" role="group" aria-label="Shared page theme">{themes.map(t=><button type="button" key={t.id} aria-pressed={value.theme===t.id} onClick={()=>onPatch({theme:t.id})}><span style={{background:t.swatch}} aria-hidden="true"/><span>{t.name}</span>{value.theme===t.id&&<Glyph name="check" size={13}/>}</button>)}</div>
  <div className="ft-appearance-label"><strong>Cover photograph</strong><small>Optional</small></div>
  <div className="ft-cover-control">{value.cover?<img src={value.cover} alt="Your selected cover"/>:<span className="ft-cover-placeholder"><Glyph name="image" size={23}/></span>}<div><strong>{value.cover?'Your cover photo':value.art&&allowSample?'Sample photo (draft only)':'No custom cover'}</strong><p>JPEG, PNG or WebP. Resized for quick loading.</p><input type="file" hidden ref={picker} accept="image/jpeg,image/png,image/webp" onChange={onAttach}/><div className="buttons"><button type="button" className="button secondary small" disabled={processing} onClick={()=>picker.current?.click()}>{processing?'Preparing…':value.cover?'Replace photo':'Upload photo'}</button>{(value.cover||value.art)&&<button type="button" disabled={processing} className="text-button" onClick={()=>onPatch({cover:null,art:false})}>Remove</button>}{allowSample&&!value.cover&&!value.art&&<button type="button" className="text-button" disabled={processing} onClick={()=>onPatch({art:true,cover:null})}>Sample preview</button>}</div></div></div>
  <p className="fine">Preview the complete layout before publishing. Example photos are never published as your own content.</p>
 </div>
}
