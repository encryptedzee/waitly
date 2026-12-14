'use client';
import Glyph from './glyph.js';
export default function ManualHome({counts,activityLoading,activityError,history=[],businessName}){
 const number=k=>activityLoading||activityError||!counts?'—':Number.isFinite(Number(counts[k]))?Number(counts[k]).toLocaleString():'—';
 return <section className="workspace ft-home">
 <header className="ft-home-head"><div><h1>{businessName||'Your workspace'}</h1><p className="muted">Create activities and keep track of your outcomes.</p></div><a className="button small" href="#services"><Glyph name="plus" size={16}/> Create activity</a></header>
 <div className="ft-home-stats" aria-label="Activity summary">{[['Active',number('active'),'activity'],['Completed',number('completed'),'check'],['Due soon',number('due_soon'),'calendar']].map(([label,value,icon])=><a href="#workspace" key={label}><span><Glyph name={icon} size={17}/>{label}</span><strong>{value}</strong></a>)}</div>
 {(activityLoading||activityError)&&<p role="status" className="fine">{activityLoading?'Refreshing your activities…':'Activity totals are temporarily unavailable.'}</p>}
 <div className="ft-business-section-title"><h2>Recent activities</h2><a href="#workspace/created">View all →</a></div><section className="ft-list-surface">{history.length?history.slice(0,5).map(x=><a className="history-row" key={x.id} href={'#manage='+x.id}><div><strong>{x.title}</strong><small>{x.deadline?new Date(x.deadline).toLocaleDateString():''}</small></div><span className={'status '+x.status}>{String(x.status||'').replaceAll('_',' ')}</span></a>):<div className="ft-empty compact"><Glyph name="activity" size={24}/><p>Your activities will appear here after you create one.</p></div>}</section>
 <p className="ft-home-hint fine">Find all creation tools in <a href="#services">Solutions</a>, or browse <a href="#templates">Templates</a>.</p>
 </section>
}
