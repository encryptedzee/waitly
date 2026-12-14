'use client';
import {useEffect,useRef,useState} from 'react';
import Glyph from './glyph.js';
import {nextSolution} from '../lib/solutions-carousel.mjs';
import './solutions-carousel.css';
const INTERVAL=5000;
export default function SolutionsCarousel({solutions}){
 const track=useRef(null),lastInteraction=useRef(0),dragging=useRef(false);
 const [active,setActive]=useState(0),[paused,setPaused]=useState(false),[hover,setHover]=useState(false),[focus,setFocus]=useState(false),[reduced,setReduced]=useState(false),[visible,setVisible]=useState(false);
 function points(){const el=track.current;if(!el)return [];const first=el.firstElementChild?.offsetLeft||0;return Array.from(el.children).map(c=>Math.min(c.offsetLeft-first,Math.max(0,el.scrollWidth-el.clientWidth)))}
 function update(){const el=track.current;if(!el)return;const p=points();const nearest=p.reduce((best,v,i)=>Math.abs(v-el.scrollLeft)<Math.abs(p[best]-el.scrollLeft)?i:best,0);setActive(nearest)}
 function go(index,manual=false){const el=track.current,p=points();if(!el||!p.length)return;if(manual)lastInteraction.current=Date.now();el.scrollTo({left:p[Math.max(0,Math.min(p.length-1,index))],behavior:reduced?'instant':'smooth'})}
 function step(direction,manual=true){if(track.current)go(nextSolution(points(),track.current.scrollLeft,direction),manual)}
 useEffect(()=>{const mq=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setReduced(mq.matches);sync();mq.addEventListener('change',sync);const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:0.2});if(track.current)observer.observe(track.current);const release=()=>{if(dragging.current)lastInteraction.current=Date.now();dragging.current=false};window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);return()=>{mq.removeEventListener('change',sync);observer.disconnect();window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release)}},[]);
 useEffect(()=>{if(paused||hover||focus||reduced||!visible)return;const timer=setInterval(()=>{if(!document.hidden&&!dragging.current&&Date.now()-lastInteraction.current>=INTERVAL)step(1,false)},INTERVAL);return()=>clearInterval(timer)},[paused,hover,focus,reduced,visible]);
 return <div className="solutions-carousel" role="region" aria-roledescription="carousel" aria-label="Solutions by profession" onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={()=>setFocus(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false)}}>
 <div className="solutions-toolbar"><span className="solutions-hint">Swipe to explore more solutions</span><div className="solutions-controls"><button type="button" aria-label={paused?'Resume automatic scrolling':'Pause automatic scrolling'} onClick={()=>setPaused(v=>!v)} disabled={reduced}>{paused?'Play':'Pause'}</button><button type="button" aria-label="Previous solution" onClick={()=>step(-1)}>←</button><button type="button" aria-label="Next solution" onClick={()=>step(1)}>→</button></div></div>
 <div ref={track} className="solutions-track" tabIndex={0} aria-label="Scrollable solutions" onScroll={update} onPointerDown={()=>{dragging.current=true;lastInteraction.current=Date.now()}} onWheel={()=>{lastInteraction.current=Date.now()}} onKeyDown={e=>{if(e.target!==track.current)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}}}>
 {solutions.map(([name,icon,desc,examples,route],i)=><article key={name} className="capability-card solution-slide" data-tone={i%5} aria-label={name+' '+(i+1)+' of '+solutions.length}><span className="capability-icon"><Glyph name={icon}/></span><h3>{name}</h3><p>{desc}</p><small>{examples}</small><a className="button secondary small" href={'#'+route}>Explore {name.toLowerCase()} ↗</a></article>)}
 </div><p className="solutions-position" aria-live="off">{solutions[active]?.[0]} · {active+1} / {solutions.length}</p></div>
}
