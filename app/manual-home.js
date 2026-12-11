'use client';
import Glyph from './glyph.js';
import VisualPage from './visual-page.js';
import {makeStudioDraft,examples,pageQuestions} from '../lib/studio.mjs';
import {templates as services} from '../lib/templates.mjs';
const quick=['offer','service','survey','milestones','files','job'];
const exampleIds=['studio-shop','research-study'];
export default function ManualHome({filesAvailable,onChoose}){
 return <section className="workspace manual-home">
 <div className="manual-intro"><span className="overline">YOUR PERSONAL WORKSPACE</span><h1>What would you like to create?</h1><p className="muted">Choose a service, make it yours and share one link. Waitly keeps the responses and progress together.</p></div>
 <section className="manual-section"><div className="split manual-section-head"><h2>Start something new</h2><a className="text-button" href="#services">All services →</a></div><div className="manual-grid">{quick.map(id=>{const t=services.find(x=>x.id===id);if(!t)return null;const ready=t.ready||id==='files'&&filesAvailable;return <button type="button" className="manual-tile" disabled={!ready} key={id} onClick={()=>onChoose(id)}><span className="manual-icon"><Glyph name={t.icon} size={23}/></span><span className="manual-tile-text"><strong>{t.title}</strong><small>{ready?t.description:'File storage unavailable'}</small></span><span className="manual-arrow" aria-hidden="true">↗</span></button>})}</div></section>
 <section className="manual-section"><div className="split manual-section-head"><div><h2>Start with a design</h2><p className="fine">Finished examples you can customize.</p></div><a className="text-button" href="#templates">View gallery →</a></div><div className="manual-examples">{exampleIds.map(id=>{const e=examples.find(x=>x.id===id),d=makeStudioDraft(e.kind,e.id);return <article className="gallery-card" key={id}><button type="button" className="gallery-thumb" onClick={()=>onChoose(e.kind,e.id)} aria-label={'Customize '+e.name}><VisualPage compact title={d.title} description={d.description} presentation={{...d,kind:e.kind}} questions={pageQuestions(e.kind,d)} preview/></button><div className="gallery-meta"><div><strong>{e.name}</strong><small>Editable example</small></div><button type="button" className="button secondary small" onClick={()=>onChoose(e.kind,e.id)}>Customize</button></div></article>})}</div></section>
 <div className="manual-footer"><div><strong>Already created a Waitly?</strong><p className="fine">Check responses, deadlines and outreach in My activities.</p></div><a href="#workspace" className="button secondary small">My activities →</a></div>
 </section>
}
