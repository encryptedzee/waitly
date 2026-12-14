'use client';
import {useEffect,useRef,useState} from 'react';
import Glyph from './glyph.js';
import EditorialArt from './editorial-art.js';
import VisualPage from './visual-page.js';
import SharePreviewCard from './share-preview-card.js';
import {makeStudioDraft,pageQuestions} from '../lib/studio.mjs';
import {solutionGroups,getSolution,solutionHash,solutionReady,templateCatalog} from '../lib/solution-discovery.mjs';
import {templates as services} from '../lib/templates.mjs';
import {solutionEntitlement,researchKinds} from '../lib/solution-experience.mjs';
import {editorialAccess,discoverSolutions,discoverTemplates} from '../lib/editorial-discovery.mjs';

function SolutionCard({solution:t,access,filesAvailable}){
 const state=editorialAccess(t.id,access,filesAvailable);
 return <a className="ft-editorial-solution" href={'#'+solutionHash(t.id)}><EditorialArt kind={t.id} compact/><div className="ft-editorial-solution-copy"><h3>{t.title}</h3><p>{t.description.replace(/^Business · /,'')}</p>{state&&<small>{state}</small>}</div><span className="ft-editorial-arrow" aria-hidden="true">↗</span></a>
}
export function ServiceHub({filesAvailable,onChoose,kind=null,access,isBusiness=false}){
 const [search,setSearch]=useState(''),[group,setGroup]=useState('all'),selected=getSolution(kind);
 if(selected){const entries=templateCatalog(kind),ready=solutionReady(kind,filesAvailable),affiliate=kind==='affiliate';return <section className="workspace ft-discovery ft-solution-detail ft-editorial-directory">
 <a href="#services" className="back">← Solutions</a><div className="ft-editorial-detail-head"><EditorialArt kind={kind} compact/><div><h1>{selected.title}</h1><p className="muted">{selected.description}</p></div></div>
 {solutionEntitlement(kind,access)==='research-draft'&&<p className="fine">Prepare and preview for free. Publishing requires Plus or Business.</p>}
 {!ready&&<p className="notice">File storage is temporarily unavailable.</p>}
 <section className="ft-list-surface ft-start-options"><div className="ft-choice-row"><span className="ft-tool-icon"><Glyph name="plus" size={19}/></span><div><strong>{affiliate&&!isBusiness?'Available with Business':'Start from scratch'}</strong><p>{affiliate&&!isBusiness?'Explore the Business plan to unlock campaigns.':'Follow a guided creation journey without an example.'}</p></div><button className="button small" disabled={!ready} onClick={()=>onChoose(kind,undefined,false,true)}>{affiliate&&!isBusiness?'Explore Business':'Start creating'}</button></div>
 {researchKinds.includes(kind)&&<div className="ft-choice-row"><span className="ft-tool-icon"><Glyph name="users" size={19}/></span><div><strong>Named recipients</strong><p>Collect individual responses from specific people.</p></div><button className="button secondary small" onClick={()=>onChoose(kind,undefined,true,true)}>Start</button></div>}</section>
 <div className="ft-business-section-title"><h2>Choose a template</h2><a href="#templates">All templates →</a></div>{entries.length?<TemplateGallery key={kind} kind={kind} embedded filesAvailable={filesAvailable} access={access} onChoose={onChoose}/>:<p className="fine">No ready-made templates for this solution yet. You can start from scratch above.</p>}
 </section>}
 const groups=discoverSolutions({query:search,group,access}),total=groups.reduce((n,g)=>n+g.items.length,0);
 return <section className="workspace ft-discovery ft-editorial-directory"><header className="ft-editorial-header"><div><h1>Solutions</h1><p>Choose what you want to accomplish, then make it yours.</p></div><a className="button secondary small" href="#templates"><Glyph name="file" size={16}/> Templates</a></header>
 <label className="ft-discovery-search"><Glyph name="search" size={18}/><input aria-label="Find a solution" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a solution…"/></label>
 <div className="ft-editorial-filters"><div className="ft-editorial-tabs" role="group" aria-label="Solution category">{['all',...solutionGroups.map(g=>g.label)].map(label=><button type="button" key={label} aria-pressed={group===label} onClick={()=>setGroup(label)}>{label==='all'?'All':label}</button>)}</div><small role="status">{total} {total===1?'solution':'solutions'}</small></div>
 {groups.map(g=><section className="ft-editorial-group" key={g.label}><h2>{g.label}</h2><div className="ft-editorial-solutions">{g.items.map(t=><SolutionCard key={t.id} solution={t} access={access} filesAvailable={filesAvailable}/>)}</div></section>)}
 {!total&&<div className="ft-editorial-empty"><p>No matching solutions.</p><button type="button" className="text-button" onClick={()=>{setSearch('');setGroup('all')}}>Clear filters</button></div>}</section>
}
export function TemplateGallery({onChoose,embedded=false,kind=null,filesAvailable=false,access}){
 const [filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[opened,setOpened]=useState(null),[previewType,setPreviewType]=useState('page');
 const entries=templateCatalog(kind),visible=discoverTemplates({kind,filter,query:search}),entry=entries.find(e=>e.id===opened);
 const previewHeading=useRef(null),lastTrigger=useRef(null),restoreFocus=useRef(false);
 useEffect(()=>{if(entry){previewHeading.current?.focus();}else if(restoreFocus.current){restoreFocus.current=false;const id=lastTrigger.current;document.getElementById(id)?.focus()}},[entry?.id]);
 const start=e=>onChoose(e.kind,e.source==='visual'?e.id:undefined,false,false);
 const ready=e=>solutionReady(e.kind,filesAvailable);
 function open(e){lastTrigger.current='ft-template-preview-'+e.id;setOpened(e.id);setPreviewType('page')}
 function close(){restoreFocus.current=true;setOpened(null)}
 function renderPreview(e){if(e.source==='preset')return <section className="panel ft-preset-preview"><h2>{e.title||e.name}</h2><p>{e.description||'Add your own instructions.'}</p></section>;const d=makeStudioDraft(e.kind,e.id);return previewType==='share'?<SharePreviewCard title={d.title} description={d.description} presentation={{...d,kind:e.kind}} example/>:<VisualPage preview title={d.title} description={d.description} questions={pageQuestions(e.kind,d)} presentation={{...d,kind:e.kind}}/>}
 return <section className={embedded?'ft-embedded-templates ft-editorial-library':'workspace ft-discovery ft-editorial-directory ft-editorial-library'}>{!embedded&&<header className="ft-editorial-header" data-library="templates"><div><h1>Templates</h1><p>Start with an editable example, or build something of your own.</p></div><a className="button secondary small" href="#services">Solutions →</a></header>}
 {entry?<><button className="text-button" onClick={close}>← Back to templates</button><div className="ft-template-preview"><div className="ft-business-section-title"><h2 tabIndex={-1} ref={previewHeading}>{entry.name}</h2><button className="button small" disabled={!ready(entry)} onClick={()=>start(entry)}>Use template</button></div>{entry.source==='visual'&&<div className="buttons"><button className={'button secondary small '+(previewType==='page'?'selected':'')} type="button" aria-pressed={previewType==='page'} onClick={()=>setPreviewType('page')}>Page preview</button><button className={'button secondary small '+(previewType==='share'?'selected':'')} type="button" aria-pressed={previewType==='share'} onClick={()=>setPreviewType('share')}>Link card</button></div>}{renderPreview(entry)}<p className="fine">Customize the example with your own information before publishing.</p></div></>:<>
 {!embedded&&<><div className="ft-template-filters"><label className="ft-discovery-search"><Glyph name="search" size={18}/><input aria-label="Find a template" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a template…"/></label><select aria-label="Filter by solution" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All solutions</option>{services.filter(t=>entries.some(e=>e.kind===t.id)).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></div><p className="ft-editorial-count" role="status">{visible.length} {visible.length===1?'template':'templates'}</p></>}
 <div className="ft-editorial-templates">{visible.map(e=><article className="ft-editorial-template" key={e.id}><EditorialArt kind={e.kind}/><div className="ft-editorial-template-copy"><small>{getSolution(e.kind)?.title}</small><h3>{e.name}</h3><p>{e.description||e.title||'Customize this starting point.'}</p>{editorialAccess(e.kind,access,filesAvailable)&&<small className="ft-editorial-state">{editorialAccess(e.kind,access,filesAvailable)}</small>}<div className="ft-editorial-template-actions"><button type="button" id={'ft-template-preview-'+e.id} className="text-button" onClick={()=>open(e)} aria-label={'Preview '+e.name}>Preview</button><button type="button" className="button secondary small" disabled={!ready(e)} onClick={()=>start(e)} aria-label={'Use '+e.name}>Use template</button></div></div></article>)}</div>{!visible.length&&<div className="ft-editorial-empty"><p>No matching templates.</p>{!embedded&&<button className="text-button" type="button" onClick={()=>{setFilter('all');setSearch('')}}>Clear filters</button>}</div>}</>}</section>
}
