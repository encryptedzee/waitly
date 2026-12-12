'use client';
import {useState} from 'react';
import Glyph from './glyph.js';
import ConnectExample from './connect-example.js';
import AutopilotExample from './autopilot-example.js';
import {connectionCatalog} from '../lib/business-monitoring.mjs';
import {exampleReports,exampleThroughDate} from '../lib/business-monitoring-example.mjs';
const reports=exampleReports();
const sources=Object.fromEntries(connectionCatalog.map(x=>[x.id,x.name]));
export default function BusinessPulsePreview({section=null}){
 const [localTab,setTab]=useState('alerts'),[source,setSource]=useState('all');const tab=section||localTab;
 const visible=reports.filter(r=>source==='all'||r.connectionId===source);
 const alerts=visible.flatMap(r=>r.alerts.map(a=>({...a,product:r.productName,source:sources[r.connectionId]})));
 return <section className="panel business-pulse-preview"><div className="split"><div><span className="overline">WAITLY BUSINESS · ILLUSTRATIVE</span><h3>{{alerts:'Intelligence inbox',products:'Product monitoring',connections:'Data connections',autopilot:'Delegated responsibilities'}[tab]}</h3><p className="fine">Explore intelligence from authorized business applications.</p></div><span className="composer-tag">Not connected</span></div>
 {section===null&&<div className="preview-scenarios pulse-tabs" role="group" aria-label="Business Pulse example">{[['alerts','Intelligence inbox'],['products','Product monitoring'],['connections','Connections'],['autopilot','Autopilot']].map(([id,label])=><button key={id} type="button" className={'button secondary small '+(tab===id?'selected':'')} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</div>}
 {['alerts','products'].includes(tab)&&<><label className="pulse-filter">Source <select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All example sources</option>{[...new Set(reports.map(r=>r.connectionId))].map(id=><option key={id} value={id}>{sources[id]}</option>)}</select></label><p className="fine">Synthetic observations through {exampleThroughDate} · no live tracking.</p></>}
 {tab==='alerts'&&<div>{alerts.length?alerts.map(a=><article className="pulse-item" key={a.key}><Glyph name={a.kind==='data_gap'?'activity':'bell'} size={20}/><div><small>{a.source} · {a.product}</small><strong>{a.title}</strong><p>{a.detail}</p><p className="fine">Suggested action: {a.recommendation}</p></div></article>):<p>No example alerts for this source.</p>}</div>}
 {tab==='products'&&<div>{visible.map(r=><article className="pulse-item" key={JSON.stringify([r.connectionId,r.productId])}><Glyph name="chart" size={20}/><div><small>{sources[r.connectionId]} · {r.verifiedDays} verified example days</small><strong>{r.productName}</strong><p>{r.last7Days?r.last7Days.views+' views · '+r.last7Days.purchases+' purchases in seven days':'Insufficient data for seven-day totals'}</p></div></article>)}</div>}
 {tab==='connections'&&<div>{connectionCatalog.map(c=><article className="pulse-item" key={c.id}><Glyph name="grid" size={20}/><div><strong>{c.name}</strong><p>{c.scope}</p><small>{c.id==='webhook'?'Signed aggregate foundation · live activation unavailable':'Planned · authorization unavailable'}</small></div></article>)}</div>}
 {tab==='connections'&&<ConnectExample/>}{tab==='autopilot'&&<AutopilotExample/>}<p className="fine">This preview runs deterministic rules on sample data. No external accounts, notifications, AI calls, product changes or scheduled jobs are active.</p></section>;
}
