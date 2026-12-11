'use client';
import Glyph from './glyph.js';
import {activeDestination} from '../lib/navigation.mjs';
export default function Sidebar({collapsed,onToggle,view,tab,history,user,onNavigate,onLogout,activeId}){
 const active=activeDestination(view,tab);
 const items=[['activities','My activities','activity'],['received','Received','inbox'],['updates','Inbox','bell']];
 return <aside className={'waitly-sidebar '+(collapsed?'sidebar-closed':'')} aria-label="Workspace navigation">
 <div className="side-brand"><a href="#" onClick={e=>{e.preventDefault();onNavigate('compose')}}><span className="brandmark">w.</span><strong>waitly.</strong></a><button className="tool-button side-toggle" type="button" onClick={onToggle} title="Collapse navigation" aria-label="Collapse navigation"><Glyph name="sidebar" size={19}/></button></div>
 <nav className="side-nav" aria-label="Create and manage"><button type="button" className={'side-item side-new '+(active==='compose'?'active':'')} aria-current={active==='compose'?'page':undefined} onClick={()=>onNavigate('compose')}><Glyph name="plus" size={19}/><span>New Waitly</span></button><span className="side-section-label">WORKSPACE</span>{items.map(([key,label,icon])=><button key={key} type="button" className={'side-item '+(active===key?'active':'')} aria-current={active===key?'page':undefined} onClick={()=>onNavigate(key)}><Glyph name={icon} size={19}/><span>{label}</span></button>)}</nav>
 <div className="side-recent"><span>RECENT ACTIVITIES</span>{history.length?history.slice(0,6).map(x=><a key={x.id} className={activeId===x.id?'recent-active':''} aria-current={activeId===x.id?'page':undefined} href={'#manage='+x.id} onClick={()=>onNavigate('close')} title={x.title}><Glyph name="file" size={15}/><span>{x.title}</span></a>):<p>Activities you create will appear here.</p>}{history.length>0&&<button className="side-item side-all" onClick={()=>onNavigate('created')} type="button">View all activities <span aria-hidden="true">→</span></button>}</div>
 <div className="side-account"><span className="account-avatar">{(user?.name||user?.email||'W').slice(0,1).toUpperCase()}</span><div><strong>{user?.name||'My account'}</strong><small>Personal workspace</small></div><button type="button" className="tool-button" title="Sign out" aria-label="Sign out" onClick={onLogout}><Glyph name="logout" size={18}/></button></div></aside>
}
