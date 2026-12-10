'use client';
import {useState} from 'react';
export default function ListEditor({values,setValues,label,max=20,min=2,limit=80,placeholder='Enter a name'}){
 const [page,setPage]=useState(0),size=4,last=Math.max(0,Math.ceil(values.length/size)-1),current=Math.min(page,last);
 function add(){if(values.length>=max)return;setValues(v=>[...v,'']);setPage(Math.floor(values.length/size))}
 return <div className="compact-list"><div className="split"><strong>{label}s</strong><small>{values.length} of {max}</small></div>
 <div className="list-editor-grid">{values.slice(current*size,current*size+size).map((v,j)=>{const i=current*size+j;return <div className="compact-item" key={i}><label>{label} {i+1}<input maxLength={limit} value={v} onChange={e=>setValues(old=>old.map((x,k)=>k===i?e.target.value:x))} placeholder={placeholder}/></label>{values.length>min&&<button className="text-button remove-item" type="button" aria-label={'Remove '+label+' '+(i+1)} onClick={()=>setValues(old=>old.filter((_,k)=>k!==i))}>Remove</button>}</div>})}</div>
 <div className="split list-controls"><button type="button" className="button secondary small" disabled={values.length>=max} onClick={add}>+ Add {label.toLowerCase()}</button>{last>0&&<div className="pager"><button type="button" className="text-button" disabled={!current} onClick={()=>setPage(current-1)}>←</button><span>{current+1} / {last+1}</span><button type="button" className="text-button" disabled={current>=last} onClick={()=>setPage(current+1)}>→</button></div>}</div></div>
}
