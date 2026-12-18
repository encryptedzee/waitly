'use client';
import {useEffect,useRef} from 'react';
import {visualVersion} from '../lib/live-visual.mjs';
// The small version check avoids repeatedly downloading attached images.
export default function useLiveVisual({token,record,enabled,onUpdate}){
 const latest=useRef({record,onUpdate});
 useEffect(()=>{latest.current={record,onUpdate}},[record,onUpdate]);
 const id=record?.outcome?.id;
 useEffect(()=>{
  if(!enabled||!token||!id)return;
  let active=true,busy=false,controller=null;
  async function check(){
   if(!active||busy||document.visibilityState!=='visible')return;
   busy=true;controller=new AbortController();
   async function read(action){
    const response=await fetch('/api/outcomes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token}),cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error('Live update unavailable');
    return response.json();
   }
   try{
    const version=await read('visual_version');
    if(!active||version.id!==id||version.version<=visualVersion(latest.current.record))return;
    const next=await read('read');
    if(active&&next.outcome?.id===id&&visualVersion(next)>visualVersion(latest.current.record))latest.current.onUpdate(next);
   }catch{}finally{busy=false}
  }
  const timer=setInterval(check,20000);
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  return ()=>{active=false;clearInterval(timer);controller?.abort();document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check)};
 },[enabled,token,id]);
}
