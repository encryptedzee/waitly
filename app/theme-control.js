'use client';
import {useEffect,useState} from 'react';
import {THEME_KEY,normalizeTheme,resolveTheme} from '../lib/theme.mjs';
export default function ThemeControl(){
 const [mode,setMode]=useState('system');
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  function read(){let preference='system';try{preference=normalizeTheme(localStorage.getItem(THEME_KEY))}catch{}setMode(preference);apply(preference)}
  function apply(preference){if(preference==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=preference;const resolved=resolveTheme(preference,media.matches);document.querySelectorAll('meta[name="theme-color"]').forEach(meta=>meta.content=resolved==='dark'?'#0c0c0c':'#ffffff')}
  function systemChange(){const preference=normalizeTheme(document.documentElement.dataset.theme);apply(preference)}
  function storageChange(e){if(e.key===THEME_KEY||e.key===null)read()}
  read();media.addEventListener('change',systemChange);window.addEventListener('storage',storageChange);return()=>{media.removeEventListener('change',systemChange);window.removeEventListener('storage',storageChange)}
 },[]);
 function change(value){const next=normalizeTheme(value);setMode(next);try{localStorage.setItem(THEME_KEY,next)}catch{}if(next==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=next;const effective=resolveTheme(next,window.matchMedia('(prefers-color-scheme: dark)').matches);document.querySelectorAll('meta[name="theme-color"]').forEach(meta=>meta.content=effective==='dark'?'#0c0c0c':'#ffffff')}
 return <div className="theme-control"><label htmlFor="waitly-appearance" className="sr-only">Appearance</label><select id="waitly-appearance" aria-label="Appearance" value={mode} onChange={e=>change(e.target.value)} title="Appearance"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
}
