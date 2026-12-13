'use client';
import {useEffect,useState} from 'react';
import {AMBIENT_MOTION_KEY,normalizeAmbientMotion,ambientMotionEnabled} from '../lib/ambient-motion.mjs';
export default function MotionToggle({text=false}){
 const [mode,setMode]=useState('animated'),[reduced,setReduced]=useState(false),[ready,setReady]=useState(false);
 function apply(next){if(next==='paused')document.documentElement.dataset.ambientMotion='paused';else delete document.documentElement.dataset.ambientMotion;setMode(next)}
 useEffect(()=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');function read(){let value;try{value=localStorage.getItem(AMBIENT_MOTION_KEY)}catch{value=document.documentElement.dataset.ambientMotion}apply(normalizeAmbientMotion(value));setReduced(media.matches);setReady(true)}function system(){setReduced(media.matches)}function storage(e){if(e.key===AMBIENT_MOTION_KEY||e.key===null)read()}read();media.addEventListener('change',system);window.addEventListener('storage',storage);return()=>{media.removeEventListener('change',system);window.removeEventListener('storage',storage)}},[]);
 const playing=ambientMotionEnabled(mode,reduced),label=reduced?'Background motion reduced by device settings':playing?'Pause background motion':'Resume background motion';
 function toggle(){const next=playing?'paused':'animated';apply(next);try{localStorage.setItem(AMBIENT_MOTION_KEY,next)}catch{}}
 return <button type="button" className={'wl-motion-toggle'+(text?' wl-motion-text':'')} disabled={!ready||reduced} onClick={toggle} aria-label={label} title={label}>{playing?<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m8 5 12 7-12 7z"/></svg>}{text&&<span>{label}</span>}</button>
}
