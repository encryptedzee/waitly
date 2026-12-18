'use client';
import {useId,useRef,useState} from 'react';
import {affiliateUrl} from '../lib/affiliate.mjs';
import {galleryPreview} from '../lib/catalog-gallery.mjs';

function Illustration({kind}){
 return <div role="img" aria-label={kind==='headphones'?'Illustrative headphones, not an actual product photo':'Generic product illustration'} className={'ft-product-illustration '+(kind==='headphones'?'ft-art-headphones':'ft-art-product')}><span className="ft-art-object"/><small>Illustration</small></div>
}
export default function CatalogGallery({items,preview=false}){
 const {visible,more}=galleryPreview(items);
 const dialog=useRef(null),opener=useRef(null),heading=useId(),[selected,setSelected]=useState(0);
 const index=Math.min(selected,items.length-1),item=items[index];
 function open(i,event){opener.current=event.currentTarget;setSelected(i);dialog.current?.showModal()}
 function close(){dialog.current?.close()}
 function move(delta){setSelected(i=>Math.max(0,Math.min(items.length-1,i+delta)))}
 return <section className="visual-catalog ft-catalog-gallery" aria-label="Product catalog">
  <div className="visual-catalog-title"><strong>Products</strong><small>{items.length} {items.length===1?'item':'items'}</small></div>
  <div className="ft-gallery-grid" data-count={visible.length}>
   {visible.map((product,i)=><button key={i} type="button" className="ft-gallery-tile" aria-label={i===visible.length-1&&more?'View '+items.length+' products, '+more+' more':('View '+(product.name||'product '+(i+1)))} onClick={e=>open(i,e)}>
    <div className="ft-gallery-media">{product.photo?<img src={product.photo} alt="" decoding="async"/>:product.illustration?<Illustration kind={product.illustration}/>:<span className="ft-gallery-placeholder">No photo</span>}
    {i===visible.length-1&&more>0&&<span className="ft-gallery-more">+{more}</span>}</div>
    <span className="ft-gallery-caption"><strong title={product.name}>{product.name||'Product '+(i+1)}</strong><small>{product.price||'Price on request'}</small></span>
   </button>)}
  </div>
  <button type="button" className="ft-gallery-open" onClick={e=>open(0,e)}>View all {items.length} {items.length===1?'product':'products'} <span aria-hidden="true">↗</span></button>
  <dialog ref={dialog} className="ft-gallery-dialog" aria-labelledby={heading} onClose={()=>opener.current?.focus()} onClick={e=>{if(e.target===dialog.current)close()}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'){e.preventDefault();move(1)}}}>
   <div className="ft-gallery-dialog-body">
    <header><div><strong id={heading}>Product gallery</strong><small aria-live="polite">{index+1} of {items.length}</small></div><button type="button" className="ft-gallery-close" aria-label="Close product gallery" onClick={close}>×</button></header>
    <div className="ft-gallery-full">{item?.photo?<img src={item.photo} alt={item.name||'Product '+(index+1)}/>:item?.illustration?<Illustration kind={item.illustration}/>:<span>No photo provided</span>}</div>
    <div className="ft-gallery-nav"><button type="button" disabled={index===0} onClick={()=>move(-1)} aria-label="Previous product">←</button><div className="ft-gallery-strip">{items.map((product,i)=><button key={i} type="button" aria-label={'View product '+(i+1)+': '+product.name} aria-current={i===index?'true':undefined} onClick={()=>setSelected(i)}>{product.photo?<img src={product.photo} alt=""/>:product.illustration?<Illustration kind={product.illustration}/>:<span>{i+1}</span>}</button>)}</div><button type="button" disabled={index===items.length-1} onClick={()=>move(1)} aria-label="Next product">→</button></div>
    <div className="ft-gallery-detail"><h3>{item?.name||'Product '+(index+1)}</h3><strong>{item?.price||'Price on request'}</strong>{item?.detail&&<p>{item.detail}</p>}{item?.affiliateUrl&&(preview?<span className="wl-affiliate-cta">View product ↗</span>:<a className="wl-affiliate-cta" href={affiliateUrl(item.affiliateUrl)} target="_blank" rel="sponsored noopener noreferrer">View product ↗</a>)}</div>
   </div>
  </dialog>
 </section>
}
