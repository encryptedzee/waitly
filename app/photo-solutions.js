'use client';
import {useEffect,useRef} from 'react';
import ExperienceArt from './experience-art.js';
export default function PhotoSolutions({solutions,variant='landing',onChoose}){
 const root=useRef(null),dashboard=variant==='dashboard';
 useEffect(()=>{
  const el=root.current;if(!el||!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.ambientMotion==='paused')return;
  const nodes=Array.from(el.querySelectorAll('[data-scroll-reveal]'));
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.dataset.revealState='shown';observer.unobserve(entry.target)}},{threshold:0.08,rootMargin:'0px 0px 0px 0px'});
  for(const node of nodes){if(node.getBoundingClientRect().top>window.innerHeight){node.dataset.revealState='waiting';observer.observe(node)}else node.dataset.revealState='shown'}
  return()=>{observer.disconnect();for(const node of nodes)delete node.dataset.revealState};
 },[solutions.length]);
 return <div ref={root} className={'fx-photo-gallery '+(dashboard?'fx-photo-gallery-dashboard':'fx-photo-gallery-landing')}>
 {solutions.map(([name,icon,desc,examples,route,example],i)=>{
  const content=<><ExperienceArt kind={route} sector={name} large={!dashboard}/><div className="fx-gallery-copy"><span className="fx-gallery-index">{String(i+1).padStart(2,'0')}</span><h3>{name}</h3><p>{desc}</p>{examples&&<small>{examples}</small>}<span className="fx-gallery-action">Explore solution <span aria-hidden="true">↗</span></span></div></>;
  return dashboard?<button key={name} type="button" className="fx-gallery-card" data-scroll-reveal="" onClick={()=>onChoose(route,example)}>{content}</button>:<a key={name} className="fx-gallery-card" data-scroll-reveal="" href={route.startsWith('/')?route:'#'+route}>{content}</a>
 })}
 </div>
}
