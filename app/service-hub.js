'use client';
import {useState} from 'react';
import Glyph from './glyph.js';
import VisualPage from './visual-page.js';
import SharePreviewCard from './share-preview-card.js';
import {makeStudioDraft,pageQuestions} from '../lib/studio.mjs';
import {solutionGroups,getSolution,solutionHash,solutionReady,templateCatalog} from '../lib/solution-discovery.mjs';
import {templates as services} from '../lib/templates.mjs';
import {mayPublishResearch} from '../lib/plus-policy.mjs';
const researchKinds=['survey','feedback','poll'];
const categoryLabel=(id,access)=>id==='affiliate'?'Business':researchKinds.includes(id)&&!mayPublishResearch(access)?'Plus to publish':null;
export function ServiceHub({filesAvailable,onChoose,kind=null,access,isBusiness=false}){
 const [search,setSearch]=useState('');const term=search.trim().toLowerCase(),selected=getSolution(kind);
 const available=id=>solutionReady(id,filesAvailable),matches=t=>(t.title+' '+t.description).toLowerCase().includes(term);
 if(selected){const entries=templateCatalog(kind),ready=available(kind),affiliate=kind==='affiliate';return <section className="workspace ft-discovery ft-solution-detail">
 <a href="#services" className="back">← Solutions</a><div className="ft-solution-heading"><span className="ft-tool-icon"><Glyph name={selected.icon} size={24}/></span><div><h1>{selected.title}</h1><p className="muted">{selected.description}</p></div></div>
 {researchKinds.includes(kind)&&!mayPublishResearch(access)&&<p className="fine">Prepare and preview for free. Publishing requires Plus or Business.</p>}
 {!ready&&<p className="notice">File storage is temporarily unavailable.</p>}
 <section className="ft-list-surface ft-start-options"><div className="ft-choice-row"><span className="ft-tool-icon"><Glyph name="plus" size={19}/></span><div><strong>Start from scratch</strong><p>Use the regular creation workflow without an example.</p></div><button className="button small" disabled={!ready} onClick={()=>onChoose(kind,undefined,false,true)}>{affiliate&&!isBusiness?'Explore Business':'Start creating'}</button></div>
 {researchKinds.includes(kind)&&<div className="ft-choice-row"><span className="ft-tool-icon"><Glyph name="users" size={19}/></span><div><strong>Named recipients</strong><p>Collect individual responses from specific people.</p></div><button className="button secondary small" onClick={()=>onChoose(kind,undefined,true,true)}>Start</button></div>}</section>
 <div className="ft-business-section-title"><h2>Choose a template</h2><a href="#templates">All templates →</a></div>{entries.length?<TemplateGallery key={kind} kind={kind} embedded filesAvailable={filesAvailable} onChoose={onChoose}/>:<p className="fine">No ready-made templates for this solution yet. You can start from scratch above.</p>}
 </section>}
 return <section className="workspace ft-discovery"><header className="ft-home-head"><div><h1>Solutions</h1><p className="muted">Choose what you want to accomplish.</p></div><a className="button secondary small" href="#templates"><Glyph name="file" size={16}/> Templates</a></header>
 <label className="ft-discovery-search"><Glyph name="search" size={18}/><input aria-label="Find a solution" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a solution…"/></label>
 {solutionGroups.map(g=>{const items=g.ids.map(getSolution).filter(t=>t&&matches(t));return items.length?<section className="ft-solution-group" key={g.label}><h2>{g.label}</h2><div className="ft-list-surface">{items.map(t=><a className="ft-discovery-row" key={t.id} href={'#'+solutionHash(t.id)}><span className="ft-tool-icon"><Glyph name={t.icon} size={20}/></span><div><strong>{t.title}</strong><p>{t.description}</p></div>{!available(t.id)?<small className="ft-solution-tag">Unavailable</small>:categoryLabel(t.id,access)?<small className="ft-solution-tag">{categoryLabel(t.id,access)}</small>:null}<span className="ft-discovery-arrow" aria-hidden="true">→</span></a>)}</div></section>:null})}
 {!services.some(matches)&&<p className="muted">No matching solutions.</p>}</section>
}
export function TemplateGallery({onChoose,embedded=false,kind=null,filesAvailable=false}){
 const [filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[opened,setOpened]=useState(null),[previewType,setPreviewType]=useState('page');
 const entries=templateCatalog(kind),term=search.trim().toLowerCase(),visible=entries.filter(e=>(kind||filter==='all'||e.kind===filter)&&(e.name+' '+e.title+' '+e.description).toLowerCase().includes(term)),entry=entries.find(e=>e.id===opened);
 const start=e=>onChoose(e.kind,e.source==='visual'?e.id:undefined,false,false);
 const ready=e=>solutionReady(e.kind,filesAvailable);
 function renderPreview(e){if(e.source==='preset')return <section className="panel ft-preset-preview"><h2>{e.title||e.name}</h2><p>{e.description||'Add your own instructions.'}</p></section>;const d=makeStudioDraft(e.kind,e.id);return previewType==='share'?<SharePreviewCard title={d.title} description={d.description} presentation={{...d,kind:e.kind}} example/>:<VisualPage preview title={d.title} description={d.description} questions={pageQuestions(e.kind,d)} presentation={{...d,kind:e.kind}}/>}
 return <section className={embedded?'ft-embedded-templates':'workspace ft-discovery'}>{!embedded&&<header className="ft-home-head"><div><h1>Templates</h1><p className="muted">Start with an editable example or choose a solution to build your own.</p></div><a className="button secondary small" href="#services">Solutions →</a></header>}
 {entry?<><button className="text-button" onClick={()=>setOpened(null)}>← Back to templates</button><div className="ft-template-preview"><div className="ft-business-section-title"><h2>{entry.name}</h2><button className="button small" disabled={!ready(entry)} onClick={()=>start(entry)}>Use template</button></div>{entry.source==='visual'&&<div className="buttons"><button className={'button secondary small '+(previewType==='page'?'selected':'')} type="button" aria-pressed={previewType==='page'} onClick={()=>setPreviewType('page')}>Page preview</button><button className="button secondary small" type="button" aria-pressed={previewType==='share'} onClick={()=>setPreviewType('share')}>Link card</button></div>}{renderPreview(entry)}<p className="fine">Customize the example with your own information before publishing.</p></div></>:<>
 {!embedded&&<div className="ft-template-filters"><label className="ft-discovery-search"><Glyph name="search" size={18}/><input aria-label="Find a template" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a template…"/></label><select aria-label="Filter by solution" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All solutions</option>{services.filter(t=>entries.some(e=>e.kind===t.id)).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></div>}
 <div className="ft-list-surface">{visible.length?visible.map(e=><div className="ft-discovery-row ft-template-row" key={e.id}><span className="ft-tool-icon"><Glyph name="file" size={19}/></span><div><strong>{e.name}</strong><p>{getSolution(e.kind)?.title}</p></div><button className="text-button" onClick={()=>{setOpened(e.id);setPreviewType('page')}}>Preview</button><button className="button secondary small" disabled={!ready(e)} onClick={()=>start(e)}>Use</button></div>):<p className="fine" style={{padding:'16px 0'}}>No matching templates.</p>}</div></>}</section>
}
