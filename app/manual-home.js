'use client';
import Glyph from './glyph.js';
import SolutionsCarousel from './solutions-carousel.js';
const sectors=[
 ['Businesses','request','Customer feedback and approvals','feedback','customer-voice'],
 ['Affiliate Marketing','request','Business · Recommend products and measure community reach','affiliate'],
 ['Researchers','chart','Research questionnaires and field data','survey','research-study'],
 ['Students','file','Academic research and assignments','survey','research-study'],
 ['Universities','file','Student feedback and campus requests','feedback'],
 ['HR departments','users','Employee feedback and onboarding','feedback'],
 ['Freelancers','deliver','Client approvals and deliverables','milestones'],
 ['NGOs','users','Community feedback and impact collection','community','community-help'],
 ['Event organizers','calendar','Registration and event feedback','event','innovation-workshop']
];
export default function ManualHome({filesAvailable,onChoose,counts,activityLoading,activityError,history=[],access}){
 const number=k=>activityLoading||activityError||!counts?'—':Number.isFinite(Number(counts[k]))?Number(counts[k]).toLocaleString():'—';
 const rate=activityLoading||activityError||!counts?'—':Number(counts.total)>0?Math.round(100*Number(counts.completed||0)/Number(counts.total))+'%':'—';
 const plus=access?.plan==='plus'&&access?.subscriptionStatus==='active';
 return <section className="workspace wl-dashboard">
 <div className="split"><div><h1>Workspace</h1><p className="muted">Create, collect and keep every outcome moving.</p></div><a className="composer-tag" href="#plans">{plus?'Plus':'Free'}</a></div>
 <div className="hub-metrics">{[['Active activities',number('active'),'activity'],['Completed outcomes',number('completed'),'check'],['Completion rate',rate,'chart'],['Due soon',number('due_soon'),'calendar']].map(([label,value,icon])=><a href="#workspace" className="hub-metric" key={label}><span><Glyph name={icon} size={21}/>{label}</span><strong>{value}</strong><small className="fine">Your workspace</small></a>)}</div>
 {(activityLoading||activityError)&&<p role="status" className="fine">{activityLoading?'Refreshing your activities…':'Activity totals are temporarily unavailable.'}</p>}
 <div className="wl-dashboard-grid"><div><section><span className="eyebrow">Solutions</span><h2 style={{margin:'10px 0 4px'}}>Built for the work you do.</h2><p className="muted">Get started faster with templates tailored to your goals.</p><SolutionsCarousel variant="dashboard" solutions={sectors.map(([name,icon,desc,id,example])=>[name,icon,desc,null,id,example])} onChoose={onChoose}/></section>
 <section className="panel wl-recent"><div className="split"><div><h2>Recent activities</h2><p className="fine">Your latest requests and collections.</p></div><a href="#workspace/created" className="text-button">View all →</a></div>{history.length?history.slice(0,5).map(x=><a key={x.id} href={'#manage='+x.id} className="history-row"><div><strong>{x.title}</strong><small>{x.deadline?new Date(x.deadline).toLocaleDateString():''}</small></div><span className={'status '+x.status}>{String(x.status||'').replaceAll('_',' ')}</span></a>):<p className="muted" style={{padding:'20px 0'}}>Your activities will appear here after you create one.</p>}</section></div>
 <aside><section className="panel"><h3>Quick actions</h3><p className="fine">Get things done faster.</p><div className="wl-quick"><a href="#services" className="button">Create request <span>→</span></a><button type="button" className="button secondary" onClick={()=>onChoose('survey')}>Start survey <span>→</span></button><button type="button" className="button secondary" disabled={!filesAvailable} onClick={()=>onChoose('files')}>Collect files <span>→</span></button><a href="#workspace/created" className="button secondary">View activities <span>→</span></a><a href="#templates" className="button secondary">Browse templates <span>→</span></a></div></section><section className="panel"><span className="eyebrow">Your plan</span><h2 style={{marginTop:10}}>{plus?'Plus':'Free'}</h2><p className="fine">{plus?'Your professional workspace.':'Draft surveys and manage everyday requests. Upgrade to publish live surveys when billing opens.'}</p><a className="button secondary full" href="#plans">{plus?'Manage plan':'Explore Plus'}</a></section></aside></div>
 </section>
}
