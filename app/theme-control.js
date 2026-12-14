'use client';
import {useEffect,useState} from 'react';
import MotionToggle from './motion-toggle.js';
import {THEME_KEY,normalizeTheme,themeColor} from '../lib/theme.mjs';
function apply(mode){document.documentElement.dataset.theme=mode;document.querySelectorAll('meta[name="theme-color"]').forEach(meta=>meta.content=themeColor(mode))}
export default function ThemeControl(){
 const [mode,setMode]=useState('light');
 useEffect(()=>{
  function read(){let preference='light';try{preference=normalizeTheme(localStorage.getItem(THEME_KEY))}catch{}setMode(preference);apply(preference)}
  function storageChange(e){if(e.key===THEME_KEY||e.key===null)read()}
  read();window.addEventListener('storage',storageChange);return()=>window.removeEventListener('storage',storageChange)
 },[]);
 function change(value){const next=normalizeTheme(value);setMode(next);try{localStorage.setItem(THEME_KEY,next)}catch{}apply(next)}
 return <div className="theme-control"><label htmlFor="waitly-appearance" className="sr-only">Appearance</label><select id="waitly-appearance" aria-label="Appearance" value={mode} onChange={e=>change(e.target.value)} title="Appearance"><option value="light">Light</option><option value="dark">Dark</option></select><MotionToggle/></div>
}
