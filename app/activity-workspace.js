'use client';
import {useState} from 'react';
import {managedActivityTabs,canShowMeasuredDistribution,activityProgress} from '../lib/compact-workspace.mjs';
import AmplifyWorkspace from './amplify-workspace.js';
import Glyph from './glyph.js';
const icons={overview:'home',responses:'list',share:'request',history:'activity'};
const number=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString():'—';
export default function ActivityWorkspace({record,managed,overview,responses,sharing,history}){
 const [tab,setTab]=useState('overview'),[visited,setVisited]=useState(['overview']),[reach,setReach]=useState(false);
 const tabs=managedActivityTabs(record,managed);
 if(!tabs.length)return null;
 const selected=tabs.some(([k])=>k===tab)?tab:'overview';
 const metrics=activityProgress(record);
 const choose=id=>{setTab(id);setVisited(old=>old.includes(id)?old:[...old,id])};
 const show=(id,content)=>visited.includes(id)?<div className="activity-section-content" hidden={selected!==id}>{content}</div>:null;
 return <div className="activity-management">
 <div className="panel activity-summary"><span className="overline">ACTIVITY MANAGEMENT</span><h1>{record.outcome.title}</h1><p className="fine">Your private management workspace.</p>{metrics.length>0&&<div className="activity-stat-grid">{metrics.map(([label,n,total])=><div key={label}><small>{label}</small><strong>{number(n)}{total!==null?' / '+number(total):''}</strong></div>)}</div>}<div className="buttons">{record.shares&&<button type="button" className="button small" onClick={()=>choose('share')}>Share link</button>}{tabs.some(([k])=>k==='responses')&&<button type="button" className="button secondary small" onClick={()=>choose('responses')}>{tabs.find(([k])=>k==='responses')[1]} →</button>}</div></div>
 <nav className="workspace-tabs activity-detail-tabs" aria-label="Activity management sections">{tabs.map(([id,title])=><button key={id} type="button" className={selected===id?'selected':''} aria-pressed={selected===id} onClick={()=>choose(id)}><Glyph name={icons[id]} size={17}/>{title}</button>)}</nav>
 {show('overview',overview)}
 {tabs.some(([k])=>k==='responses')&&show('responses',responses)}
 {record.shares&&show('share',<>{sharing}{canShowMeasuredDistribution(record,managed)&&<section className="panel contextual-reach"><div className="split"><div><h3>Measured distribution</h3><p className="fine">Manage tracked links and recorded engagement for this collection.</p></div><button type="button" className="button secondary small" aria-expanded={reach} onClick={()=>setReach(v=>!v)}>{reach?'Hide reach':'View reach'}</button></div>{reach&&<AmplifyWorkspace key={record.outcome.id} activityId={record.outcome.id}/>}</section>}</>)}
 {show('history',history)}
 </div>
}
